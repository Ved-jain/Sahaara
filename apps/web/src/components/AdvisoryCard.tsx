import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  HeartHandshake,
  HelpCircle,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Shirt,
  Volume2,
} from 'lucide-react';
import type { SahaaraApiClient } from '../api/client';
import type {
  AdvisoryResult,
  AdvisoryStatus,
  HourlyReading,
  Language,
  VoiceResponse,
} from '../api/types';
import type { Translations } from '../i18n/translations';
import {
  base64AudioToObjectUrl,
  type ApnapanProfile,
  type ElderPrecaution,
  type VoicePackClipKey,
} from '../utils/apnapanVoice';
import { formatNumber, formatTimeInZone, formatVisibility, hasNumericValue } from '../utils/format';
import { loadPackClip } from '../utils/voicePackStore';
import { WeatherPhotoHero } from './WeatherPhotoHero';

interface AdvisoryCardProps {
  advisory: AdvisoryResult;
  current?: HourlyReading | null;
  weatherFresh?: boolean;
  airFresh?: boolean;
  timeZone?: string;
  precautions?: ElderPrecaution[];
  spokenCommandText?: string | null;
  apnapan?: ApnapanProfile | null;
  onOpenApnapan?: () => void;
  client?: SahaaraApiClient;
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
    badge: string;
    iconTone: string;
    Icon: typeof CheckCircle2;
  }
> = {
  favourable: {
    badge: 'bg-favourable-badge text-white',
    iconTone: 'bg-favourable-bg text-favourable-badge border-favourable-border',
    Icon: CheckCircle2,
  },
  caution: {
    badge: 'bg-caution-badge text-white',
    iconTone: 'bg-caution-bg text-caution-badge border-caution-border',
    Icon: AlertTriangle,
  },
  consider_later: {
    badge: 'bg-consider-badge text-white',
    iconTone: 'bg-consider-bg text-consider-badge border-consider-border',
    Icon: Clock,
  },
  uncertain: {
    badge: 'bg-uncertain-badge text-white',
    iconTone: 'bg-uncertain-bg text-uncertain-badge border-uncertain-border',
    Icon: HelpCircle,
  },
};

function formatClockSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function getPrecautionIcon(kind: ElderPrecaution['kind']) {
  if (kind === 'jacket') return Shirt;
  if (kind === 'mask') return ShieldCheck;
  return MapPin;
}

