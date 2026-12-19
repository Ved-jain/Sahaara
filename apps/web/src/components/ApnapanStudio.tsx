import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { ChevronDown, ChevronUp, HeartHandshake, Mic, Play, Square, Trash2, Upload } from 'lucide-react';
import type { Language } from '../api/types';
import {
  clearApnapanProfile,
  cloneVoiceWithElevenLabs,
  loadApnapanProfile,
  saveApnapanProfile,
  type ApnapanProfile,
  type RelationKey,
} from '../utils/apnapanVoice';

interface ApnapanStudioProps {
  language: Language;
  onProfileChange?: (profile: ApnapanProfile | null) => void;
}

const RELATION_OPTIONS: Record<RelationKey, { hi: string; en: string }> = {
  grandchild: { hi: 'पोता / पोती', en: 'Grandchild' },
  son: { hi: 'बेटा', en: 'Son' },
  daughter: { hi: 'बेटी', en: 'Daughter' },
  family: { hi: 'परिवार', en: 'Family' },
};

export function ApnapanStudio({ language, onProfileChange }: ApnapanStudioProps) {
  const hi = language === 'hi';
  const [profile, setProfile] = useState<ApnapanProfile | null>(() => loadApnapanProfile());
  const [relationKey, setRelationKey] = useState<RelationKey>(
    () => profile?.relationKey ?? 'grandchild',
  );
  const [speakerName, setSpeakerName] = useState(() => profile?.speakerName ?? '');
  const [greetingDataUrl, setGreetingDataUrl] = useState<string | null>(
    () => profile?.greetingDataUrl ?? null,
  );
  const [apiKeyInput, setApiKeyInput] = useState(() => profile?.elevenLabsApiKey ?? '');
  const [voiceId, setVoiceId] = useState<string | null>(() => profile?.elevenLabsVoiceId ?? null);
  const [aiOpen, setAiOpen] = useState(false);

  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorNote, setErrorNote] = useState<string | null>(null);
  const [cloning, setCloning] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const lastBlobRef = useRef<Blob | null>(null);
  const timerRef = useRef<number | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const copy = hi
    ? {
        title: 'अपनापन — अपनों की आवाज़',
        subtitle:
          'एक बार अपनी आवाज़ रिकॉर्ड करें। दादाजी / दादीजी जब ऐप खोलेंगे, तो जैकेट, मास्क और कोहरे की सलाह आपकी जानी-पहचानी आवाज़ में सुनाई देगी।',
        relationLabel: 'आपका रिश्ता',
        nameLabel: 'आपका नाम (जैसे: वेद)',
        namePlaceholder: 'अपना नाम लिखें',
        recordBtn: 'अपनी आवाज़ रिकॉर्ड करें (90s तक)',
        uploadBtn: 'ऑडियो फ़ाइल अपलोड करें',
        stopBtn: 'रिकॉर्डिंग रोकें',
        playSampleBtn: 'अपना संदेश सुनें',
        saveBtn: 'नाम व आवाज़ सहेजें',
        clearBtn: 'आवाज़ हटाएँ',
        sampleScript:
          'ElevenLabs से हूबहू आवाज़ बनाने के लिए ~1 मिनट बोलें या ऑडियो फ़ाइल अपलोड करें: "नमस्ते दादाजी, मैं बोल रहा हूँ — ठंड या प्रदूषण हो तो कृपया जैकेट और मास्क पहनकर ही टहलें…"',
        savedMsg: 'अपनापन आवाज़ सहेजी गई — अब होम स्क्रीन पर आपका नाम और आवाज़ चलेगी।',
        largeSampleMsg: 'ऑडियो सैंपल तैयार है — AI क्लोनिंग बटन दबाकर इसे अपनी आवाज़ में जोड़ें।',
        clearedMsg: 'अपनापन आवाज़ हटा दी गई।',
        micUnsupported: 'इस ब्राउज़र में माइक्रोफ़ोन रिकॉर्डिंग उपलब्ध नहीं है। आप फ़ाइल अपलोड या नाम सहेज सकते हैं।',
        micDenied: 'माइक्रोफ़ोन की अनुमति नहीं मिली। कृपया ब्राउज़र अनुमति जाँचें।',
        aiToggle: 'ElevenLabs AI Voice Cloning (1–2 मिनट सैंपल)',
        aiExplain:
          'चाहें तो अपनी ElevenLabs API कुंजी डालें — इससे पूरी दैनिक हिंदी सलाह हूबहू आपकी आवाज़ (multilingual_v2) में बनेगी। प्रोडक्शन में यह काम बैकएंड Lambda + S3 से चलता है।',
        apiKeyLabel: 'ElevenLabs API Key',
        cloneBtn: 'मेरी आवाज़ AI से क्लोन करें',
        cloningBtn: 'क्लोन तैयार हो रहा है…',
        clonedMsg: 'आपकी ElevenLabs AI आवाज़ जुड़ गई — अब पूरी सलाह आपकी आवाज़ में बोलेगी।',
        needSampleFirst: 'पहले अपनी आवाज़ रिकॉर्ड/अपलोड करें और API कुंजी डालें।',
        cloneFailed: 'AI आवाज़ क्लोन नहीं हो सकी। API कुंजी और इंटरनेट जाँचें।',
      }
    : {
        title: 'Apnapan — Loved One’s Voice',
        subtitle:
          'Record or upload 1–2 minutes of your voice from another city. Grandparents hear daily jacket, mask, and fog precautions in a voice they trust.',
        relationLabel: 'Your relationship',
        nameLabel: 'Your first name',
        namePlaceholder: 'e.g. Ved',
        recordBtn: 'Record voice (up to 90s)',
        uploadBtn: 'Upload audio clip',
        stopBtn: 'Stop recording',
        playSampleBtn: 'Play sample',
        saveBtn: 'Save Apnapan voice',
        clearBtn: 'Remove voice',
        sampleScript:
          'Speak naturally for ~1 min (or upload an audio file) for ElevenLabs voice cloning: "Namaste Dadaji, please wear your warm jacket and mask before stepping out today…"',
        savedMsg: 'Apnapan voice saved — today’s home screen will speak with your greeting.',
        largeSampleMsg: 'Audio clip loaded in memory — tap Clone below to connect it with ElevenLabs.',
        clearedMsg: 'Apnapan voice cleared.',
        micUnsupported: 'Microphone recording is unavailable in this browser. Upload a file or save your name.',
        micDenied: 'Microphone permission was denied. Allow mic access and try again.',
        aiToggle: 'ElevenLabs AI Voice Cloning (1–2 min audio)',
        aiExplain:
          'Paste your ElevenLabs API key for live multilingual_v2 cloning in the browser demo. In production AWS architecture, your backend Lambda calls ElevenLabs and caches clips in S3.',
        apiKeyLabel: 'ElevenLabs API Key',
        cloneBtn: 'Clone my voice with ElevenLabs',
        cloningBtn: 'Cloning voice…',
        clonedMsg: 'ElevenLabs cloned voice connected — daily precautions will speak in your voice.',
        needSampleFirst: 'Record or upload an audio clip and enter an ElevenLabs API key first.',
        cloneFailed: 'Could not clone voice with ElevenLabs. Check your API key and connection.',
      };

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach(track => track.stop());
      previewAudioRef.current?.pause();
    };
  }, []);

  function commitProfile(next: ApnapanProfile | null) {
    setProfile(next);
    if (next) {
      saveApnapanProfile(next);
    } else {
      clearApnapanProfile();
    }
    onProfileChange?.(next);
  }

  function applyAudioSample(blob: Blob) {
    lastBlobRef.current = blob;
    if (blob.size > 1_200_000) {
      setStatusNote(copy.largeSampleMsg);
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      setGreetingDataUrl(result);
      const updated: ApnapanProfile = {
        relationKey,
        speakerName: speakerName.trim(),
        greetingDataUrl: result,
        elevenLabsVoiceId: voiceId,
        elevenLabsApiKey: apiKeyInput.trim() || null,
        updatedAt: new Date().toISOString(),
      };
      commitProfile(updated);
      setStatusNote(copy.savedMsg);
    };
    reader.readAsDataURL(blob);
  }

  function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setErrorNote(null);
    setStatusNote(null);
    applyAudioSample(file);
    event.target.value = '';
  }

  async function startRecording() {
    setErrorNote(null);
    setStatusNote(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorNote(copy.micUnsupported);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = event => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = () => {
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        stream.getTracks().forEach(track => track.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        applyAudioSample(blob);
      };

      recorder.start();
      setRecording(true);
      setSeconds(0);
      timerRef.current = window.setInterval(() => {
        setSeconds(prev => {
          if (prev >= 90) {
            recorder.stop();
            setRecording(false);
            return prev;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      setErrorNote(copy.micDenied);
    }
  }

  function stopRecording() {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  }

  function handleSaveDetails() {
    setErrorNote(null);
    const next: ApnapanProfile = {
      relationKey,
      speakerName: speakerName.trim(),
      greetingDataUrl,
      elevenLabsVoiceId: voiceId,
      elevenLabsApiKey: apiKeyInput.trim() || null,
      updatedAt: new Date().toISOString(),
    };
    commitProfile(next);
    setStatusNote(copy.savedMsg);
  }

  function handleClear() {
    setSpeakerName('');
    setGreetingDataUrl(null);
    setVoiceId(null);
    setApiKeyInput('');
    lastBlobRef.current = null;
    commitProfile(null);
    setStatusNote(copy.clearedMsg);
    setErrorNote(null);
  }

  function playSample() {
    if (!greetingDataUrl) return;
    previewAudioRef.current?.pause();
    const audio = new Audio(greetingDataUrl);
    previewAudioRef.current = audio;
    void audio.play().catch(() => {
      setErrorNote(copy.micDenied);
    });
  }

  async function handleCloneWithAi() {
    setErrorNote(null);
    setStatusNote(null);
    let sampleBlob = lastBlobRef.current;
    if (!sampleBlob && greetingDataUrl) {
      sampleBlob = await (await fetch(greetingDataUrl)).blob();
    }
    if (!sampleBlob || !apiKeyInput.trim()) {
      setErrorNote(copy.needSampleFirst);
      return;
    }

    setCloning(true);
    try {
      const createdVoiceId = await cloneVoiceWithElevenLabs(
        sampleBlob,
        speakerName.trim() || RELATION_OPTIONS[relationKey].en,
        apiKeyInput.trim(),
      );
      setVoiceId(createdVoiceId);
      const next: ApnapanProfile = {
        relationKey,
        speakerName: speakerName.trim(),
        greetingDataUrl,
        elevenLabsVoiceId: createdVoiceId,
        elevenLabsApiKey: apiKeyInput.trim(),
        updatedAt: new Date().toISOString(),
      };
      commitProfile(next);
      setStatusNote(copy.clonedMsg);
    } catch {
      setErrorNote(copy.cloneFailed);
    } finally {
      setCloning(false);
    }
  }

  return (
    <section
      aria-label={copy.title}
      className="space-y-4 rounded-2xl border border-border bg-surface p-5"
    >
      <div className="flex items-start gap-3">
        <div
          aria-hidden="true"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-black text-white"
        >
          <HeartHandshake className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-ink">{copy.title}</h2>
          <p className="mt-1 text-base leading-relaxed text-ink-muted">{copy.subtitle}</p>
        </div>
      </div>

      <div>
        <p className="mb-2 text-sm font-bold text-ink">{copy.relationLabel}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(Object.keys(RELATION_OPTIONS) as RelationKey[]).map(key => {
            const active = relationKey === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => setRelationKey(key)}
                className={`min-h-12 rounded-xl border px-3 py-2 text-sm font-bold transition-colors ${
                  active
                    ? 'border-black bg-black text-white'
                    : 'border-border bg-surface-subtle text-ink hover:bg-[#E5E5E5]'
                }`}
              >
                {RELATION_OPTIONS[key][language]}
              </button>
            );
          })}
        </div>
      </div>

      <label htmlFor="apnapan-speaker-name" className="block text-base font-bold text-ink">
        {copy.nameLabel}
        <input
          id="apnapan-speaker-name"
          name="apnapanSpeakerName"
          type="text"
          value={speakerName}
          onChange={e => setSpeakerName(e.target.value)}
          placeholder={copy.namePlaceholder}
          className="mt-1.5 min-h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-base text-ink"
        />
      </label>

      <p className="rounded-xl bg-surface-subtle px-4 py-3 text-sm leading-relaxed text-ink-muted">
        {copy.sampleScript}
      </p>

      <div className="flex flex-wrap gap-2.5">
        {!recording ? (
          <button
            type="button"
            onClick={() => void startRecording()}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-black px-4 py-2.5 text-base font-bold text-white hover:bg-brand-hover"
          >
            <Mic className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{copy.recordBtn}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-consider-badge px-4 py-2.5 text-base font-bold text-white"
          >
            <Square className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>
              {copy.stopBtn} ({seconds}s)
            </span>
          </button>
        )}

        {greetingDataUrl ? (
          <button
            type="button"
            onClick={playSample}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-black bg-surface px-4 py-2.5 text-base font-bold text-ink hover:bg-surface-subtle"
          >
            <Play className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{copy.playSampleBtn}</span>
          </button>
        ) : null}

        <label
          htmlFor="apnapan-audio-upload"
          className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-base font-bold text-ink hover:bg-surface-subtle"
        >
          <Upload className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{copy.uploadBtn}</span>
          <input
            id="apnapan-audio-upload"
            name="apnapanAudioUpload"
            type="file"
            accept="audio/*"
            onChange={handleFileUpload}
            className="sr-only"
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={handleSaveDetails}
          className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl border border-border bg-surface-subtle px-4 text-base font-bold text-ink hover:bg-[#E5E5E5]"
        >
          {copy.saveBtn}
        </button>

        {profile ? (
          <button
            type="button"
            onClick={handleClear}
            aria-label={copy.clearBtn}
            className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-4 text-base font-semibold text-ink-muted hover:bg-surface-subtle hover:text-ink"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>{copy.clearBtn}</span>
          </button>
        ) : null}
      </div>

      {statusNote ? (
        <p
          role="status"
          className="rounded-xl border border-favourable-border bg-favourable-bg px-3.5 py-2.5 text-base font-medium text-favourable-ink"
        >
          {statusNote}
        </p>
      ) : null}

      {errorNote ? (
        <p
          role="alert"
          className="rounded-xl border border-consider-border bg-consider-bg px-3.5 py-2.5 text-base font-medium text-consider-ink"
        >
          {errorNote}
        </p>
      ) : null}

      <div className="border-t border-border pt-3">
        <button
          type="button"
          aria-expanded={aiOpen}
          onClick={() => setAiOpen(v => !v)}
          className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl px-2 text-left text-base font-bold text-ink hover:bg-surface-subtle"
        >
          <span>{copy.aiToggle}</span>
          {aiOpen ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
        </button>

        {aiOpen ? (
          <form
            className="mt-3 space-y-3 rounded-xl bg-surface-subtle p-4"
            onSubmit={e => {
              e.preventDefault();
              void handleCloneWithAi();
            }}
          >
            <p className="text-sm leading-relaxed text-ink-muted">{copy.aiExplain}</p>
            <label htmlFor="apnapan-elevenlabs-key" className="block text-sm font-bold text-ink">
              {copy.apiKeyLabel}
              <input
                id="apnapan-elevenlabs-key"
                name="apnapanElevenLabsKey"
                type="password"
                autoComplete="off"
                value={apiKeyInput}
                onChange={e => setApiKeyInput(e.target.value)}
                placeholder="sk_..."
                className="mt-1 min-h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-base text-ink"
              />
            </label>
            <button
              type="submit"
              disabled={cloning}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-black px-4 text-base font-bold text-white hover:bg-brand-hover disabled:opacity-60"
            >
              {cloning ? copy.cloningBtn : copy.cloneBtn}
            </button>
          </form>
        ) : null}
      </div>
    </section>
  );
}
