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
} from '../utils/apnapanVoice';
import { WeatherPhotoHero } from './WeatherPhotoHero';

interface AdvisoryCardProps {
  advisory: AdvisoryResult;
  current?: HourlyReading | null;
  weatherFresh?: boolean;
  airFresh?: boolean;
  precautions?: ElderPrecaution[];
  spokenCommandText?: string | null;
  apnapan?: ApnapanProfile | null;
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
  precautions = [],
  spokenCommandText = null,
  apnapan = null,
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
  const playbackSessionRef = useRef(0);

  const [playbackState, setPlaybackState] = useState<'idle' | 'playing' | 'paused' | 'ended'>('idle');
  const [speechNotice, setSpeechNotice] = useState<'apnapan' | 'device' | null>(null);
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
  }, [audioUrl, visibleVoiceText, language, advisory.status, apnapan?.updatedAt]);

  function isAudioUrlExpired(currentVoice: VoiceResponse | null): boolean {
    if (!currentVoice?.expiresAt) return false;
    const expiry = Date.parse(currentVoice.expiresAt);
    return Number.isFinite(expiry) && Date.now() >= expiry - 5_000;
  }

  async function startAudioElement(urlToPlay: string, notice: 'apnapan' | 'device' | null = null) {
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

  function speakViaBrowser(textToSpeak: string, notice: 'apnapan' | 'device' = 'device') {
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

  async function playGreetingThenGuidance() {
    if (!apnapan?.greetingDataUrl) return false;
    try {
      const greeting = new Audio(apnapan.greetingDataUrl);
      greetingAudioRef.current = greeting;
      setSpeechNotice('apnapan');
      setPlaybackState('playing');
      greeting.onended = () => {
        if (greetingAudioRef.current !== greeting) return;
        greetingAudioRef.current = null;
        if (audioUrl) {
          void startAudioElement(audioUrl, 'apnapan');
        } else {
          speakViaBrowser(speechTextToSpeak, 'apnapan');
        }
      };
      greeting.onerror = () => {
        if (greetingAudioRef.current !== greeting) return;
        greetingAudioRef.current = null;
        if (audioUrl) void startAudioElement(audioUrl);
        else speakViaBrowser(speechTextToSpeak, 'device');
      };
      await greeting.play();
      return true;
    } catch {
      greetingAudioRef.current = null;
      return false;
    }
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

    if (
      (playbackState === 'paused' || playbackState === 'ended') &&
      audio &&
      (clonedUrlRef.current || (audioUrl && !isAudioUrlExpired(voice)))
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

    // Priority 1: Server-side ElevenLabs voice (cloned or Free-tier narrator + personal recorded intro)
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
          try {
            const greeting = new Audio(apnapan.greetingDataUrl);
            greetingAudioRef.current = greeting;
            setSpeechNotice('apnapan');
            setPlaybackState('playing');
            const greetingDone = new Promise<void>(resolve => {
              greeting.onended = () => {
                if (greetingAudioRef.current === greeting) greetingAudioRef.current = null;
                resolve();
              };
              greeting.onerror = () => {
                if (greetingAudioRef.current === greeting) greetingAudioRef.current = null;
                resolve();
              };
            });
            await greeting.play();
            if (playbackSessionRef.current !== sessionId) return;
            setSynthesizingAi(false);
            await greetingDone;
          } catch {
            greetingAudioRef.current = null;
          }
          if (playbackSessionRef.current !== sessionId) return;
          const result = await ttsPromise;
          if (playbackSessionRef.current !== sessionId) return;
          setSynthesizingAi(false);
          const objectUrl = base64AudioToObjectUrl(result.audioBase64, result.contentType);
          clonedUrlRef.current = objectUrl;
          await startAudioElement(objectUrl, 'apnapan');
          return;
        }
        const result = await ttsPromise;
        if (playbackSessionRef.current !== sessionId) return;
        const objectUrl = base64AudioToObjectUrl(result.audioBase64, result.contentType);
        clonedUrlRef.current = objectUrl;
        setSynthesizingAi(false);
        await startAudioElement(objectUrl, 'apnapan');
        return;
      } catch (err) {
        if (playbackSessionRef.current !== sessionId) return;
        setSynthesizingAi(false);
        setPlaybackError(err instanceof Error ? err.message : t.voicePlaybackFailed);
        return;
      }
    }

    // Priority 2: Recorded loved-one voice intro + guidance
    if (hasGreetingAudio && (await playGreetingThenGuidance())) {
      return;
    }

    // Priority 3: Backend Polly audioUrl or browser speech synthesis
    if (audioUrl) {
      let nextUrl: string | null = audioUrl;
      if (isAudioUrlExpired(voice)) {
        setRefreshingExpiredAudio(true);
        const refreshed = await onRefreshVoice();
        setRefreshingExpiredAudio(false);
        nextUrl = refreshed?.status === 'available' ? refreshed.audioUrl : null;
      }
      if (nextUrl) {
        if (audio) audio.currentTime = 0;
        await startAudioElement(nextUrl);
        return;
      }
    }

    if (hasBrowserSpeech && speechTextToSpeak) {
      speakViaBrowser(speechTextToSpeak, apnapan?.speakerName ? 'apnapan' : 'device');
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

  const buttonLabel =
    refreshingExpiredAudio || voiceLoading || synthesizingAi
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
                disabled={refreshingExpiredAudio || voiceLoading || synthesizingAi}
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
                        ? 'आपकी आवाज़ में अभिवादन और ElevenLabs AI आवाज़ में पूरा मौसम सुनाया जा रहा है।'
                        : 'Playing your personal greeting followed by ElevenLabs AI speech.'
                      : hi
                        ? 'अपनापन कस्टम क्लोन आवाज़ में पूरा मौसम सुनाया जा रहा है।'
                        : 'Speaking full forecast in your cloned Apnapan voice.'
                    : hi
                      ? 'पहले आपकी रिकॉर्डिंग चली, फिर फ़ोन की आवाज़। पूरे मौसम को अपनी आवाज़ में सुनने के लिए सेटिंग्स → अपनापन में अपनी आवाज़ जोड़ें।'
                      : 'Playing your recorded clip followed by device voice. Clone your voice in Settings → Apnapan to hear the full forecast in your voice.'}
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
