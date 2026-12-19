import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Droplets,
  HelpCircle,
  Pause,
  Play,
  RotateCcw,
  Shirt,
  ShieldCheck,
  Volume2,
  Wind,
} from 'lucide-react';
import type {
  AdvisoryResult,
  AdvisoryStatus,
  HourlyReading,
  Language,
  VoiceResponse,
} from '../api/types';
import { describeReason, type Translations } from '../i18n/translations';
import { deriveClothingCues, type ClothingCue } from '../utils/weatherInsights';
import { MorningParkScene } from './MorningSceneIllustration';

interface AdvisoryCardProps {
  advisory: AdvisoryResult;
  current?: HourlyReading | null;
  airFresh?: boolean;
  language: Language;
  t: Translations;
  voice: VoiceResponse | null;
  voiceLoading: boolean;
  voiceFetchError: string | null;
  onRefreshVoice: () => Promise<VoiceResponse | null>;
}

const STATUS_STYLE: Record<
  AdvisoryStatus,
  {
    container: string;
    badge: string;
    iconBg: string;
    Icon: typeof CheckCircle2;
  }
> = {
  favourable: {
    container: 'border-favourable-border bg-favourable-bg text-favourable-ink',
    badge: 'bg-favourable-badge text-white',
    iconBg: 'bg-white/90 text-favourable-badge',
    Icon: CheckCircle2,
  },
  caution: {
    container: 'border-caution-border bg-caution-bg text-caution-ink',
    badge: 'bg-caution-badge text-white',
    iconBg: 'bg-white/90 text-caution-badge',
    Icon: AlertTriangle,
  },
  consider_later: {
    container: 'border-consider-border bg-consider-bg text-consider-ink',
    badge: 'bg-consider-badge text-white',
    iconBg: 'bg-white/90 text-consider-badge',
    Icon: Clock,
  },
  uncertain: {
    container: 'border-uncertain-border bg-uncertain-bg text-uncertain-ink',
    badge: 'bg-uncertain-badge text-white',
    iconBg: 'bg-white/90 text-uncertain-badge',
    Icon: HelpCircle,
  },
};

function formatClockSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function getCueMeta(
  cue: ClothingCue,
  t: Translations,
): { label: string; Icon: typeof Shirt } {
  switch (cue) {
    case 'cap_scarf':
      return { label: t.wearCapScarf, Icon: Wind };
    case 'sweater':
      return { label: t.wearSweater, Icon: Shirt };
    case 'comfortable':
      return { label: t.wearComfortable, Icon: Shirt };
    case 'hydrate':
      return { label: t.wearWarmHydrate, Icon: Droplets };
    case 'mask':
      return { label: t.wearMaskNote, Icon: ShieldCheck };
  }
}

