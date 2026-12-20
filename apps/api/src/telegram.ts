import { z } from 'zod';
import type { Telegram } from './family.js';

export function telegramAdapter(token: string, bot: string, fetcher = fetch) {
  if (!/^\d+:[\w-]+$/.test(token) || !/^[A-Za-z0-9_]{5,32}$/.test(bot)) {
    throw new Error('Invalid Telegram server configuration.');
  }
  async function request(method: string, body: object) {
    const response = await fetcher(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      signal: AbortSignal.timeout(6_000), redirect: 'error',
    });
    return await response.json() as unknown;
  }
  const transport: Telegram = {
    bot,
    async send(chat) {
      try {
        const result = z.object({ ok: z.boolean() }).parse(await request('sendMessage', {
          chat_id: chat, text: 'Sahaara: Your paired walking session has been outside the selected zone for a sustained period. Open Sahaara for context.',
        }));
        return result.ok ? 'sent' : 'failed';
      } catch {
        return 'uncertain';
      }
    },
  };
  const results = z.object({ ok: z.literal(true), result: z.array(z.object({
    update_id: z.number().int().nonnegative(),
    message: z.object({ text: z.string().optional(), chat: z.object({
      id: z.number().int(), type: z.string(),
    }) }).optional(),
  })) });
  let offset = 0;
  let polling = false;
  return {
    transport,
    async poll(bind: (token: string, chat: number) => boolean | Promise<boolean>) {
      if (polling) return;
      polling = true;
      try {
        const updates = results.parse(await request('getUpdates', { offset, limit: 50, allowed_updates: ['message'] }));
        for (const update of updates.result) {
          await applyTelegramUpdate(update, bind);
          offset = Math.max(offset, update.update_id + 1);
        }
      } catch {
        // A later poll can recover. Never log Telegram URLs, token, or chat IDs.
      } finally {
        polling = false;
      }
    },
  };
}

const startMessage = z.object({
  message: z.object({ text: z.string(), chat: z.object({ id: z.number().int().positive(), type: z.literal('private') }) }),
});

export async function applyTelegramUpdate(value: unknown, bind: (token: string, chat: number) => boolean | Promise<boolean>) {
  const update = startMessage.safeParse(value);
  if (!update.success) return;
  const start = /^\/start ([\w-]{32})$/.exec(update.data.message.text)?.[1];
  if (start) await bind(start, update.data.message.chat.id);
}