export function AdvisoryCard({
  advisory,
  current = null,
  weatherFresh = true,
  airFresh = true,
  timeZone = 'Asia/Kolkata',
  precautions = [],
  spokenCommandText = null,
  apnapan = null,
  onOpenApnapan,
  client,
  language,
  t,
  voice,
  voiceLoading,
  voiceFetchError,
  onRefreshVoice,
}: AdvisoryCardProps) {
  const hi = language === 'hi';
  const style = STATUS_STYLE[advisory.status];
  const copy = t.advisories[advisory.status];
  const StatusIcon = style.Icon;

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const greetingAudioRef = useRef<HTMLAudioElement | null>(null);
  const speechRef = useRef<SpeechSynthesisUtterance | null>(null);
  const clonedUrlRef = useRef<string | null>(null);
  const clonedUrlExpiresAtRef = useRef(0);
  const playbackSessionRef = useRef(0);

  const [playbackState, setPlaybackState] = useState<'idle' | 'playing' | 'paused' | 'ended'>('idle');
  const [speechNotice, setSpeechNotice] = useState<'apnapan' | 'device' | 'fallback' | null>(null);
  const [synthesizingAi, setSynthesizingAi] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [refreshingExpiredAudio, setRefreshingExpiredAudio] = useState(false);
  const [progress, setProgress] = useState<{ current: number; duration: number }>({
    current: 0,
    duration: 0,
  });

  const audioUrl = voice?.status === 'available' ? voice.audioUrl : null;
  const visibleVoiceText = voice?.text ?? null;
  const speechTextToSpeak = spokenCommandText || visibleVoiceText || '';
  const hasElevenLabs = Boolean(apnapan?.elevenLabsVoiceId && client);
  const hasGreetingAudio = Boolean(apnapan?.greetingDataUrl);

  const hasBrowserSpeech =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  const canPlayAnything = Boolean(
    audioUrl || (speechTextToSpeak && (hasBrowserSpeech || hasElevenLabs || hasGreetingAudio)),
  );

  function stopAllAudio() {
    playbackSessionRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (greetingAudioRef.current) {
      greetingAudioRef.current.pause();
      greetingAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    speechRef.current = null;
    if (clonedUrlRef.current) {
      if (clonedUrlRef.current.startsWith('blob:') && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(clonedUrlRef.current);
      }
      clonedUrlRef.current = null;
    }
    clonedUrlExpiresAtRef.current = 0;
  }

  useEffect(() => {
    stopAllAudio();
    if (audioRef.current?.hasAttribute('src')) {
      audioRef.current.removeAttribute('src');
    }
    setSpeechNotice(null);
    setPlaybackState('idle');
    setPlaybackError(null);
    setProgress({ current: 0, duration: 0 });
    return () => {
      stopAllAudio();
    };
  }, [audioUrl, visibleVoiceText, spokenCommandText, language, advisory.status, apnapan?.updatedAt]);

  function isAudioUrlExpired(currentVoice: VoiceResponse | null): boolean {
    if (!currentVoice?.expiresAt) return false;
    const expiry = Date.parse(currentVoice.expiresAt);
    return Number.isFinite(expiry) && Date.now() >= expiry - 5_000;
  }

  async function startAudioElement(
    urlToPlay: string,
    notice: 'apnapan' | 'device' | 'fallback' | null = null,
  ) {
    const audio = audioRef.current;
    if (!audio) {
      setPlaybackError(t.voicePlaybackFailed);
      return;
    }
    setPlaybackError(null);
    setSpeechNotice(notice);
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

  function speakViaBrowser(textToSpeak: string, notice: 'apnapan' | 'device' | 'fallback' = 'device') {
    if (!hasBrowserSpeech) {
      setPlaybackState('ended');
      return;
    }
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
      setSpeechNotice(notice);
      setPlaybackState('playing');
      speech.speak(line);
    } catch {
      setPlaybackState('idle');
      setPlaybackError(t.voicePlaybackFailed);
    }
  }

  async function playGreetingClip(): Promise<boolean> {
    if (!apnapan?.greetingDataUrl) return false;
    try {
      const greeting = new Audio(apnapan.greetingDataUrl);
      greetingAudioRef.current = greeting;
      setSpeechNotice('apnapan');
      setPlaybackState('playing');
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          if (greetingAudioRef.current === greeting) greetingAudioRef.current = null;
          resolve();
        };
        greeting.onended = finish;
        greeting.onerror = finish;
        greeting.onpause = finish;
        greeting.play().catch(err => {
          if (settled) return;
          settled = true;
          if (greetingAudioRef.current === greeting) greetingAudioRef.current = null;
          reject(err);
        });
      });
      return true;
    } catch {
      greetingAudioRef.current = null;
      return false;
    }
  }

  async function playStandardFallback(fallbackNotice = false): Promise<boolean> {
    if (audioUrl) {
      let nextUrl: string | null = audioUrl;
      if (isAudioUrlExpired(voice)) {
        setRefreshingExpiredAudio(true);
        const refreshed = await onRefreshVoice();
        setRefreshingExpiredAudio(false);
        nextUrl = refreshed?.status === 'available' ? refreshed.audioUrl : null;
      }
      if (nextUrl) {
        if (audioRef.current) audioRef.current.currentTime = 0;
        await startAudioElement(nextUrl, fallbackNotice ? 'fallback' : null);
        return true;
      }
    }
    if (hasBrowserSpeech && speechTextToSpeak) {
      speakViaBrowser(speechTextToSpeak, fallbackNotice ? 'fallback' : apnapan?.speakerName ? 'apnapan' : 'device');
      return true;
    }
    return false;
  }

  async function trySavedVoicePackSequence(): Promise<boolean> {
    if (!apnapan?.elevenLabsVoiceId) return false;
    const keys: VoicePackClipKey[] = [`advisory_${advisory.status}`];
    for (const p of precautions) {
      if (p.kind === 'jacket') keys.push('cue_jacket');
      else if (p.kind === 'mask') keys.push('cue_mask');
      else if (p.kind === 'locality') keys.push('cue_fog_park');
    }
    const blobs: Blob[] = [];
    for (const key of keys) {
      const b = await loadPackClip(apnapan.elevenLabsVoiceId, language, key);
      if (b) blobs.push(b);
    }
    if (blobs.length === 0) return false;

    const sessionId = playbackSessionRef.current;
    for (let i = 0; i < blobs.length; i++) {
      if (playbackSessionRef.current !== sessionId) return true;
      const url = URL.createObjectURL(blobs[i]!);
      clonedUrlRef.current = url;
      clonedUrlExpiresAtRef.current = Infinity;
      const audio = audioRef.current;
      if (!audio) return false;
      setPlaybackError(null);
      setSpeechNotice('apnapan');
      audio.src = url;
      try {
        await new Promise<void>((resolve, reject) => {
          const cleanup = () => {
            audio.removeEventListener('ended', onDone);
            audio.removeEventListener('error', onErr);
          };
          const onDone = () => { cleanup(); resolve(); };
          const onErr = () => { cleanup(); reject(new Error('pack playback error')); };
          audio.addEventListener('ended', onDone, { once: true });
          audio.addEventListener('error', onErr, { once: true });
          setPlaybackState('playing');
          audio.play().catch(err => { cleanup(); reject(err); });
        });
      } catch {
        setPlaybackState('idle');
        return false;
      }
    }
    if (playbackSessionRef.current === sessionId) setPlaybackState('ended');
    return true;
  }

  async function handlePlayToggle() {
    const audio = audioRef.current;

    if (playbackState === 'playing') {
      if (hasBrowserSpeech && speechRef.current) {
        stopAllAudio();
        setPlaybackState('idle');
        return;
      }
      if (greetingAudioRef.current) {
        stopAllAudio();
        setPlaybackState('idle');
        return;
      }
      if (audio) {
        audio.pause();
        setPlaybackState('paused');
        return;
      }
    }

    const hasFreshClonedUrl = Boolean(
      clonedUrlRef.current && Date.now() < clonedUrlExpiresAtRef.current,
    );

    if (
      (playbackState === 'paused' || playbackState === 'ended') &&
      audio &&
      (hasFreshClonedUrl || (audioUrl && !isAudioUrlExpired(voice)))
    ) {
      try {
        if (playbackState === 'ended') audio.currentTime = 0;
        await audio.play();
        setPlaybackState('playing');
        return;
      } catch {
        setPlaybackError(t.voicePlaybackFailed);
      }
    }

    // Priority 1: Server-side cloned / narrator voice with clean fallback if custom GPU is offline
    if (hasElevenLabs && apnapan?.elevenLabsVoiceId && client && speechTextToSpeak) {
      const sessionId = ++playbackSessionRef.current;
      setSynthesizingAi(true);
      setPlaybackError(null);
      try {
        const ttsPromise = client.speakApnapan(
          apnapan.elevenLabsVoiceId,
          speechTextToSpeak,
          language,
        );
        if (apnapan.voiceKind === 'narrator' && apnapan.greetingDataUrl) {
          setSynthesizingAi(false);
          await playGreetingClip();
          if (playbackSessionRef.current !== sessionId) return;
        }
        const result = await ttsPromise;
        if (playbackSessionRef.current !== sessionId) return;
        setSynthesizingAi(false);
        const targetUrl =
          result.audioUrl ?? base64AudioToObjectUrl(result.audioBase64 ?? '', result.contentType);
        clonedUrlRef.current = targetUrl;
        clonedUrlExpiresAtRef.current = result.audioUrl ? Date.now() + 270_000 : Infinity;
        await startAudioElement(targetUrl, 'apnapan');
        return;
      } catch (err) {
        if (playbackSessionRef.current !== sessionId) return;
        setSynthesizingAi(false);
        if (await trySavedVoicePackSequence()) return;
        if (await playStandardFallback(true)) return;
        setPlaybackError(err instanceof Error ? err.message : t.voicePlaybackFailed);
        return;
      }
    }

    // Priority 2: Recorded loved-one voice intro + Polly or device voice guidance
    if (hasGreetingAudio) {
      const sessionId = playbackSessionRef.current;
      const played = await playGreetingClip();
      if (playbackSessionRef.current !== sessionId) return;
      if (played) {
        await playStandardFallback(false);
        return;
      }
    }

    // Priority 3: Backend Polly audioUrl or browser speech synthesis
    if (await playStandardFallback(false)) {
      return;
    }

    setPlaybackError(t.voiceUnavailableNote);
  }

  async function handleRetryAudio() {
    setPlaybackError(null);
    setRefreshingExpiredAudio(true);
    const refreshed = await onRefreshVoice();
    setRefreshingExpiredAudio(false);
    if (refreshed?.status === 'available' && refreshed.audioUrl) {
      await startAudioElement(refreshed.audioUrl);
    } else if (hasBrowserSpeech && (refreshed?.text || speechTextToSpeak)) {
      speakViaBrowser(speechTextToSpeak || refreshed?.text || '');
    } else {
      setPlaybackError(t.voiceUnavailableNote);
    }
  }

  const defaultListenLabel =
    apnapan?.speakerName.trim()
      ? hi
        ? `${apnapan.speakerName.trim()} की आवाज़ में सुनें`
        : `Listen in ${apnapan.speakerName.trim()}’s voice`
      : t.listenButton;

  const audioPreparing =
    refreshingExpiredAudio ||
    synthesizingAi ||
    (!hasElevenLabs && !hasGreetingAudio && !hasBrowserSpeech && voiceLoading);

  const buttonLabel = audioPreparing
    ? t.loadingVoice
    : playbackState === 'playing'
      ? t.pauseButton
      : playbackState === 'paused'
        ? t.resumeButton
        : playbackState === 'ended'
          ? t.replayButton
          : defaultListenLabel;

  const progressPct =
    progress.duration > 0 ? Math.min(100, Math.round((progress.current / progress.duration) * 100)) : 0;

  return (
    <section
      aria-label={t.advisorySectionLabel}
      aria-live="polite"
      className="overflow-hidden rounded-2xl border border-border bg-surface"
    >
      {/* Real Apple Weather-style photography matching actual condition */}
      <div className="p-3 pb-0">
        <WeatherPhotoHero
          status={advisory.status}
          current={current}
          weatherFresh={weatherFresh}
          airFresh={airFresh}
          language={language}
        />
      </div>

      <div className="p-5">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${style.iconTone}`}
            aria-hidden="true"
          >
            <StatusIcon className="h-6 w-6" strokeWidth={2.4} />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-block rounded-full px-3 py-0.5 text-sm font-bold ${style.badge}`}>
                {copy.badge}
              </span>
              {apnapan?.speakerName.trim() ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-surface-subtle px-2.5 py-0.5 text-xs font-bold text-ink">
                  <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {hi
                      ? `अपनापन · ${apnapan.speakerName.trim()}`
                      : `Apnapan · ${apnapan.speakerName.trim()}`}
                  </span>
                </span>
              ) : null}
            </div>
            <h2 className="text-balance text-[28px] font-bold leading-snug text-ink sm:text-[30px]">
              {copy.headline}
            </h2>
            <p className="text-lg leading-relaxed text-ink-muted">{copy.summary}</p>
          </div>
        </div>

        {/* Live reading summary strip so real-time updates are visible immediately */}
        {current ? (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm font-bold text-ink">
            {airFresh && hasNumericValue(current.usAqi) ? (
              <span className="rounded-lg border border-border bg-surface-subtle px-2.5 py-1 tabular-nums">
                US AQI {Math.round(current.usAqi)}
              </span>
            ) : null}
            {weatherFresh && hasNumericValue(current.visibilityM) ? (
              <span className="rounded-lg border border-border bg-surface-subtle px-2.5 py-1 tabular-nums">
                {hi ? 'दृश्यता' : 'View'} {formatVisibility(current.visibilityM, language).primary}
              </span>
            ) : null}
            {weatherFresh && hasNumericValue(current.windKmh) ? (
              <span className="rounded-lg border border-border bg-surface-subtle px-2.5 py-1 tabular-nums">
                {hi ? 'हवा' : 'Wind'} {formatNumber(current.windKmh, 0)} km/h
              </span>
            ) : null}
            <span className="ml-auto text-xs font-semibold text-ink-muted">
              {advisory.mode === 'live'
                ? `${hi ? 'ताज़ा' : 'Live'} · ${formatTimeInZone(advisory.validAt, timeZone, language)}`
                : null}
            </span>
          </div>
        ) : null}

        {/* Direct, plain-language elder precautions: wear jacket / wear mask / avoid fog */}
        {precautions.length > 0 ? (
          <ul className="mt-4 space-y-2 rounded-xl bg-surface-subtle p-3.5">
            {precautions.map(item => {
              const Icon = getPrecautionIcon(item.kind);
              return (
                <li key={item.kind} className="flex items-start gap-2.5 text-base font-bold text-ink">
                  <Icon className="mt-1 h-5 w-5 shrink-0 text-ink" aria-hidden="true" />
                  <span>{item.text}</span>
                </li>
              );
            })}
          </ul>
        ) : null}

        {/* Spoken Voice Card */}
        <div className="mt-4 rounded-xl border border-border bg-surface p-4 text-ink">
          <div className="flex items-center gap-2 text-base font-bold text-ink">
            <Volume2 className="h-5 w-5 text-ink" aria-hidden="true" />
            <h3>{t.voiceHeading}</h3>
          </div>

          {voiceLoading && !voice ? (
            <p className="mt-2 text-base text-ink-muted">{t.loadingVoice}</p>
          ) : visibleVoiceText ? (
            <p className="mt-2 text-xl font-medium leading-relaxed text-ink" lang={language}>
              {visibleVoiceText}
            </p>
          ) : voiceFetchError ? (
            <div role="alert" className="mt-2 space-y-2">
              <p className="text-base text-consider-ink">{voiceFetchError}</p>
              <button
                type="button"
                onClick={() => void onRefreshVoice()}
                className="inline-flex min-h-12 items-center rounded-xl border border-consider-border bg-consider-bg px-4 text-base font-semibold text-consider-ink"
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

          {canPlayAnything ? (
            <div className="mt-3.5 space-y-2.5">
              <button
                type="button"
                onClick={handlePlayToggle}
                disabled={audioPreparing}
                aria-pressed={playbackState === 'playing'}
                className="inline-flex min-h-[58px] w-full items-center justify-center gap-3 rounded-xl bg-black px-5 py-3 text-xl font-bold text-white transition-colors hover:bg-brand-hover disabled:opacity-70"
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

              {speechNotice === 'apnapan' && playbackState === 'playing' ? (
                <p className="text-sm font-medium text-ink-muted">
                  {hasElevenLabs
                    ? apnapan?.voiceKind === 'narrator'
                      ? hi
                        ? 'आपकी आवाज़ में अभिवादन और AI आवाज़ में पूरा मौसम सुनाया जा रहा है।'
                        : 'Playing your personal greeting followed by AI speech.'
                      : hi
                        ? 'अपनापन कस्टम क्लोन आवाज़ में पूरा मौसम सुनाया जा रहा है।'
                        : 'Speaking full forecast in your cloned Apnapan voice.'
                    : hi
                      ? 'पहले आपकी रिकॉर्डिंग चली, फिर फ़ोन की आवाज़। पूरे मौसम को अपनी आवाज़ में सुनने के लिए सेटिंग्स → अपनापन में अपनी आवाज़ जोड़ें।'
                      : 'Playing your recorded clip followed by device voice. Clone your voice in Settings → Apnapan to hear the full forecast in your voice.'}
                </p>
              ) : speechNotice === 'fallback' && (playbackState === 'playing' || playbackState === 'ended') ? (
                <p className="text-sm font-medium text-ink-muted">
                  {hi
                    ? 'कस्टम वॉइस सर्वर अभी उपलब्ध नहीं है — सामान्य आवाज़ में सुनाया जा रहा है।'
                    : 'Custom voice server is unavailable right now — playing standard voice.'}
                </p>
              ) : speechNotice === 'device' && playbackState === 'playing' ? (
                <p className="text-sm font-medium text-ink-muted">
                  {apnapan && !hasElevenLabs
                    ? hi
                      ? 'पूरा मौसम आपकी आवाज़ में सुनने के लिए सेटिंग्स → अपनापन में अपनी आवाज़ जोड़ें।'
                      : 'Clone your voice in Settings → Apnapan to hear the full forecast in your voice.'
                    : t.voiceDeviceNote}
                </p>
              ) : null}

              {!apnapan && onOpenApnapan ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-subtle px-3.5 py-2 text-xs font-semibold text-ink-muted">
                  <span>
                    {hi
                      ? 'सामान्य AI आवाज़ सक्रिय — अपनों की आवाज़ सुनने के लिए:'
                      : 'Standard AI voice active · Want a loved one’s cloned voice?'}
                  </span>
                  <button
                    type="button"
                    onClick={onOpenApnapan}
                    className="font-bold text-ink underline underline-offset-4 hover:text-brand-hover"
                  >
                    {hi ? 'अपनापन आवाज़ जोड़ें →' : 'Connect Apnapan voice →'}
                  </button>
                </div>
              ) : null}

              {progress.duration > 0 && (playbackState === 'playing' || playbackState === 'paused') ? (
                <div className="space-y-1">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
                    <div
                      className="h-full bg-black transition-[width] duration-150"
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

        <p className="mt-3.5 text-sm font-medium leading-relaxed text-ink-muted">
          {t.advisoryDisclaimer}
        </p>
      </div>
    </section>
  );
}
