import { useEffect, useState } from 'react';
import { ApiClientError, type SahaaraApiClient } from '../api/client';
import type { Language } from '../api/types';
import { walkCopy } from './walkCopy';
import type { WalkStatus } from '../../../../packages/core/src/geofence';

export type FamilyLink = { id: string; state: 'pending' | 'active'; alerts: boolean };
type SharedStatus = {
  id: string;
  linkId: string;
  status: WalkStatus;
  phase: 'active' | 'paused' | 'uncertain' | 'completed';
  lastUpdateAt: number;
  endedAt: number | null;
  alert: {
    episode: number;
    at: number;
    delivery: 'in_app' | 'pending' | 'sent' | 'failed' | 'uncertain';
  } | null;
};

const button =
  'min-h-12 rounded-xl border border-border bg-surface px-4 py-2 text-base font-bold text-ink hover:bg-surface-subtle disabled:opacity-50';

const copy = {
  en: {
    title: 'Family sharing',
    subtitle: 'Choose your role below. Sharing only starts after the walker approves.',
    adult: 'Manage sharing',
    adultDesc: 'For the walker — create a one-time code and choose what family can see.',
    family: 'Family dashboard',
    familyDesc: 'For family members — enter a code to check live walk status.',
    create: 'Create pairing code',
    claim: 'Request pairing',
    code: 'Pairing code',
    approve: 'Approve status sharing',
    revoke: 'Revoke access',
    statusConsent: 'Share walking status and update times when I start a shared walk.',
    alertConsent: 'Also share sustained departure alerts and allow Telegram delivery if linked.',
    pending: 'Awaiting approval',
    paired: 'Approved',
    empty: 'No shared walks to display.',
    expires: 'Expires',
    refresh: 'Refresh',
    telegram: 'Link Telegram',
    unlink: 'Unlink Telegram',
    unavailable: 'Telegram is unavailable on this server.',
    linked: 'Telegram is linked.',
    failure:
      'Unable to complete this action. Check the server connection, code, or permissions and try again.',
    backendUnavailable:
      'Live walk pairing requires a pairing-enabled backend (use local `dev:api`, or share your voice via Apnapan above).',
    contact: 'Open Telegram and tap Start, then refresh.',
    active: 'Active',
    paused: 'Paused',
    uncertain: 'Location uncertain',
    completed: 'Completed',
    update: 'Last update',
    ended: 'Ended',
    alert: 'Sustained departure alert',
    delivery: {
      in_app: 'Shown here only',
      pending: 'Telegram pending',
      sent: 'Telegram sent',
      failed: 'Telegram delivery failed',
      uncertain: 'Telegram delivery unconfirmed',
    },
  },
  hi: {
    title: 'परिवार के साथ साझा करें',
    subtitle: 'नीचे अपनी भूमिका चुनें। सैर करने वाले की अनुमति के बिना कुछ साझा नहीं होता।',
    adult: 'साझाकरण प्रबंधित करें',
    adultDesc: 'सैर करने वाले के लिए — अस्थायी कोड बनाएं और अनुमति दें।',
    family: 'परिवार की स्क्रीन',
    familyDesc: 'परिवार के सदस्य के लिए — कोड डालकर सैर की स्थिति देखें।',
    create: 'जोड़ने का कोड बनाएं',
    claim: 'जोड़ने का अनुरोध भेजें',
    code: 'जोड़ने का कोड',
    approve: 'स्थिति साझा करने की अनुमति दें',
    revoke: 'पहुँच हटाएँ',
    statusConsent: 'साझा सैर शुरू करने पर उसकी स्थिति और अपडेट का समय साझा करें।',
    alertConsent:
      'क्षेत्र से लगातार बाहर रहने की सूचना भी साझा करें और जुड़े Telegram पर भेजने की अनुमति दें।',
    pending: 'अनुमति का इंतज़ार',
    paired: 'अनुमति मिल गई',
    empty: 'कोई साझा सैर उपलब्ध नहीं है।',
    expires: 'समाप्ति का समय',
    refresh: 'ताज़ा करें',
    telegram: 'Telegram जोड़ें',
    unlink: 'Telegram हटाएँ',
    unavailable: 'इस सर्वर पर Telegram उपलब्ध नहीं है।',
    linked: 'Telegram जुड़ा है।',
    failure: 'कार्रवाई पूरी नहीं हुई। कनेक्शन, कोड या अनुमति जाँचकर दोबारा कोशिश करें।',
    backendUnavailable:
      'इस सर्वर पर लाइव सैर पेयरिंग चालू नहीं है। दूर से आवाज़ साझा करने के लिए ऊपर अपनापन कोड इस्तेमाल करें।',
    contact: 'Telegram खोलकर Start दबाएँ, फिर स्क्रीन ताज़ा करें।',
    active: 'चालू',
    paused: 'रुकी हुई',
    uncertain: 'स्थान स्पष्ट नहीं',
    completed: 'समाप्त',
    update: 'आखिरी अपडेट',
    ended: 'समाप्ति',
    alert: 'क्षेत्र से लगातार बाहर रहने की सूचना',
    delivery: {
      in_app: 'सिर्फ यहाँ दिखाई गई',
      pending: 'Telegram पर भेज रहे हैं',
      sent: 'Telegram पर भेजी गई',
      failed: 'Telegram पर नहीं भेजी जा सकी',
      uncertain: 'Telegram पर पहुँचने की पुष्टि नहीं हुई',
    },
  },
};

