import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { startWalk, updateWalk } from '../../../packages/core/src/geofence.js';
import type { WalkState, WalkZone } from '../../../packages/core/src/geofence.js';
import { HttpError } from './http-error.js';

export type Principal = { principalId: string; role: 'adult' | 'family'; expiresAt: string };
export type Telegram = { bot: string; send: (chat: number) => Promise<'sent' | 'failed' | 'uncertain'> };
type Pair = { adult: string; adultExpiry: number; expires: number };
type Link = { id: string; adult: string; family: string; expires: number; approvedUntil: number; state: 'pending' | 'active'; alerts: boolean };
type Alert = { episode: number; at: number; delivery: 'in_app' | 'pending' | 'sent' | 'failed' | 'uncertain' };
type Walk = {
  id: string; link: Link; zone: WalkZone | null; state: WalkState; expires: number;
  endedAt: number | null; updateAt: number; outsideSince: number | null;
  sequence: number; pausedAt: number; alert: Alert | null;
};
const zoneShape = { lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) };
const minute = 60_000;
const notFound = () => new HttpError(404, 'NOT_FOUND', 'The link or walk is unavailable.');
const forbidden = () => new HttpError(403, 'FORBIDDEN', 'This action is unavailable for this device.');

export function familyService(options: { clock?: () => number; telegram?: Telegram } = {}) {
  const clock = options.clock ?? Date.now;
  const key = randomBytes(32);
  const digest = (value: string) => createHmac('sha256', key).update(value).digest('hex');
  const codes = new Map<string, Pair>();
  const links = new Map<string, Link>();
  const walks = new Map<string, Walk>();
  const limits = new Map<string, { count: number; until: number }>();
  const starts = new Map<string, { family: string; expires: number; deviceExpiry: number }>();
  const chats = new Map<string, { chat: number; expires: number }>();
  const acl = (principal: Principal, role: Principal['role']) => {
    if (principal.role !== role) throw forbidden();
  };
  const stop = (walk: Walk, now: number) => {
    if (walk.endedAt !== null) return;
    walk.state = { ...walk.state, status: 'STOPPED', episode: null, streak: null, lastFix: null };
    walk.zone = null;
    walk.endedAt = now;
  };
  const prune = (now: number) => {
    for (const [id, walk] of walks) {
      if (walk.expires <= now) stop(walk, walk.expires);
      if (walk.endedAt !== null && now - walk.endedAt >= 30 * minute) walks.delete(id);
    }
    for (const map of [codes, links, starts, chats]) {
      for (const [id, entry] of map) if (entry.expires <= now) map.delete(id);
    }
    for (const [id, limit] of limits) if (limit.until <= now) limits.delete(id);
  };
  function throttle(id: string, max: number, period: number, now: number) {
    const entry = limits.get(id);
    if (entry && entry.until > now) {
      if (entry.count >= max) throw new HttpError(429, 'RATE_LIMIT', 'Wait before trying again.');
      entry.count++;
    } else limits.set(id, { count: 1, until: now + period });
  }
  function status(walk: Walk, now: number) {
    const stopped = walk.endedAt !== null;
    const paused = !stopped && (now - walk.updateAt > 30_000 ||
      walk.state.reason === 'paused' || walk.state.reason === 'stale');
    const visible = paused ? 'UNKNOWN' : walk.state.status;
    return { id: walk.id, linkId: walk.link.id, phase: stopped ? 'completed' :
      paused ? 'paused' : visible === 'UNKNOWN' ? 'uncertain' : 'active',
      status: visible, lastUpdateAt: walk.updateAt, endedAt: walk.endedAt,
      alert: walk.link.alerts ? walk.alert : null };
  }

  async function route(path: string, method: string, p: Principal, body: () => Promise<unknown>, ip: string) {
    const now = clock();
    prune(now);
    const id = p.principalId;
    const expiry = Date.parse(p.expiresAt);
    if (path === '/v1/pairing/codes' && method === 'POST') {
      acl(p, 'adult');
      throttle('code:' + id, 5, 10 * minute, now);
      for (const [hash, entry] of codes) if (entry.adult === id) codes.delete(hash);
      const code = randomBytes(5).toString('hex').toUpperCase();
      const expires = Math.min(now + 10 * minute, expiry);
      codes.set(digest(code), { adult: id, adultExpiry: expiry, expires });
      return { code, expiresAt: expires };
    }
    if (path === '/v1/pairing/claim' && method === 'POST') {
      acl(p, 'family');
      throttle('claim:' + id, 5, 10 * minute, now);
      throttle('claim-ip:' + ip, 20, 10 * minute, now);
      const { code } = z.strictObject({ code: z.string().trim().regex(/^[0-9a-f]{10}$/i) }).parse(await body());
      const hash = digest(code.toUpperCase());
      const pair = codes.get(hash);
      if (!pair || pair.expires <= clock()) throw notFound();
      const existing = [...links.values()];
      if (existing.some(link => link.adult === pair.adult && link.family === id) ||
          existing.filter(link => link.adult === pair.adult).length >= 8 ||
          existing.filter(link => link.family === id).length >= 8) {
        throw new HttpError(409, 'PAIR_LIMIT', 'The link is already requested or the device has reached its link limit.');
      }
      codes.delete(hash);
      const link: Link = { id: randomUUID(), adult: pair.adult, family: id, alerts: false,
        expires: Math.min(pair.adultExpiry, expiry, clock() + 10 * minute),
        approvedUntil: Math.min(pair.adultExpiry, expiry), state: 'pending' };
      links.set(link.id, link);
      return { id: link.id };
    }
    if (path === '/v1/pairing/requests' && method === 'GET') {
      return [...links.values()].filter(link => link.adult === id || link.family === id)
        .map(link => ({ id: link.id, state: link.state, alerts: link.alerts }));
    }
    const pairAction = /^\/v1\/pairing\/([^/]+)\/(approve|revoke)$/.exec(path);
    if (pairAction && method === 'POST') {
      const approval = pairAction[2] === 'approve'
        ? z.strictObject({ shareStatus: z.literal(true), shareAlerts: z.boolean() }).parse(await body())
        : null;
      prune(clock());
      const link = links.get(pairAction[1]!);
      if (!link || (link.adult !== id && link.family !== id)) throw notFound();
      if (approval) {
        if (link.adult !== id) throw forbidden();
        if (link.state !== 'pending') throw new HttpError(409, 'LINK_ALREADY_ACTIVE', 'This link is already approved.');
        // The claimant must reauthenticate by the time its device token expires.
        link.expires = link.approvedUntil;
        link.state = 'active';
        link.alerts = approval.shareAlerts;
      } else {
        links.delete(link.id);
        for (const [walkId, walk] of walks) if (walk.link === link) {
          stop(walk, clock());
          walks.delete(walkId);
        }
      }
      return { ok: true };
    }
    if (path === '/v1/family/status' && method === 'GET') {
      acl(p, 'family');
      return [...walks.values()].filter(walk => walk.link.family === id &&
        links.get(walk.link.id) === walk.link && walk.link.state === 'active').map(walk => status(walk, now));
    }
    if (path === '/v1/walks' && method === 'POST') {
      acl(p, 'adult');
      const input = z.strictObject({ mode: z.literal('live'), linkId: z.uuid(),
        zone: z.strictObject({ ...zoneShape, radiusM: z.number().min(50).max(2000) }) }).parse(await body());
      const startedAt = clock();
      prune(startedAt);
      const link = links.get(input.linkId);
      if (!link || link.adult !== id || link.state !== 'active') throw notFound();
      const prior = [...walks.values()].find(w => w.link.adult === id && w.endedAt === null);
      if (prior) throw new HttpError(409, 'WALK_ACTIVE', 'End the active shared walk first.');
      throttle('walk:' + id, 12, 30 * minute, startedAt);
      const walk: Walk = { id: randomUUID(), link, zone: input.zone, state: startWalk(startedAt),
        expires: Math.min(startedAt + 120 * minute, link.expires), endedAt: null, updateAt: startedAt,
        outsideSince: null, sequence: -1, pausedAt: -Infinity, alert: null };
      walks.set(walk.id, walk);
      return { id: walk.id, startedAt };
    }
    const action = /^\/v1\/walks\/([^/]+)\/(samples|pause|end|status)$/.exec(path);
    if (action) {
      const sample = action[2] === 'samples' && method === 'POST'
        ? z.strictObject({ ...zoneShape, accuracyM: z.number().positive().max(100_000),
          at: z.number().finite(), sequence: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER) }).parse(await body())
        : null;
      const receivedAt = clock();
      prune(receivedAt);
      const walk = walks.get(action[1]!);
      if (!walk || links.get(walk.link.id) !== walk.link || walk.link.state !== 'active') throw notFound();
      if (action[2] === 'status' && method === 'GET' && (walk.link.family === id || walk.link.adult === id)) {
        return status(walk, receivedAt);
      }
      if (method !== 'POST' || walk.link.adult !== id) throw notFound();
      if (action[2] === 'end') stop(walk, receivedAt);
      else if (action[2] === 'pause' && walk.zone) {
        walk.state = updateWalk(walk.state, walk.zone, { type: 'pause', now: receivedAt });
        walk.outsideSince = null;
        walk.pausedAt = receivedAt;
      } else if (sample && walk.zone && sample.sequence > walk.sequence && sample.at > walk.pausedAt) {
        if (sample.at < walk.state.startedAt || sample.at > receivedAt + 2_000 || receivedAt - sample.at > 30_000) {
          throw new HttpError(400, 'INVALID_SAMPLE_TIME', 'Sample time is outside the accepted range.');
        }
        throttle('samples:' + id, 30, minute, receivedAt);
        const previous = walk.state;
        const { sequence, ...fix } = sample;
        walk.state = updateWalk(previous, walk.zone, { type: 'sample', now: receivedAt, fix });
        walk.sequence = sequence;
        if (walk.state !== previous) {
          const outside = walk.state.status === 'OUTSIDE' && walk.state.reason === null;
          const gap = receivedAt - walk.updateAt > 30_000 ||
            (previous.lastFix !== null && fix.at - previous.lastFix.at > 30_000);
          walk.updateAt = receivedAt;
          walk.outsideSince = outside ? (gap ? receivedAt : walk.outsideSince ?? receivedAt) : null;
          const episode = walk.state.episode;
          if (walk.link.alerts && episode !== null && walk.outsideSince !== null &&
              receivedAt - walk.outsideSince >= 30_000 && walk.alert?.episode !== episode) {
            const chat = chats.get(walk.link.family);
            const alert: Alert = { episode, at: receivedAt, delivery: chat && options.telegram ? 'pending' : 'in_app' };
            walk.alert = alert;
            if (chat && options.telegram && links.get(walk.link.id) === walk.link && walk.endedAt === null) {
              // Claim synchronously before calling Telegram. Timeouts are never automatically resent.
              void options.telegram.send(chat.chat).then(delivery => { alert.delivery = delivery; },
                () => { alert.delivery = 'uncertain'; });
            }
          }
        }
      }
      return status(walk, receivedAt);
    }
    if (path === '/v1/telegram/link' && method === 'POST') {
      acl(p, 'family');
      if (!options.telegram) throw new HttpError(503, 'TELEGRAM_UNAVAILABLE', 'Telegram is not configured.');
      throttle('telegram:' + id, 5, 10 * minute, now);
      for (const [hash, entry] of starts) if (entry.family === id) starts.delete(hash);
      const token = randomBytes(24).toString('base64url');
      starts.set(digest(token), { family: id, expires: Math.min(expiry, now + 10 * minute), deviceExpiry: expiry });
      return { url: `https://t.me/${options.telegram.bot}?start=${token}` };
    }
    if (path === '/v1/telegram/status' && method === 'GET') {
      acl(p, 'family');
      return { configured: Boolean(options.telegram), linked: chats.has(id) };
    }
    if (path === '/v1/telegram/unlink' && method === 'POST') {
      acl(p, 'family');
      chats.delete(id);
      for (const [hash, entry] of starts) if (entry.family === id) starts.delete(hash);
      return { ok: true };
    }
    return undefined;
  }

  return {
    onboarding(ip: string) {
      const now = clock();
      prune(now);
      throttle('onboard:' + ip, 30, minute, now);
    },
    route,
    bindTelegram(token: string, chat: number) {
      if (!options.telegram || !/^[\w-]{32}$/.test(token) || !Number.isSafeInteger(chat) || chat <= 0) return false;
      prune(clock());
      const hash = digest(token);
      const entry = starts.get(hash);
      if (!entry) return false;
      starts.delete(hash);
      for (const [id, binding] of chats) if (binding.chat === chat) chats.delete(id);
      chats.set(entry.family, { chat, expires: entry.deviceExpiry });
      return true;
    },
  };
}
