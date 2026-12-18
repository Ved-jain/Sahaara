import { useEffect, useState } from 'react';
import type { SahaaraApiClient } from '../api/client';
import type { Language } from '../api/types';
import { walkCopy } from './walkCopy';
import type { WalkStatus } from '../../../../packages/core/src/geofence';

export type FamilyLink = { id: string; state: 'pending' | 'active'; alerts: boolean };
type SharedStatus = {
  id: string; linkId: string; status: WalkStatus; phase: 'active' | 'paused' | 'uncertain' | 'completed';
  lastUpdateAt: number; endedAt: number | null;
  alert: { episode: number; at: number; delivery: 'in_app' | 'pending' | 'sent' | 'failed' | 'uncertain' } | null;
};
const button = 'min-h-12 rounded-xl border border-border bg-surface px-4 py-2 font-bold';
const copy = {
  en: {
    title: 'Family sharing', adult: 'Manage sharing', family: 'Family dashboard', create: 'Create pairing code',
    claim: 'Request pairing', code: 'Pairing code', approve: 'Approve status sharing', revoke: 'Revoke access',
    statusConsent: 'Share walking status and update times when I start a shared walk.',
    alertConsent: 'Also share sustained departure alerts and allow Telegram delivery if linked.',
    pending: 'Awaiting approval', paired: 'Approved', empty: 'No shared walks to display.',
    expires: 'Expires', refresh: 'Refresh', telegram: 'Link Telegram', unlink: 'Unlink Telegram',
    unavailable: 'Telegram is unavailable on this server.', linked: 'Telegram is linked.',
    failure: 'Unable to complete this action. Check the server connection, code, or permissions and try again.',
    contact: 'Open Telegram and tap Start, then refresh.',
    active: 'Active', paused: 'Paused', uncertain: 'Location uncertain', completed: 'Completed',
    update: 'Last update', ended: 'Ended', alert: 'Sustained departure alert',
    delivery: { in_app: 'Shown here only', pending: 'Telegram pending', sent: 'Telegram sent',
      failed: 'Telegram delivery failed', uncertain: 'Telegram delivery unconfirmed' },
  },
  hi: {
    title: 'परिवार के साथ साझा करें', adult: 'साझाकरण प्रबंधित करें', family: 'परिवार की स्क्रीन',
    create: 'जोड़ने का कोड बनाएं', claim: 'जोड़ने का अनुरोध भेजें', code: 'जोड़ने का कोड',
    approve: 'स्थिति साझा करने की अनुमति दें', revoke: 'पहुँच हटाएँ',
    statusConsent: 'साझा सैर शुरू करने पर उसकी स्थिति और अपडेट का समय साझा करें।',
    alertConsent: 'क्षेत्र से लगातार बाहर रहने की सूचना भी साझा करें और जुड़े Telegram पर भेजने की अनुमति दें।',
    pending: 'अनुमति का इंतज़ार', paired: 'अनुमति मिल गई', empty: 'कोई साझा सैर उपलब्ध नहीं है।',
    expires: 'समाप्ति का समय', refresh: 'ताज़ा करें', telegram: 'Telegram जोड़ें', unlink: 'Telegram हटाएँ',
    unavailable: 'इस सर्वर पर Telegram उपलब्ध नहीं है।', linked: 'Telegram जुड़ा है।',
    failure: 'कार्रवाई पूरी नहीं हुई। कनेक्शन, कोड या अनुमति जाँचकर दोबारा कोशिश करें।',
    contact: 'Telegram खोलकर Start दबाएँ, फिर स्क्रीन ताज़ा करें।',
    active: 'चालू', paused: 'रुकी हुई', uncertain: 'स्थान स्पष्ट नहीं', completed: 'समाप्त',
    update: 'आखिरी अपडेट', ended: 'समाप्ति', alert: 'क्षेत्र से लगातार बाहर रहने की सूचना',
    delivery: { in_app: 'सिर्फ यहाँ दिखाई गई', pending: 'Telegram पर भेज रहे हैं', sent: 'Telegram पर भेजी गई',
      failed: 'Telegram पर नहीं भेजी जा सकी', uncertain: 'Telegram पर पहुँचने की पुष्टि नहीं हुई' },
  },
};

