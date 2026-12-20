import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { startWalk, updateWalk } from '../../../packages/core/src/geofence.js';
import type { WalkState, WalkZone } from '../../../packages/core/src/geofence.js';
import { HttpError } from './http-error.js';
import { memoryFamilyStore, transact } from './family-store.js';
import type { FamilyStore, FamilyTransaction } from './family-store.js';

export type Principal = { principalId: string; role: 'adult' | 'family'; expiresAt: string };
export type Telegram = { bot: string; send: (chat: number) => Promise<'sent' | 'failed' | 'uncertain'> };
type Pair = { adult: string; adultExpiry: number };
type Link = { id: string; adult: string; family: string; expires: number; approvedUntil: number;
  state: 'pending' | 'active'; alerts: boolean; walkId: string | null };
type Alert = { episode: number; at: number; delivery: 'in_app' | 'pending' | 'sent' | 'failed' | 'uncertain' };
type Walk = {
  id: string; linkId: string; state: WalkState; expires: number;
  endedAt: number | null; updateAt: number; outsideSince: number | null;
  sequence: number; pausedAt: number | null; alert: Alert | null;
};
type Binding = { chat: number; deviceExpiry: number };
type Dispatch = { walkId: string; episode: number; chat: number };
const zoneShape = { lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) };
const minute = 60_000;
const notFound = () => new HttpError(404, 'NOT_FOUND', 'The link or walk is unavailable.');
const forbidden = () => new HttpError(403, 'FORBIDDEN', 'This action is unavailable for this device.');
const pairAction = /^\/v1\/pairing\/([\da-f-]{36})\/(approve|revoke)$/;
const walkAction = /^\/v1\/walks\/([\da-f-]{36})\/(samples|pause|end|status)$/;
const sampleSchema = z.strictObject({ ...zoneShape, accuracyM: z.number().positive().max(100_000),
  at: z.number().finite(), sequence: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER) });

function acl(principal: Principal, role: Principal['role']) {
  if (principal.role !== role) throw forbidden();
}

function stop(walk: Walk, now: number) {
  if (walk.endedAt !== null) return;
  walk.state = { ...walk.state, status: 'STOPPED', episode: null, streak: null, lastFix: null };
  walk.endedAt = now;
}

function status(walk: Walk, link: Link, now: number) {
  const endedAt = walk.endedAt ?? (now >= walk.expires ? walk.expires : null);
  const paused = endedAt === null && (now - walk.updateAt > 30_000 ||
    walk.state.reason === 'paused' || walk.state.reason === 'stale');
  const visible = endedAt !== null ? 'STOPPED' : paused ? 'UNKNOWN' : walk.state.status;
  const alert = link.alerts ? walk.alert : null;
  return { id: walk.id, linkId: link.id, phase: endedAt !== null ? 'completed' :
    paused ? 'paused' : visible === 'UNKNOWN' ? 'uncertain' : 'active',
    status: visible, lastUpdateAt: walk.updateAt, endedAt,
    alert: alert?.delivery === 'pending' && now - alert.at > 15_000 ? { ...alert, delivery: 'uncertain' } : alert };
}

async function linksFor(tx: FamilyTransaction, id: string) {
  const ids = await tx.get<string[]>('links:' + id) ?? [];
  const links = await Promise.all(ids.map(link => tx.get<Link>('link:' + link)));
  return links.filter(link => link !== undefined);
}