export function FamilyPanel({
  language,
  adult,
  family,
  onAdultLinks,
}: {
  language: Language;
  adult: SahaaraApiClient;
  family: SahaaraApiClient;
  onAdultLinks: (links: FamilyLink[]) => void;
}) {
  const t = copy[language];
  const [view, setView] = useState<'adult' | 'family' | null>(null);
  const [links, setLinks] = useState<FamilyLink[]>([]);
  const [sessions, setSessions] = useState<SharedStatus[]>([]);
  const [pair, setPair] = useState<{ code: string; expiresAt: number } | null>(null);
  const [entered, setEntered] = useState('');
  const [consent, setConsent] = useState<Record<string, { status: boolean; alerts: boolean }>>({});
  const [error, setError] = useState<'generic' | 'unsupported' | null>(null);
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
        const next = await client.familyRequest<FamilyLink[]>(
          '/pairing/requests',
          undefined,
          signal,
        );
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
      } catch (err) {
        if (!canceled) {
          setLinks([]);
          setSessions([]);
          const unsupported =
            err instanceof ApiClientError && (err.status === 400 || err.status === 404);
          setError(unsupported ? 'unsupported' : 'generic');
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
    setError(null);
    try {
      await operation();
      setRefresh(value => value + 1);
    } catch (err) {
      const unsupported =
        err instanceof ApiClientError && (err.status === 400 || err.status === 404);
      setError(unsupported ? 'unsupported' : 'generic');
    } finally {
      setBusy(false);
    }
  }

  function select(next: 'adult' | 'family') {
    setLinks([]);
    setSessions([]);
    setPair(null);
    setLinkUrl('');
    setError(null);
    setView(next);
  }

  return (
    <section
      className="space-y-4 rounded-2xl border border-border bg-surface p-5"
      aria-labelledby="family-title"
    >
      <div className="space-y-1">
        <h2 id="family-title" className="text-xl font-bold text-ink">
          {t.title}
        </h2>
        <p className="text-base text-ink-muted">{t.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div
          className={`flex flex-col justify-between gap-3 rounded-xl border p-4 ${
            view === 'adult' ? 'border-brand bg-brand-soft/60' : 'border-border bg-canvas'
          }`}
        >
          <p className="text-sm font-medium text-ink-muted">{t.adultDesc}</p>
          <button
            className={`min-h-12 w-full rounded-xl px-4 py-2 text-base font-bold transition-colors ${
              view === 'adult'
                ? 'bg-brand text-white'
                : 'border border-border bg-surface text-ink hover:bg-surface-subtle'
            }`}
            type="button"
            disabled={busy}
            aria-pressed={view === 'adult'}
            onClick={() => select('adult')}
          >
            {t.adult}
          </button>
        </div>

        <div
          className={`flex flex-col justify-between gap-3 rounded-xl border p-4 ${
            view === 'family' ? 'border-brand bg-brand-soft/60' : 'border-border bg-canvas'
          }`}
        >
          <p className="text-sm font-medium text-ink-muted">{t.familyDesc}</p>
          <button
            className={`min-h-12 w-full rounded-xl px-4 py-2 text-base font-bold transition-colors ${
              view === 'family'
                ? 'bg-brand text-white'
                : 'border border-border bg-surface text-ink hover:bg-surface-subtle'
            }`}
            type="button"
            disabled={busy}
            aria-pressed={view === 'family'}
            onClick={() => select('family')}
          >
            {t.family}
          </button>
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-consider-border bg-consider-bg px-3.5 py-2.5 text-base font-medium text-consider-ink"
        >
          {error === 'unsupported' ? t.backendUnavailable : t.failure}
        </p>
      ) : null}

      {view ? (
        <div className="space-y-3 border-t border-border pt-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={button}
              onClick={() => {
                setError(null);
                setRefresh(value => value + 1);
              }}
            >
              {t.refresh}
            </button>

            {view === 'adult' ? (
              <button
                className="min-h-12 rounded-xl bg-brand px-4 py-2 text-base font-bold text-white hover:bg-brand-hover disabled:opacity-50"
                type="button"
                disabled={busy}
                onClick={() =>
                  void act(async () =>
                    setPair(await client.familyRequest<typeof pair>('/pairing/codes', {})),
                  )
                }
              >
                {t.create}
              </button>
            ) : null}
          </div>

          {view === 'adult' && pair ? (
            <p role="status" className="rounded-xl border border-brand/25 bg-brand-soft p-4 text-ink">
              <strong className="font-mono text-2xl tracking-wider">{pair.code}</strong>
              <span className="mt-1 block text-sm text-ink-muted">
                {t.expires} {new Date(pair.expiresAt).toLocaleTimeString(language)}
              </span>
            </p>
          ) : null}

          {view === 'family' ? (
            <>
              <form
                className="space-y-2.5"
                onSubmit={event => {
                  event.preventDefault();
                  void act(async () => {
                    await client.familyRequest('/pairing/claim', { code: entered });
                    setEntered('');
                  });
                }}
              >
                <label htmlFor="family-pairing-code" className="block font-semibold text-ink">
                  {t.code}
                  <input
                    id="family-pairing-code"
                    name="pairingCode"
                    className="mt-1 block min-h-12 w-full rounded-xl border border-border bg-canvas px-3.5 text-base font-normal text-ink"
                    value={entered}
                    required
                    minLength={10}
                    maxLength={10}
                    pattern="[0-9A-Fa-f]{10}"
                    autoComplete="off"
                    onChange={event => setEntered(event.target.value)}
                  />
                </label>
                <button className={button} type="submit" disabled={busy}>
                  {t.claim}
                </button>
              </form>

              {!telegram.configured ? (
                <p className="text-sm text-ink-muted">{t.unavailable}</p>
              ) : telegram.linked ? (
                <div className="space-y-2">
                  <p className="text-base font-semibold text-favourable-ink">{t.linked}</p>
                  <button
                    className={button}
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void act(async () => {
                        await client.familyRequest('/telegram/unlink', {});
                        setLinkUrl('');
                      })
                    }
                  >
                    {t.unlink}
                  </button>
                </div>
              ) : (
                <button
                  className={button}
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void act(async () => {
                      const result = await client.familyRequest<{ url: string }>(
                        '/telegram/link',
                        {},
                      );
                      const url = new URL(result.url);
                      if (url.origin === 'https://t.me') setLinkUrl(url.href);
                    })
                  }
                >
                  {t.telegram}
                </button>
              )}

              {linkUrl && !telegram.linked ? (
                <a
                  className="block min-h-12 text-base font-semibold text-brand underline"
                  href={linkUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  {t.contact}
                </a>
              ) : null}

              {sessions.length === 0 ? <p className="text-base text-ink-muted">{t.empty}</p> : null}

              {sessions.map(session => (
                <article
                  key={session.id}
                  className="rounded-xl border border-border bg-canvas p-4"
                  aria-label={t[session.phase]}
                >
                  <p className="font-bold text-ink">
                    {t[session.phase]} · {session.linkId.slice(0, 8)}
                  </p>
                  {session.phase === 'active' ? (
                    <p className="text-base font-medium text-ink">
                      {walkCopy[language].status[session.status]}
                    </p>
                  ) : null}
                  <p className="text-sm text-ink-muted">
                    {session.endedAt ? t.ended : t.update}{' '}
                    {new Date(session.endedAt ?? session.lastUpdateAt).toLocaleTimeString(language)}
                  </p>
                  {session.alert ? (
                    <p className="mt-1 text-sm font-medium text-consider-ink">
                      {t.alert} · {new Date(session.alert.at).toLocaleTimeString(language)} ·{' '}
                      {t.delivery[session.alert.delivery]}
                    </p>
                  ) : null}
                </article>
              ))}
            </>
          ) : null}

          {links.map(link => (
            <div key={link.id} className="space-y-2.5 rounded-xl border border-border bg-canvas p-4">
              <p className="font-bold text-ink">
                {link.state === 'active' ? t.paired : t.pending} · {link.id.slice(0, 8)}
              </p>
              {view === 'adult' && link.state === 'pending' ? (
                <>
                  <label
                    htmlFor={`consent-status-${link.id}`}
                    className="flex min-h-12 cursor-pointer items-center gap-2.5 text-base text-ink"
                  >
                    <input
                      id={`consent-status-${link.id}`}
                      name={`consentStatus-${link.id}`}
                      type="checkbox"
                      checked={consent[link.id]?.status ?? false}
                      onChange={event =>
                        setConsent({
                          ...consent,
                          [link.id]: {
                            status: event.target.checked,
                            alerts: consent[link.id]?.alerts ?? false,
                          },
                        })
                      }
                      className="h-5 w-5 shrink-0 accent-brand"
                    />
                    <span>{t.statusConsent}</span>
                  </label>
                  <label
                    htmlFor={`consent-alerts-${link.id}`}
                    className="flex min-h-12 cursor-pointer items-center gap-2.5 text-base text-ink"
                  >
                    <input
                      id={`consent-alerts-${link.id}`}
                      name={`consentAlerts-${link.id}`}
                      type="checkbox"
                      checked={consent[link.id]?.alerts ?? false}
                      onChange={event =>
                        setConsent({
                          ...consent,
                          [link.id]: {
                            status: consent[link.id]?.status ?? false,
                            alerts: event.target.checked,
                          },
                        })
                      }
                      className="h-5 w-5 shrink-0 accent-brand"
                    />
                    <span>{t.alertConsent}</span>
                  </label>
                  <button
                    className={button}
                    type="button"
                    disabled={busy || !consent[link.id]?.status}
                    onClick={() =>
                      void act(() =>
                        adult.familyRequest(`/pairing/${link.id}/approve`, {
                          shareStatus: true,
                          shareAlerts: consent[link.id]?.alerts ?? false,
                        }),
                      )
                    }
                  >
                    {t.approve}
                  </button>
                </>
              ) : null}
              <button
                className={button}
                type="button"
                disabled={busy}
                onClick={() =>
                  void act(() => client.familyRequest(`/pairing/${link.id}/revoke`, {}))
                }
              >
                {t.revoke}
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