export function FamilyPanel({ language, adult, family, onAdultLinks }: {
  language: Language; adult: SahaaraApiClient; family: SahaaraApiClient;
  onAdultLinks: (links: FamilyLink[]) => void;
}) {
  const t = copy[language];
  const [view, setView] = useState<'adult' | 'family' | null>(null);
  const [links, setLinks] = useState<FamilyLink[]>([]);
  const [sessions, setSessions] = useState<SharedStatus[]>([]);
  const [pair, setPair] = useState<{ code: string; expiresAt: number } | null>(null);
  const [entered, setEntered] = useState('');
  const [consent, setConsent] = useState<Record<string, { status: boolean; alerts: boolean }>>({});
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [telegram, setTelegram] = useState({ configured: false, linked: false });
  const [linkUrl, setLinkUrl] = useState('');
  const client = view === 'family' ? family : adult;

  useEffect(() => {
    if (!view) return;
    let canceled = false;
    let loading = false;
    const controller = new AbortController();
    async function load() {
      if (loading) return;
      loading = true;
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8_000)]);
      try {
        const next = await client.familyRequest<FamilyLink[]>('/pairing/requests', undefined, signal);
        if (canceled) return;
        setLinks(next);
        if (view === 'adult') onAdultLinks(next);
        else {
          const [walks, telegramStatus] = await Promise.all([
            client.familyRequest<SharedStatus[]>('/family/status', undefined, signal),
            client.familyRequest<typeof telegram>('/telegram/status', undefined, signal),
          ]);
          if (canceled) return;
          setSessions(walks);
          setTelegram(telegramStatus);
        }
      } catch {
        if (!canceled) {
          setLinks([]);
          setSessions([]);
          setError(true);
          if (view === 'adult') onAdultLinks([]);
        }
      } finally {
        loading = false;
      }
    }
    void load();
    const timer = window.setInterval(() => void load(), 5_000);
    return () => {
      canceled = true;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [client, view, refresh, onAdultLinks]);

  async function act(operation: () => Promise<unknown>) {
    setBusy(true);
    setError(false);
    try {
      await operation();
      setRefresh(value => value + 1);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  function select(next: 'adult' | 'family') {
    setLinks([]);
    setSessions([]);
    setPair(null);
    setLinkUrl('');
    setError(false);
    setView(next);
  }

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5" aria-labelledby="family-title">
      <h2 id="family-title" className="text-xl font-bold">{t.title}</h2>
      <div className="flex flex-wrap gap-2">
        <button className={button} type="button" disabled={busy} aria-pressed={view === 'adult'} onClick={() => select('adult')}>{t.adult}</button>
        <button className={button} type="button" disabled={busy} aria-pressed={view === 'family'} onClick={() => select('family')}>{t.family}</button>
      </div>
      {error && <p role="alert">{t.failure}</p>}
      {view && (
        <div className="space-y-3">
          <button type="button" className={button} onClick={() => { setError(false); setRefresh(value => value + 1); }}>{t.refresh}</button>
          {view === 'adult' ? (
            <>
              <button className={button} type="button" disabled={busy} onClick={() => void act(async () =>
                setPair(await client.familyRequest<typeof pair>('/pairing/codes', {})))}>{t.create}</button>
              {pair && <p role="status"><strong className="font-mono text-xl">{pair.code}</strong> · {t.expires} {new Date(pair.expiresAt).toLocaleTimeString(language)}</p>}
            </>
          ) : (
            <>
              <form className="space-y-2" onSubmit={event => { event.preventDefault(); void act(async () => {
                await client.familyRequest('/pairing/claim', { code: entered });
                setEntered('');
              }); }}>
                <label className="block font-semibold">{t.code}<input className="block min-h-12 w-full rounded-xl border border-border px-3"
                  value={entered} required minLength={10} maxLength={10} pattern="[0-9A-Fa-f]{10}"
                  autoComplete="off" onChange={event => setEntered(event.target.value)} /></label>
                <button className={button} type="submit" disabled={busy}>{t.claim}</button>
              </form>
              {!telegram.configured && <p>{t.unavailable}</p>}
              {telegram.configured && (telegram.linked ? (
                <div><p>{t.linked}</p><button className={button} type="button" disabled={busy} onClick={() => void act(async () => {
                  await client.familyRequest('/telegram/unlink', {}); setLinkUrl('');
                })}>{t.unlink}</button></div>
              ) : <button className={button} type="button" disabled={busy} onClick={() => void act(async () => {
                const result = await client.familyRequest<{ url: string }>('/telegram/link', {});
                const url = new URL(result.url);
                if (url.origin === 'https://t.me') setLinkUrl(url.href);
              })}>{t.telegram}</button>)}
              {linkUrl && !telegram.linked && <a className="block min-h-12 underline" href={linkUrl} rel="noreferrer" target="_blank">{t.contact}</a>}
              {sessions.length === 0 && <p>{t.empty}</p>}
              {sessions.map(session => (
                <article key={session.id} className="rounded-xl bg-surface-subtle p-4" aria-label={t[session.phase]}>
                  <p className="font-bold">{t[session.phase]} · {session.linkId.slice(0, 8)}</p>
                  {session.phase === 'active' && <p>{walkCopy[language].status[session.status]}</p>}
                  <p>{session.endedAt ? t.ended : t.update} {new Date(session.endedAt ?? session.lastUpdateAt).toLocaleTimeString(language)}</p>
                  {session.alert && <p>{t.alert} · {new Date(session.alert.at).toLocaleTimeString(language)} · {t.delivery[session.alert.delivery]}</p>}
                </article>
              ))}
            </>
          )}
          {links.map(link => (
            <div key={link.id} className="space-y-2 rounded-xl bg-surface-subtle p-4">
              <p className="font-bold">{link.state === 'active' ? t.paired : t.pending} · {link.id.slice(0, 8)}</p>
              {view === 'adult' && link.state === 'pending' && (
                <>
                  <label className="flex min-h-12 items-center gap-2"><input type="checkbox" checked={consent[link.id]?.status ?? false}
                    onChange={event => setConsent({ ...consent, [link.id]: { status: event.target.checked, alerts: consent[link.id]?.alerts ?? false } })} />{t.statusConsent}</label>
                  <label className="flex min-h-12 items-center gap-2"><input type="checkbox" checked={consent[link.id]?.alerts ?? false}
                    onChange={event => setConsent({ ...consent, [link.id]: { status: consent[link.id]?.status ?? false, alerts: event.target.checked } })} />{t.alertConsent}</label>
                  <button className={button} type="button" disabled={busy || !consent[link.id]?.status}
                    onClick={() => void act(() => adult.familyRequest(`/pairing/${link.id}/approve`,
                      { shareStatus: true, shareAlerts: consent[link.id]?.alerts ?? false }))}>{t.approve}</button>
                </>
              )}
              <button className={button} type="button" disabled={busy}
                onClick={() => void act(() => client.familyRequest(`/pairing/${link.id}/revoke`, {}))}>{t.revoke}</button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
