import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  CheckCircle2,
  HeartHandshake,
  Mic,
  Play,
  Settings,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import type { SahaaraApiClient } from '../api/client';
import type { ApnapanStatusResponse, ApnapanVoiceOption, Language } from '../api/types';
import {
  clearApnapanProfile,
  loadApnapanProfile,
  saveApnapanProfile,
  type ApnapanProfile,
  type RelationKey,
} from '../utils/apnapanVoice';

interface ApnapanStudioProps {
  language: Language;
  client?: SahaaraApiClient;
  mode?: 'onboarding' | 'settings';
  onOpenSettings?: () => void;
  onProfileChange?: (profile: ApnapanProfile | null) => void;
}

const RELATION_OPTIONS: Record<RelationKey, { hi: string; en: string }> = {
  grandchild: { hi: 'पोता / पोती', en: 'Grandchild' },
  son: { hi: 'बेटा', en: 'Son' },
  daughter: { hi: 'बेटी', en: 'Daughter' },
  family: { hi: 'परिवार', en: 'Family' },
};

export function ApnapanStudio({
  language,
  client,
  mode = 'onboarding',
  onOpenSettings,
  onProfileChange,
}: ApnapanStudioProps) {
  const hi = language === 'hi';
  const [profile, setProfile] = useState<ApnapanProfile | null>(() => loadApnapanProfile());
  const [relationKey, setRelationKey] = useState<RelationKey>(
    () => profile?.relationKey ?? 'grandchild',
  );
  const [speakerName, setSpeakerName] = useState(() => profile?.speakerName ?? '');
  const [greetingDataUrl, setGreetingDataUrl] = useState<string | null>(
    () => profile?.greetingDataUrl ?? null,
  );
  const [voiceId, setVoiceId] = useState<string | null>(() => profile?.elevenLabsVoiceId ?? null);
  const [voiceKind, setVoiceKind] = useState<'cloned' | 'narrator' | null>(
    () => profile?.voiceKind ?? null,
  );
  const [serverStatus, setServerStatus] = useState<ApnapanStatusResponse | null>(null);
  const [selectedNarratorId, setSelectedNarratorId] = useState<string>(
    () => (profile?.voiceKind === 'narrator' && profile.elevenLabsVoiceId) || '',
  );

  const serverConfigured = serverStatus ? serverStatus.configured : null;
  const canClone = serverStatus ? serverStatus.canClone !== false : true;
  const narratorVoices: ApnapanVoiceOption[] = serverStatus?.voices ?? [];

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
        title: mode === 'settings' ? 'अपनापन आवाज़ और AI क्लोनिंग बदलें' : 'अपनापन — अपनों की आवाज़',
        subtitle:
          mode === 'settings'
            ? 'यहाँ नई आवाज़ रिकॉर्ड करें, फ़ाइल बदलें या ElevenLabs AI क्लोनिंग जोड़ें।'
            : 'एक बार 1–2 मिनट अपनी आवाज़ रिकॉर्ड/अपलोड करें। सहेजते ही यह बॉक्स हट जाएगा और मौसम की पूरी जानकारी आपकी आवाज़ में बोलेगी।',
        relationLabel: 'आपका रिश्ता',
        nameLabel: 'आपका नाम (जैसे: वेद)',
        namePlaceholder: 'अपना नाम लिखें',
        recordBtn: 'अपनी आवाज़ रिकॉर्ड करें (90s तक)',
        uploadBtn: 'ऑडियो फ़ाइल अपलोड करें',
        stopBtn: 'रिकॉर्डिंग रोकें',
        playSampleBtn: 'अपना सैंपल सुनें',
        saveBtn: 'सहेजें और पूरा करें',
        clearBtn: 'आवाज़ हटाएँ',
        sampleScript:
          'उदाहरण: "नमस्ते दादाजी, मैं बोल रहा हूँ — ठंड या प्रदूषण हो तो जैकेट व मास्क पहनें और मेरी बात मानकर सुरक्षित समय पर ही टहलें।"',
        savedMsg:
          'आपका ऑडियो सहेजा गया। AI वॉइस सक्रिय होने पर हर दिन का मौसम सुनाया जाएगा।',
        clonedMsg: 'आपकी ElevenLabs AI आवाज़ तैयार है — अब पूरा मौसम आपकी आवाज़ में बोलेगा।',
        narratorMsg:
          'आपकी रिकॉर्डिंग पहले बजेगी और पूरा हिंदी पूर्वानुमान ElevenLabs AI आवाज़ में सुनाया जाएगा। (फ़ुल वॉइस क्लोनिंग के लिए ElevenLabs Starter+ प्लान चाहिए।)',
        clearedMsg: 'अपनापन आवाज़ हटा दी गई।',
        micUnsupported:
          'इस ब्राउज़र में माइक्रोफ़ोन रिकॉर्डिंग उपलब्ध नहीं है। आप ऑडियो फ़ाइल अपलोड कर सकते हैं।',
        micDenied: 'माइक्रोफ़ोन की अनुमति नहीं मिली। कृपया ब्राउज़र अनुमति जाँचें।',
        aiHeading: canClone
          ? 'ElevenLabs AI Voice Cloning (आपकी आवाज़ में पूरा पूर्वानुमान)'
          : 'ElevenLabs AI आवाज़ + आपका अभिवादन',
        aiExplain:
          serverConfigured === true
            ? canClone
              ? 'Sahaara सर्वर पर ElevenLabs AI सक्रिय है — रिकॉर्ड या अपलोड करते ही आपकी आवाज़ अपने आप क्लोन हो जाएगी।'
              : 'आपकी ElevenLabs कुंजी मुफ़्त प्लान पर है (कस्टम क्लोनिंग Starter+ प्लान पर मिलती है)। नीचे अपनी आवाज़ में अभिवादन सहेजें और मौसम पढ़ने के लिए ElevenLabs की हिंदी-सक्षम आवाज़ चुनें।'
            : serverConfigured === false
              ? 'सर्वर पर ElevenLabs कुंजी अभी कॉन्फ़िगर नहीं है — तब तक आपका रिकॉर्ड किया अभिवादन सहेजा रहेगा।'
              : 'अपनी आवाज़ 1 बार रिकॉर्ड/अपलोड करें ताकि हर दिन का पूर्वानुमान और सावधानियाँ सुनाई दें।',
        narratorSelectLabel: 'पूरा मौसम पढ़ने के लिए ElevenLabs आवाज़ चुनें',
        cloneBtn: canClone ? 'मेरी आवाज़ AI से जोड़ें' : 'ElevenLabs AI आवाज़ लागू करें',
        cloningBtn: 'ElevenLabs से जुड़ रहा है…',
        needSampleFirst: 'पहले अपनी आवाज़ रिकॉर्ड या अपलोड करें।',
        activeTitle: 'अपनापन आवाज़ सक्रिय है',
        activeClonedDesc: (name: string) =>
          voiceKind === 'narrator'
            ? `${name || 'परिवार'} का अपना अभिवादन + ElevenLabs हिंदी AI आवाज़ तैयार है।`
            : `${name || 'परिवार'} की क्लोन की गई AI आवाज़ तैयार है — होम स्क्रीन पर पूरा मौसम इसी आवाज़ में बोलेगा।`,
        activeClipDesc: (name: string) =>
          `${name || 'परिवार'} की ऑडियो सहेजी गई है। AI वॉइस क्लोनिंग जोड़ने या ऑडियो बदलने के लिए सेटिंग्स खोलें।`,
        changeInSettingsBtn: 'सेटिंग्स में आवाज़ बदलें',
      }
    : {
        title: mode === 'settings' ? 'Change Apnapan Audio & AI Voice' : 'Apnapan — Loved One’s Voice',
        subtitle:
          mode === 'settings'
            ? 'Re-record your voice clip, upload a new file, or manage ElevenLabs AI voice cloning.'
            : 'Record or upload your voice once. Setup disappears once saved, and your daily alerts use your voice.',
        relationLabel: 'Your relationship',
        nameLabel: 'Your first name',
        namePlaceholder: 'e.g. Ved',
        recordBtn: 'Record voice (up to 90s)',
        uploadBtn: 'Upload audio clip',
        stopBtn: 'Stop recording',
        playSampleBtn: 'Play sample',
        saveBtn: 'Save & finish setup',
        clearBtn: 'Remove voice',
        sampleScript:
          'Speak naturally (~1 min for best cloning): "Namaste Dadaji, please wear your warm jacket and mask before stepping out today..."',
        savedMsg:
          'Voice clip saved locally. Connect ElevenLabs AI on the Sahaara server to speak daily forecasts cleanly.',
        clonedMsg: 'ElevenLabs AI voice connected — every daily forecast will speak in your voice.',
        narratorMsg:
          'Your personal recorded greeting will play first, followed by the full forecast in natural ElevenLabs speech. (Full voice cloning needs an ElevenLabs Starter+ key with voices_write.)',
        clearedMsg: 'Apnapan voice removed.',
        micUnsupported:
          'Microphone recording is unavailable in this browser. Upload an audio clip or save your name.',
        micDenied: 'Microphone permission was denied. Allow mic access and try again.',
        aiHeading: canClone
          ? 'ElevenLabs AI Voice Cloning (Full Forecast in Your Voice)'
          : 'ElevenLabs AI Voice + Your Personal Greeting',
        aiExplain:
          serverConfigured === true
            ? canClone
              ? 'ElevenLabs AI is ready on the Sahaara server — recording or uploading your clip auto-clones your voice cleanly.'
              : 'Your ElevenLabs key works for Hindi/English TTS on Free plan (custom voice cloning requires Starter+ with voices_write). Your saved clip plays first, then the ElevenLabs voice reads the forecast.'
            : serverConfigured === false
              ? 'ElevenLabs is not configured on the API server yet — your saved clip will still play as a personal intro.'
              : 'Record or upload your voice once so daily weather forecasts and safety alerts speak smoothly.',
        narratorSelectLabel: 'Choose ElevenLabs voice for full weather forecast',
        cloneBtn: canClone ? 'Clone my voice with ElevenLabs' : 'Use selected ElevenLabs voice',
        cloningBtn: 'Connecting ElevenLabs…',
        needSampleFirst: 'Record or upload an audio clip first.',
        activeTitle: 'Apnapan voice is ready',
        activeClonedDesc: (name: string) =>
          voiceKind === 'narrator'
            ? `${name || 'Family'}’s greeting + ElevenLabs AI narrator are connected on Today.`
            : `${name || 'Family'}’s AI-cloned voice is connected — daily weather & precautions speak in this voice.`,
        activeClipDesc: (name: string) =>
          `${name || 'Family'}’s clip is saved. Open Settings to change your recording or connect ElevenLabs voice cloning.`,
        changeInSettingsBtn: 'Change audio in Settings',
      };

  useEffect(() => {
    setProfile(loadApnapanProfile());
  }, [language]);

  useEffect(() => {
    if (!client) {
      setServerStatus({ configured: false, canClone: false, tier: null, voices: [] });
      return;
    }
    const controller = new AbortController();
    void client
      .getApnapanStatus(controller.signal)
      .then(result => {
        if (!controller.signal.aborted) {
          setServerStatus(result);
          if (!selectedNarratorId && result.voices?.[0]?.voiceId) {
            setSelectedNarratorId(result.voices[0].voiceId);
          }
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setServerStatus({ configured: false, canClone: false, tier: null, voices: [] });
        }
      });
    return () => controller.abort();
  }, [client, selectedNarratorId]);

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

  async function syncElevenLabsVoice(sampleBlob: Blob | null, currentProfile: ApnapanProfile) {
    if (!client || serverConfigured === false) {
      setStatusNote(copy.savedMsg);
      return;
    }

    const applyNarratorFallback = () => {
      const narratorId = selectedNarratorId || narratorVoices[0]?.voiceId || null;
      if (!narratorId) return false;
      setVoiceId(narratorId);
      setVoiceKind('narrator');
      commitProfile({
        ...currentProfile,
        elevenLabsVoiceId: narratorId,
        voiceKind: 'narrator',
        updatedAt: new Date().toISOString(),
      });
      setStatusNote(copy.narratorMsg);
      return true;
    };

    if (canClone && sampleBlob) {
      setCloning(true);
      setErrorNote(null);
      try {
        const speakerLabel =
          currentProfile.speakerName || RELATION_OPTIONS[currentProfile.relationKey].en;
        const result = await client.cloneApnapanVoice(sampleBlob, speakerLabel);
        setVoiceId(result.voiceId);
        setVoiceKind('cloned');
        commitProfile({
          ...currentProfile,
          elevenLabsVoiceId: result.voiceId,
          voiceKind: 'cloned',
          updatedAt: new Date().toISOString(),
        });
        setStatusNote(copy.clonedMsg);
        return;
      } catch (err) {
        if (applyNarratorFallback()) {
          return;
        }
        setErrorNote(err instanceof Error ? err.message : copy.savedMsg);
        return;
      } finally {
        setCloning(false);
      }
    }

    if (!applyNarratorFallback()) {
      setStatusNote(copy.savedMsg);
    }
  }

  function applyAudioSample(blob: Blob) {
    lastBlobRef.current = blob;
    setVoiceId(null);
    setVoiceKind(null);

    const persistWithOptionalUrl = (dataUrl: string | null) => {
      setGreetingDataUrl(dataUrl);
      const updated: ApnapanProfile = {
        relationKey,
        speakerName: speakerName.trim(),
        greetingDataUrl: dataUrl,
        elevenLabsVoiceId: null,
        voiceKind: null,
        updatedAt: new Date().toISOString(),
      };
      commitProfile(updated);
      void syncElevenLabsVoice(blob, updated);
    };

    if (blob.size > 1_200_000) {
      persistWithOptionalUrl(null);
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      persistWithOptionalUrl(result);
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
    const resolvedVoiceId =
      voiceId || (!canClone && serverConfigured ? selectedNarratorId || narratorVoices[0]?.voiceId || null : null);
    const resolvedKind =
      voiceId ? (voiceKind ?? 'cloned') : resolvedVoiceId ? 'narrator' : null;
    const next: ApnapanProfile = {
      relationKey,
      speakerName: speakerName.trim(),
      greetingDataUrl,
      elevenLabsVoiceId: resolvedVoiceId,
      voiceKind: resolvedKind,
      updatedAt: new Date().toISOString(),
    };
    setVoiceId(resolvedVoiceId);
    setVoiceKind(resolvedKind);
    commitProfile(next);
    setStatusNote(
      next.elevenLabsVoiceId
        ? next.voiceKind === 'narrator'
          ? copy.narratorMsg
          : copy.clonedMsg
        : copy.savedMsg,
    );
  }

  function handleClear() {
    setSpeakerName('');
    setGreetingDataUrl(null);
    setVoiceId(null);
    setVoiceKind(null);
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

  async function handleManualClone() {
    setErrorNote(null);
    setStatusNote(null);
    let sampleBlob = lastBlobRef.current;
    if (!sampleBlob && greetingDataUrl) {
      sampleBlob = await (await fetch(greetingDataUrl)).blob();
    }
    if (canClone && !sampleBlob) {
      setErrorNote(copy.needSampleFirst);
      return;
    }

    const updated: ApnapanProfile = {
      relationKey,
      speakerName: speakerName.trim(),
      greetingDataUrl,
      elevenLabsVoiceId: voiceId,
      voiceKind,
      updatedAt: new Date().toISOString(),
    };
    await syncElevenLabsVoice(sampleBlob, updated);
  }

  // Once uploaded/saved on the onboarding view (Family tab), hide the full recorder box cleanly
  // and point users to the Settings tab if they want to change their voice later.
  if (mode === 'onboarding' && profile) {
    return (
      <section
        aria-label={copy.activeTitle}
        className="rounded-2xl border border-border bg-surface p-5"
      >
        <div className="flex items-start gap-3">
          <div
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-black text-white"
          >
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold text-ink">{copy.activeTitle}</h2>
            <p className="mt-1 text-base leading-relaxed text-ink-muted">
              {profile.elevenLabsVoiceId
                ? copy.activeClonedDesc(profile.speakerName)
                : copy.activeClipDesc(profile.speakerName)}
            </p>
          </div>
        </div>

        {onOpenSettings ? (
          <button
            type="button"
            onClick={onOpenSettings}
            className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface-subtle px-4 text-base font-bold text-ink hover:bg-[#E5E5E5]"
          >
            <Settings className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{copy.changeInSettingsBtn}</span>
          </button>
        ) : null}
      </section>
    );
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

      <label htmlFor={`apnapan-speaker-name-${mode}`} className="block text-base font-bold text-ink">
        {copy.nameLabel}
        <input
          id={`apnapan-speaker-name-${mode}`}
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
            disabled={cloning}
            onClick={() => void startRecording()}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-black px-4 py-2.5 text-base font-bold text-white hover:bg-brand-hover disabled:opacity-60"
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

        <label
          htmlFor={`apnapan-audio-upload-${mode}`}
          className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-base font-bold text-ink hover:bg-surface-subtle"
        >
          <Upload className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{copy.uploadBtn}</span>
          <input
            id={`apnapan-audio-upload-${mode}`}
            name="apnapanAudioUpload"
            type="file"
            accept="audio/*"
            onChange={handleFileUpload}
            className="sr-only"
          />
        </label>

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
      </div>

      {/* Server-side ElevenLabs AI voice action — API key stays strictly on the backend */}
      <form
        className="space-y-3 rounded-xl bg-surface-subtle p-4"
        onSubmit={e => {
          e.preventDefault();
          void handleManualClone();
        }}
      >
        <p className="text-base font-bold text-ink">{copy.aiHeading}</p>
        <p className="text-sm leading-relaxed text-ink-muted">{copy.aiExplain}</p>
        {serverConfigured && narratorVoices.length > 0 && (!canClone || voiceKind === 'narrator') ? (
          <label
            htmlFor={`apnapan-narrator-voice-${mode}`}
            className="block text-sm font-bold text-ink"
          >
            {copy.narratorSelectLabel}
            <select
              id={`apnapan-narrator-voice-${mode}`}
              name="apnapanNarratorVoice"
              value={selectedNarratorId || narratorVoices[0]?.voiceId || ''}
              onChange={e => setSelectedNarratorId(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-base font-medium text-ink"
            >
              {narratorVoices.map(voice => (
                <option key={voice.voiceId} value={voice.voiceId}>
                  {voice.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <button
          type="submit"
          disabled={cloning || serverConfigured === false}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-black px-4 text-base font-bold text-white hover:bg-brand-hover disabled:opacity-60"
        >
          {cloning ? copy.cloningBtn : copy.cloneBtn}
        </button>
      </form>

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
    </section>
  );
}