export function familyService(options: { clock?: () => number; telegram?: Telegram; store?: FamilyStore; secret?: string } = {}) {
  const clock = options.clock ?? Date.now;
  if (options.store && !options.secret) throw new Error('Persistent family state requires a stable secret.');
  const key = options.secret ?? randomBytes(32);
  const store = options.store ?? memoryFamilyStore(clock);
  const digest = (value: string) => createHmac('sha256', key).update(value).digest('hex');
  const run = <T>(work: (tx: FamilyTransaction, now: number) => Promise<T>) =>
    transact(store, clock, work);
  async function throttle(id: string, max: number, period: number) {
    const allowed = await run(async (tx, now) => {
      const key = 'limit:' + id;
      const entry = await tx.get<{ count: number; until: number }>(key);
      if (entry && entry.count >= max) return false;
      const until = entry?.until ?? now + period;
      tx.put(key, { count: (entry?.count ?? 0) + 1, until }, until);
      return true;
    });
    if (!allowed) throw new HttpError(429, 'RATE_LIMIT', 'Wait before trying again.');
  }

  async function dispatch({ walkId, episode, chat }: Dispatch) {
    if (!options.telegram) return;
    const eligible = await run(async (tx, now) => {
      const walk = await tx.get<Walk>('walk:' + walkId);
      if (!walk || walk.endedAt !== null || walk.expires <= now || now - walk.updateAt > 30_000 ||
          walk.alert?.episode !== episode || walk.alert.delivery !== 'pending' ||
          walk.state.status !== 'OUTSIDE' || walk.outsideSince === null) return false;
      const link = await tx.get<Link>('link:' + walk.linkId);
      const binding = link && await tx.get<Binding>('chat:' + link.family);
      return link?.state === 'active' && link.alerts && binding?.chat === chat;
    });
    const delivery = eligible ? await options.telegram.send(chat).catch(() => 'uncertain' as const) : 'in_app';
    await run(async tx => {
      const walk = await tx.get<Walk>('walk:' + walkId);
      if (walk?.alert?.episode !== episode || walk.alert.delivery !== 'pending') return;
      walk.alert.delivery = delivery;
      saveWalk(tx, walk);
    });
  }

  function saveWalk(tx: FamilyTransaction, walk: Walk) {
    tx.put('walk:' + walk.id, walk, (walk.endedAt ?? walk.expires) + 30 * minute);
  }

  async function route(path: string, method: string, principal: Principal, body: () => Promise<unknown>, ip: string) {
    const id = principal.principalId;
    const expiry = Date.parse(principal.expiresAt);
    if (path === '/v1/pairing/codes' && method === 'POST') {
      acl(principal, 'adult');
      await throttle('code:' + id, 5, 10 * minute);
      const code = randomBytes(5).toString('hex').toUpperCase();
      const hash = digest('pair:' + code);
      return run(async (tx, now) => {
        const prior = await tx.get<string>('code-owner:' + id);
        if (prior) tx.delete('code:' + prior);
        const expiresAt = Math.min(now + 10 * minute, expiry);
        tx.put('code:' + hash, { adult: id, adultExpiry: expiry }, expiresAt);
        tx.put('code-owner:' + id, hash, expiresAt);
        return { code, expiresAt };
      });
    }
    if (path === '/v1/pairing/claim' && method === 'POST') {
      acl(principal, 'family');
      await throttle('claim-ip:' + digest(ip), 20, 10 * minute);
      await throttle('claim:' + id, 5, 10 * minute);
      const { code } = z.strictObject({ code: z.string().trim().regex(/^[0-9a-f]{10}$/i) }).parse(await body());
      const codeKey = 'code:' + digest('pair:' + code.toUpperCase());
      return run(async (tx, now) => {
        const pair = await tx.get<Pair>(codeKey);
        if (!pair) throw notFound();
        const [adultLinks, familyLinks] = await Promise.all([linksFor(tx, pair.adult), linksFor(tx, id)]);
        if (adultLinks.some(link => link.family === id) || adultLinks.length >= 8 || familyLinks.length >= 8) {
          throw new HttpError(409, 'PAIR_LIMIT', 'The link is already requested or the device has reached its link limit.');
        }
        const link: Link = { id: randomUUID(), adult: pair.adult, family: id, alerts: false,
          expires: Math.min(pair.adultExpiry, expiry, now + 10 * minute),
          approvedUntil: Math.min(pair.adultExpiry, expiry), state: 'pending', walkId: null };
        tx.delete(codeKey);
        tx.put('link:' + link.id, link, link.expires);
        tx.put('links:' + pair.adult, [...adultLinks.map(l => l.id), link.id], pair.adultExpiry);
        tx.put('links:' + id, [...familyLinks.map(l => l.id), link.id], expiry);
        return { id: link.id };
      });
    }
    if (path === '/v1/pairing/requests' && method === 'GET') {
      return run(async tx => (await linksFor(tx, id)).map(link => ({ id: link.id, state: link.state, alerts: link.alerts })));
    }
    const pair = pairAction.exec(path);
    if (pair && method === 'POST') {
      const approval = pair[2] === 'approve'
        ? z.strictObject({ shareStatus: z.literal(true), shareAlerts: z.boolean() }).parse(await body())
        : null;
      return run(async tx => {
        const linkKey = 'link:' + pair[1];
        const link = await tx.get<Link>(linkKey);
        if (!link || (link.adult !== id && link.family !== id)) throw notFound();
        if (approval) {
          if (link.adult !== id) throw forbidden();
          if (link.state !== 'pending') throw new HttpError(409, 'LINK_ALREADY_ACTIVE', 'This link is already approved.');
          link.expires = link.approvedUntil;
          link.state = 'active';
          link.alerts = approval.shareAlerts;
          tx.put(linkKey, link, link.expires);
        } else {
          tx.delete(linkKey);
          if (link.walkId) {
            tx.delete('walk:' + link.walkId);
            tx.delete('zone:' + link.walkId);
            const active = 'active:' + link.adult;
            if (await tx.get<string>(active) === link.walkId) tx.delete(active);
          }
        }
        return { ok: true };
      });
    }
    if (path === '/v1/family/status' && method === 'GET') {
      acl(principal, 'family');
      return run(async (tx, now) => {
        const links = await linksFor(tx, id);
        const summaries = await Promise.all(links.map(async link => {
          if (link.family !== id || link.state !== 'active' || !link.walkId) return null;
          const walk = await tx.get<Walk>('walk:' + link.walkId);
          return walk ? status(walk, link, now) : null;
        }));
        return summaries.filter(s => s !== null);
      });
    }
    if (path === '/v1/walks' && method === 'POST') {
      acl(principal, 'adult');
      const input = z.strictObject({ mode: z.literal('live'), linkId: z.uuid(),
        zone: z.strictObject({ ...zoneShape, radiusM: z.number().min(50).max(2000) }) }).parse(await body());
      await throttle('walk:' + id, 12, 30 * minute);
      return run(async (tx, now) => {
        const link = await tx.get<Link>('link:' + input.linkId);
        if (!link || link.adult !== id || link.state !== 'active') throw notFound();
        const activeKey = 'active:' + id;
        if (await tx.get<string>(activeKey)) throw new HttpError(409, 'WALK_ACTIVE', 'End the active shared walk first.');
        if (link.walkId) {
          tx.delete('walk:' + link.walkId);
          tx.delete('zone:' + link.walkId);
        }
        const walk: Walk = { id: randomUUID(), linkId: link.id, state: startWalk(now),
          expires: Math.min(now + 120 * minute, link.expires), endedAt: null, updateAt: now,
          outsideSince: null, sequence: -1, pausedAt: null, alert: null };
        link.walkId = walk.id;
        tx.put('link:' + link.id, link, link.expires);
        tx.put(activeKey, walk.id, walk.expires);
        saveWalk(tx, walk);
        tx.put('zone:' + walk.id, input.zone, walk.expires);
        return { id: walk.id, startedAt: now };
      });
    }
    const action = walkAction.exec(path);
    if (action && (method === 'GET' && action[2] === 'status' || method === 'POST' && action[2] !== 'status')) {
      const sample = action[2] === 'samples' ? sampleSchema.parse(await body()) : null;
      if (sample) {
        acl(principal, 'adult');
        await throttle('samples:' + id, 30, minute);
      }
      const result = await run(async (tx, now) => {
        const walk = await tx.get<Walk>('walk:' + action[1]);
        const link = walk && await tx.get<Link>('link:' + walk.linkId);
        if (!walk || !link || link.walkId !== walk.id || link.state !== 'active' ||
            (method === 'POST' ? link.adult !== id : link.adult !== id && link.family !== id)) throw notFound();
        let notification: Dispatch | undefined;
        if (method === 'POST' && walk.endedAt === null) {
          if (action[2] === 'end' || walk.expires <= now) {
            stop(walk, Math.min(now, walk.expires));
            const activeKey = 'active:' + id;
            if (await tx.get<string>(activeKey) === walk.id) tx.delete(activeKey);
            tx.delete('zone:' + walk.id);
            saveWalk(tx, walk);
          } else if (action[2] === 'pause') {
            const zone = await tx.get<WalkZone>('zone:' + walk.id);
            if (!zone) throw notFound();
            walk.state = updateWalk(walk.state, zone, { type: 'pause', now });
            walk.outsideSince = null;
            walk.pausedAt = now;
            saveWalk(tx, walk);
          } else if (sample && sample.sequence > walk.sequence &&
              (walk.pausedAt === null || sample.at > walk.pausedAt)) {
            const zone = await tx.get<WalkZone>('zone:' + walk.id);
            if (!zone) throw notFound();
            notification = await applySample(tx, walk, link, zone, sample, now);
            saveWalk(tx, walk);
          }
        }
        return { data: status(walk, link, now), notification };
      });
      if (result.notification) await dispatch(result.notification);
      return result.data;
    }
    if (path === '/v1/telegram/link' && method === 'POST') {
      acl(principal, 'family');
      const telegram = options.telegram;
      if (!telegram) throw new HttpError(503, 'TELEGRAM_UNAVAILABLE', 'Telegram is not configured.');
      await throttle('telegram:' + id, 5, 10 * minute);
      const token = randomBytes(24).toString('base64url');
      return run(async (tx, now) => {
        const prior = await tx.get<string>('start-owner:' + id);
        if (prior) tx.delete('start:' + prior);
        const hash = digest('start:' + token);
        const until = Math.min(expiry, now + 10 * minute);
        tx.put('start:' + hash, { family: id, deviceExpiry: expiry }, until);
        tx.put('start-owner:' + id, hash, until);
        return { url: `https://t.me/${telegram.bot}?start=${token}` };
      });
    }
    if (path === '/v1/telegram/status' && method === 'GET') {
      acl(principal, 'family');
      return run(async tx => ({ configured: Boolean(options.telegram), linked: Boolean(await tx.get('chat:' + id)) }));
    }
    if (path === '/v1/telegram/unlink' && method === 'POST') {
      acl(principal, 'family');
      return run(async tx => {
        const binding = await tx.get<Binding>('chat:' + id);
        if (binding && await tx.get<string>('chat-owner:' + binding.chat) === id) tx.delete('chat-owner:' + binding.chat);
        const pending = await tx.get<string>('start-owner:' + id);
        if (pending) tx.delete('start:' + pending);
        tx.delete('start-owner:' + id);
        tx.delete('chat:' + id);
        return { ok: true };
      });
    }
    return undefined;
  }

  async function applySample(tx: FamilyTransaction, walk: Walk, link: Link, zone: WalkZone, sample: z.infer<typeof sampleSchema>, now: number) {
    if (sample.at < walk.state.startedAt || sample.at > now + 2_000 || now - sample.at > 30_000) {
      throw new HttpError(400, 'INVALID_SAMPLE_TIME', 'Sample time is outside the accepted range.');
    }
    const previous = walk.state;
    const { sequence, ...fix } = sample;
    walk.state = updateWalk(previous, zone, { type: 'sample', now, fix });
    walk.sequence = sequence;
    if (walk.state === previous) return;
    const outside = walk.state.status === 'OUTSIDE' && walk.state.reason === null;
    const gap = now - walk.updateAt > 30_000 ||
      (previous.lastFix !== null && fix.at - previous.lastFix.at > 30_000);
    walk.updateAt = now;
    walk.outsideSince = outside ? (gap ? now : walk.outsideSince ?? now) : null;
    const episode = walk.state.episode;
    if (!link.alerts || episode === null || walk.outsideSince === null ||
        now - walk.outsideSince < 30_000 || walk.alert?.episode === episode) return;
    const chat = options.telegram ? await tx.get<Binding>('chat:' + link.family) : undefined;
    walk.alert = { episode, at: now, delivery: chat ? 'pending' : 'in_app' };
    return chat && { walkId: walk.id, episode, chat: chat.chat };
  }

  return {
    onboarding: (ip: string) => throttle('onboard:' + digest(ip), 30, minute),
    route,
    async bindTelegram(token: string, chat: number) {
      if (!options.telegram || !/^[\w-]{32}$/.test(token) || !Number.isSafeInteger(chat) || chat <= 0) return false;
      const hash = digest('start:' + token);
      return run(async tx => {
        const entry = await tx.get<{ family: string; deviceExpiry: number }>('start:' + hash);
        if (!entry) return false;
        const oldChat = await tx.get<Binding>('chat:' + entry.family);
        const oldFamily = await tx.get<string>('chat-owner:' + chat);
        if (oldFamily && oldFamily !== entry.family) tx.delete('chat:' + oldFamily);
        if (oldChat && oldChat.chat !== chat) tx.delete('chat-owner:' + oldChat.chat);
        tx.delete('start:' + hash);
        tx.delete('start-owner:' + entry.family);
        tx.put('chat:' + entry.family, { chat, deviceExpiry: entry.deviceExpiry }, entry.deviceExpiry);
        tx.put('chat-owner:' + chat, entry.family, entry.deviceExpiry);
        return true;
      });
    },
  };
}