export function AdvisoryCard({
  advisory,
  current = null,
  airFresh = true,
  language,
  t,
  voice,
  voiceLoading,
  voiceFetchError,
  onRefreshVoice,
}: AdvisoryCardProps) {
  const style = STATUS_STYLE[advisory.status];
  const copy = t.advisories[advisory.status];
  const StatusIcon = style.Icon;

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speechRef = useRef<SpeechSynthesisUtterance | null>(null);
  const [playbackState, setPlaybackState] = useState<'idle' | 'playing' | 'paused' | 'ended'>('idle');
  const [usingDeviceSpeech, setUsingDeviceSpeech] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [refreshingExpiredAudio, setRefreshingExpiredAudio] = useState(false);
  const [progress, setProgress] = useState<{ current: number; duration: number }>({
    current: 0,
    duration: 0,
  });

  const audioUrl = voice?.status === 'available' ? voice.audioUrl : null;
  const canUseDeviceSpeech =
    !audioUrl &&
    Boolean(voice?.text) &&
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  const heroReasons = advisory.reasons.filter(r => r.code !== 'FORECAST_WEATHER_CODE').slice(0, 3);
  const cues = deriveClothingCues(current, airFresh);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      if (audio.hasAttribute('src')) {
        audio.removeAttribute('src');
      }
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    speechRef.current = null;
    setUsingDeviceSpeech(false);
    setPlaybackState('idle');
    setPlaybackError(null);
    setProgress({ current: 0, duration: 0 });
  }, [audioUrl, voice?.text, language, advisory.status]);

  function isAudioUrlExpired(currentVoice: VoiceResponse | null): boolean {
    if (!currentVoice?.expiresAt) return false;
    const expiry = Date.parse(currentVoice.expiresAt);
    return Number.isFinite(expiry) && Date.now() >= expiry - 5_000;
  }

  async function startPlayback(urlToPlay: string) {
    const audio = audioRef.current;
    if (!audio) {
      setPlaybackError(t.voicePlaybackFailed);
      return;
    }
    setUsingDeviceSpeech(false);
    setPlaybackError(null);
    if (audio.src !== urlToPlay) {
      audio.src = urlToPlay;
    }
    try {
      await audio.play();
      setPlaybackState('playing');
    } catch {
      setPlaybackState('idle');
      setPlaybackError(t.voicePlaybackFailed);
    }
  }

  function startDeviceSpeech(textToSpeak: string) {
    const speech = window.speechSynthesis;
    try {
      speech.cancel();
      const targetPrefix = language === 'hi' ? 'hi' : 'en';
      const preferredVoice = speech
        .getVoices()
        .find(v => v.lang.toLowerCase().startsWith(targetPrefix));
      const line = new SpeechSynthesisUtterance(textToSpeak);
      speechRef.current = line;
      if (preferredVoice) {
        line.voice = preferredVoice;
        line.lang = preferredVoice.lang;
      } else {
        line.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
      }
      line.rate = 0.92;
      line.onend = () => {
        if (speechRef.current === line) {
          speechRef.current = null;
          setPlaybackState('ended');
        }
      };
      line.onerror = () => {
        if (speechRef.current === line) {
          speechRef.current = null;
          setPlaybackState('idle');
          setPlaybackError(t.voicePlaybackFailed);
        }
      };
      setPlaybackError(null);
      setUsingDeviceSpeech(true);
      setPlaybackState('playing');
      speech.speak(line);
    } catch {
      setPlaybackState('idle');
      setPlaybackError(t.voicePlaybackFailed);
    }
  }

  async function handlePlayToggle() {
    if (!audioUrl && canUseDeviceSpeech && voice?.text) {
      if (playbackState === 'playing') {
        window.speechSynthesis.cancel();
        speechRef.current = null;
        setPlaybackState('idle');
        return;
      }
      startDeviceSpeech(voice.text);
      return;
    }

    const audio = audioRef.current;
    if (playbackState === 'playing' && audio) {
      audio.pause();
      setPlaybackState('paused');
      return;
    }

    if (playbackState === 'paused' && audio && audioUrl && !isAudioUrlExpired(voice)) {
      try {
        await audio.play();
        setPlaybackState('playing');
        return;
      } catch {
        setPlaybackError(t.voicePlaybackFailed);
      }
    }

    let nextUrl = audioUrl;
    if (!nextUrl || isAudioUrlExpired(voice)) {
      setRefreshingExpiredAudio(true);
      const refreshed = await onRefreshVoice();
      setRefreshingExpiredAudio(false);
      nextUrl = refreshed?.status === 'available' ? refreshed.audioUrl : null;
    }

    if (!nextUrl) {
      setPlaybackError(t.voiceUnavailableNote);
      return;
    }

    if (audio) {
      audio.currentTime = 0;
    }
    await startPlayback(nextUrl);
  }

  async function handleRetryAudio() {
    setPlaybackError(null);
    setRefreshingExpiredAudio(true);
    const refreshed = await onRefreshVoice();
    setRefreshingExpiredAudio(false);
    if (refreshed?.status === 'available' && refreshed.audioUrl) {
      await startPlayback(refreshed.audioUrl);
    } else if (refreshed?.text && canUseDeviceSpeech) {
      startDeviceSpeech(refreshed.text);
    } else {
      setPlaybackError(t.voiceUnavailableNote);
    }
  }

  const buttonLabel =
    refreshingExpiredAudio || voiceLoading
      ? t.loadingVoice
      : playbackState === 'playing'
        ? t.pauseButton
        : playbackState === 'paused'
          ? t.resumeButton
          : playbackState === 'ended'
            ? t.replayButton
            : t.listenButton;

  const progressPct =
    progress.duration > 0 ? Math.min(100, Math.round((progress.current / progress.duration) * 100)) : 0;

  return (
    <section
      aria-label={t.advisorySectionLabel}
      aria-live="polite"
      className={`rounded-2xl border-2 p-5 ${style.container}`}
    >
      {/* Dynamic morning park art translating visibility, haze, and time of day visually */}
      <MorningParkScene
        status={advisory.status}
        visibilityM={current?.visibilityM}
        usAqi={current?.usAqi}
        daylight={current?.daylight}
      />

      <div className="mt-4 flex items-start gap-3.5">
        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-current/15 ${style.iconBg}`}
          aria-hidden="true"
        >
          <StatusIcon className="h-7 w-7" strokeWidth={2.3} />
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <span
            className={`inline-block rounded-full px-3.5 py-1 text-sm font-bold ${style.badge}`}
          >
            {copy.badge}
          </span>
          <h2 className="text-balance text-[28px] font-bold leading-snug text-current sm:text-[30px]">
            {copy.headline}
          </h2>
          <p className="text-lg leading-relaxed text-current/95">{copy.summary}</p>
        </div>
      </div>

      {/* Spoken guidance card sits right under headline so Listen CTA is visible immediately on mobile */}
      <div className="mt-4 rounded-xl border border-current/15 bg-surface p-4 text-ink">
        <div className="flex items-center gap-2 text-base font-bold text-ink">
          <Volume2 className="h-5 w-5 text-brand" aria-hidden="true" />
          <h3>{t.voiceHeading}</h3>
        </div>

        {voiceLoading && !voice ? (
          <p className="mt-2 text-base text-ink-muted">{t.loadingVoice}</p>
        ) : voice?.text ? (
          <p className="mt-2 text-xl font-medium leading-relaxed text-ink" lang={language}>
            {voice.text}
          </p>
        ) : voiceFetchError ? (
          <div role="alert" className="mt-2 space-y-2">
            <p className="text-base text-consider-ink">{voiceFetchError}</p>
            <button
              type="button"
              onClick={() => void onRefreshVoice()}
              className="inline-flex min-h-12 items-center rounded-xl border border-consider-border bg-consider-bg px-4 text-base font-semibold text-consider-ink hover:bg-[#FEE2E2]"
            >
              {t.retryAudioButton}
            </button>
          </div>
        ) : null}

        <audio
          ref={audioRef}
          preload="none"
          onLoadedMetadata={event => {
            const el = event.currentTarget;
            if (Number.isFinite(el.duration)) {
              setProgress(prev => ({ ...prev, duration: el.duration }));
            }
          }}
          onTimeUpdate={event => {
            const el = event.currentTarget;
            setProgress({
              current: el.currentTime,
              duration: Number.isFinite(el.duration) ? el.duration : 0,
            });
          }}
          onEnded={() => setPlaybackState('ended')}
          onPause={() => {
            setPlaybackState(prev => (prev === 'playing' ? 'paused' : prev));
          }}
          onError={() => {
            setPlaybackState('idle');
            setPlaybackError(t.voicePlaybackFailed);
          }}
        />

        {audioUrl || canUseDeviceSpeech ? (
          <div className="mt-3.5 space-y-2.5">
            <button
              type="button"
              onClick={handlePlayToggle}
              disabled={refreshingExpiredAudio || voiceLoading}
              aria-pressed={playbackState === 'playing'}
              className="inline-flex min-h-[58px] w-full items-center justify-center gap-3 rounded-xl bg-brand px-5 py-3 text-xl font-bold text-white transition-colors hover:bg-brand-hover disabled:opacity-70"
            >
              {playbackState === 'playing' ? (
                <Pause className="h-6 w-6 shrink-0" aria-hidden="true" />
              ) : playbackState === 'ended' ? (
                <RotateCcw className="h-6 w-6 shrink-0" aria-hidden="true" />
              ) : (
                <Play className="h-6 w-6 shrink-0" aria-hidden="true" />
              )}
              <span>{buttonLabel}</span>
            </button>

            {usingDeviceSpeech && playbackState === 'playing' ? (
              <p className="text-sm font-medium text-ink-muted">{t.voiceDeviceNote}</p>
            ) : null}

            {progress.duration > 0 && (playbackState === 'playing' || playbackState === 'paused') ? (
              <div className="space-y-1">
                <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
                  <div
                    className="h-full bg-brand transition-[width] duration-150"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <p className="tabular-nums text-right text-sm font-semibold text-ink-muted">
                  {formatClockSeconds(progress.current)} / {formatClockSeconds(progress.duration)}
                </p>
              </div>
            ) : null}

            {playbackError ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-consider-border bg-consider-bg px-3.5 py-2.5 text-base text-consider-ink"
              >
                <span>{playbackError}</span>
                <button
                  type="button"
                  onClick={handleRetryAudio}
                  className="inline-flex min-h-12 items-center rounded-lg bg-surface px-3.5 font-semibold text-consider-ink underline underline-offset-4"
                >
                  {t.retryAudioButton}
                </button>
              </div>
            ) : null}
          </div>
        ) : !voiceLoading ? (
          <p className="mt-3 rounded-xl bg-surface-subtle px-3.5 py-2.5 text-base text-ink-muted">
            {voice?.status === 'unavailable' ? t.voiceTextFallbackNote : t.voiceUnavailableNote}
          </p>
        ) : null}
      </div>

      {cues.length > 0 ? (
        <div className="mt-3.5 flex flex-wrap gap-2">
          {cues.map(cue => {
            const { label, Icon } = getCueMeta(cue, t);
            return (
              <span
                key={cue}
                className="inline-flex items-center gap-1.5 rounded-full border border-current/15 bg-white/85 px-3 py-1.5 text-sm font-semibold text-ink"
              >
                <Icon className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                <span>{label}</span>
              </span>
            );
          })}
        </div>
      ) : null}

      {heroReasons.length > 0 ? (
        <ul className="mt-3.5 space-y-1.5 rounded-xl border border-current/15 bg-white/80 px-4 py-3 text-base font-medium text-ink">
          {heroReasons.map((reason, idx) => (
            <li key={`${reason.code}-${idx}`} className="flex items-start gap-2.5">
              <span aria-hidden="true" className="mt-2.5 h-2 w-2 shrink-0 rounded-full bg-current" />
              <span>{describeReason(reason, language)}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <p className="mt-3.5 text-sm font-medium leading-relaxed text-current/85">
        {t.advisoryDisclaimer}
      </p>
    </section>
  );
}
