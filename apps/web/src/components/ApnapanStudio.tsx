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
  base64AudioToObjectUrl,
  blobToDataUrl,
  buildPermanentVoicePack,
  clearApnapanProfile,
  loadApnapanProfile,
  prepareVoiceSampleForCloning,
  resolvePackClipUrl,
  saveApnapanProfile,
  VOICE_PACK_CLIP_DEFS,
  type ApnapanProfile,
  type RelationKey,
  type VoicePackClipKey,
} from '../utils/apnapanVoice';
import { clearVoicePackCache, listPackClipKeys } from '../utils/voicePackStore';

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
  const [shareCode, setShareCode] = useState<string | null>(() => profile?.shareCode ?? null);
  const [claimInput, setClaimInput] = useState('');
  const [claimingCode, setClaimingCode] = useState(false);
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
  const [preparing, setPreparing] = useState(false);
  const [cloning, setCloning] = useState(false);
  const busyCloning = preparing || cloning;
  const [testingClone, setTestingClone] = useState(false);
  const [packProgress, setPackProgress] = useState<{ done: number; total: number } | null>(null);
  const [cachedPackCount, setCachedPackCount] = useState(() =>
    (profile?.packReadyKeys ?? []).filter(k => k.startsWith(`${language}:`)).length,
  );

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
          ? 'यहाँ 10–20 सेकंड नई आवाज़ रिकॉर्ड करें या कोई ऑडियो फ़ाइल बदलें।'
          : 'एक बार 10–20 सेकंड अपनी आवाज़ रिकॉर्ड या अपलोड करें। आपकी अपनी क्लोन आवाज़ तैयार होते ही यह कार्ड हट जाएगा और हर दिन का मौसम आपकी आवाज़ में बोलेगा।',
      relationLabel: 'आपका रिश्ता',
      nameLabel: 'आपका नाम (जैसे: वेद)',
      namePlaceholder: 'अपना नाम लिखें',
      recordBtn: 'अपनी आवाज़ रिकॉर्ड करें (90s तक)',
      uploadBtn: 'ऑडियो फ़ाइल अपलोड करें',
      stopBtn: 'रिकॉर्डिंग रोकें',
      playSampleBtn: 'अपना सैंपल सुनें',
      testCloneBtn: 'क्लोन आवाज़ का परीक्षण करें',
      testingCloneBtn: 'क्लोन आवाज़ बन रही है…',
      saveBtn: 'सहेजें और पूरा करें',
      clearBtn: 'आवाज़ हटाएँ',
      sampleScript:
        'साफ़ आवाज़ में 10–20 सेकंड बोलें: "नमस्ते दादाजी, मैं वेद बोल रहा हूँ। आज ठंड और कोहरा ज़्यादा है, गर्म जैकेट व मास्क पहनकर सुरक्षित समय पर ही सैर करें।"',
      savedMsg:
        'आपका ऑडियो सहेजा गया। हर दिन का मौसम आपकी अपनी आवाज़ में सुनने के लिए नीचे क्लोन बटन दबाएँ।',
      clonedMsg: 'आपकी अपनी कस्टम AI आवाज़ तैयार है — अब पूरा मौसम आपकी आवाज़ में बोलेगा।',
      narratorMsg:
        'आपकी रिकॉर्डिंग पहले बजेगी और पूरा हिंदी पूर्वानुमान AI आवाज़ में सुनाया जाएगा।',
      clearedMsg: 'अपनापन आवाज़ हटा दी गई।',
      micUnsupported:
        'इस ब्राउज़र में माइक्रोफ़ोन रिकॉर्डिंग उपलब्ध नहीं है। आप ऑडियो फ़ाइल अपलोड कर सकते हैं।',
      micDenied: 'माइक्रोफ़ोन की अनुमति नहीं मिली। कृपया ब्राउज़र अनुमति जाँचें।',
      aiHeading: canClone
        ? 'कस्टम वॉइस क्लोनिंग (आपकी आवाज़ में पूरा पूर्वानुमान)'
        : 'AI आवाज़ + आपका अभिवादन',
      aiExplain:
        serverConfigured === true
          ? canClone
            ? 'कस्टम वॉइस इंजन सक्रिय है — 10–20 सेकंड रिकॉर्ड या अपलोड करते ही आपकी अपनी आवाज़ क्लोन हो जाएगी।'
            : 'सर्वर पर अभी प्रीमेड AI आवाज़ उपलब्ध है।'
          : serverConfigured === false
            ? 'कस्टम वॉइस सर्वर अभी जुड़ा नहीं है — तब तक आपका रिकॉर्ड किया अभिवादन सहेजा रहेगा।'
            : 'अपनी आवाज़ 1 बार रिकॉर्ड/अपलोड करें ताकि हर दिन का पूर्वानुमान और सावधानियाँ आपकी अपनी आवाज़ में सुनाई दें।',
      narratorSelectLabel: 'पूरा मौसम पढ़ने के लिए AI आवाज़ चुनें',
      cloneBtn: canClone ? 'मेरी आवाज़ AI से क्लोन करें' : 'चुनी हुई AI आवाज़ लागू करें',
      cloningBtn: 'आपकी आवाज़ क्लोन हो रही है… (लगभग 10 सेकंड)',
      needSampleFirst: 'पहले अपनी आवाज़ रिकॉर्ड या अपलोड करें।',
      activeTitle: 'अपनापन आवाज़ सक्रिय है',
      activeClonedDesc: (name: string) =>
        voiceKind === 'narrator'
          ? `${name || 'परिवार'} का अपना अभिवादन + AI आवाज़ तैयार है।`
          : `${name || 'परिवार'} की क्लोन की गई अपनी आवाज़ तैयार है — होम स्क्रीन पर पूरा मौसम इसी आवाज़ में बोलेगा।`,
      activeClipDesc: (name: string) =>
        `${name || 'परिवार'} की ऑडियो सहेजी गई है। AI वॉइस क्लोनिंग जोड़ने या ऑडियो बदलने के लिए सेटिंग्स खोलें।`,
      shareCodeLabel: 'दूसरे फ़ोन पर जोड़ने का 6-अक्षर कोड',
      claimHeading: 'परिवार ने आवाज़ का कोड भेजा है?',
      claimPlaceholder: '6-अक्षर कोड (जैसे A1B2C3)',
      claimBtn: 'कोड से आवाज़ जोड़ें',
      claimInvalid: 'कृपया 6 अक्षर/अंक का सही कोड लिखें।',
      packHeading: 'स्थायी वॉइस पैक (हमेशा के लिए सेव)',
      packDesc: (count: number, total: number) =>
        `${count} / ${total} सुरक्षा और मौसम ऑडियो क्लिप स्थायी रूप से सेव हैं — हर चेतावनी इसी आवाज़ में बोलेगी।`,
      buildPackBtn: 'पूरा 9-क्लिप वॉइस पैक स्थायी सेव करें',
      buildingPackBtn: (done: number, total: number) => `वॉइस पैक सेव हो रहा है… (${done}/${total})`,
      packReadyMsg: 'पूरा 9-क्लिप वॉइस पैक स्थायी रूप से सेव हो गया — अब हर अलर्ट इसी आवाज़ में चलेगा।',
      changeInSettingsBtn: 'सेटिंग्स में आवाज़ बदलें',
    }
    : {
      title: mode === 'settings' ? 'Change Apnapan Audio & AI Voice' : 'Apnapan — Loved One’s Voice',
      subtitle:
        mode === 'settings'
          ? 'Record 10–20 seconds of your voice or upload a new audio clip here.'
          : 'Record or upload 10–20 seconds once. Setup disappears once your custom cloned voice is ready.',
      relationLabel: 'Your relationship',
      nameLabel: 'Your first name',
      namePlaceholder: 'e.g. Ved',
      recordBtn: 'Record voice (up to 90s)',
      uploadBtn: 'Upload audio clip',
      stopBtn: 'Stop recording',
      playSampleBtn: 'Play sample',
      testCloneBtn: 'Test cloned voice',
      testingCloneBtn: 'Synthesizing sample…',
      saveBtn: 'Save & finish setup',
      clearBtn: 'Remove voice',
      sampleScript:
        'Speak clearly for 10–20 seconds: "Namaste Dadaji, this is Ved. Please wear a warm jacket and mask before walking today."',
      savedMsg:
        'Voice clip saved locally. Connect your cloned voice below to speak every daily forecast in your voice.',
      clonedMsg: 'Your custom cloned voice is ready — every daily forecast will speak in your voice.',
      narratorMsg:
        'Your personal recorded greeting will play first, followed by AI speech.',
      clearedMsg: 'Apnapan voice removed.',
      micUnsupported:
        'Microphone recording is unavailable in this browser. Upload an audio clip or save your name.',
      micDenied: 'Microphone permission was denied. Allow mic access and try again.',
      aiHeading: canClone
        ? 'Custom Voice Cloning (Full Forecast in Your Voice)'
        : 'AI Voice + Your Personal Greeting',
      aiExplain:
        serverConfigured === true
          ? canClone
            ? 'Custom voice cloning is active on Sahaara — recording or uploading 10–20s automatically clones your voice.'
            : 'Premade narrator AI is configured on the server.'
          : serverConfigured === false
            ? 'Custom voice server is offline right now — your saved clip will still play as a personal intro.'
            : 'Record or upload your voice once so daily weather forecasts and safety alerts speak in your voice.',
      narratorSelectLabel: 'Choose AI voice for full weather forecast',
      cloneBtn: canClone ? 'Clone my voice now' : 'Use selected AI voice',
      cloningBtn: 'Cloning your voice… (~10s)',
      needSampleFirst: 'Record or upload an audio clip first.',
      activeTitle: 'Apnapan voice is ready',
      activeClonedDesc: (name: string) =>
        voiceKind === 'narrator'
          ? `${name || 'Family'}’s greeting + AI narrator are connected on Today.`
          : `${name || 'Family'}’s custom cloned voice is active — daily weather & precautions speak in this voice.`,
      activeClipDesc: (name: string) =>
        `${name || 'Family'}’s clip is saved. Open Settings to change your recording or connect custom voice cloning.`,
      shareCodeLabel: 'Share this 6-char code with grandfather’s phone',
      claimHeading: 'Have a voice share code from family?',
      claimPlaceholder: '6-char code (e.g. A1B2C3)',
      claimBtn: 'Connect family voice',
      claimInvalid: 'Enter the 6-character letters/digits voice code.',
      packHeading: 'Permanent Voice Pack (Stored Like a Game Pack)',
      packDesc: (count: number, total: number) =>
        `${count} / ${total} alert & weather clips stored permanently — plays in this voice everywhere.`,
      buildPackBtn: 'Save full 9-clip permanent voice pack',
      buildingPackBtn: (done: number, total: number) => `Saving voice pack… (${done}/${total})`,
      packReadyMsg: 'All 9 clips saved permanently — morning guidance, road+fog, and park alerts use this voice.',
      changeInSettingsBtn: 'Change audio in Settings',
    };

  useEffect(() => {
    setProfile(loadApnapanProfile());
  }, [language]);

  useEffect(() => {
    if (!voiceId) {
      setCachedPackCount(0);
      return;
    }
    void listPackClipKeys(voiceId, language).then(keys => {
      const storedCount = (profile?.packReadyKeys ?? []).filter(k =>
        k.startsWith(`${language}:`),
      ).length;
      setCachedPackCount(Math.max(keys.length, storedCount));
    });
  }, [voiceId, language, profile?.packReadyKeys]);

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
  }, [client]);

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
        setShareCode(result.shareCode ?? null);
        commitProfile({
          ...currentProfile,
          elevenLabsVoiceId: result.voiceId,
          voiceKind: 'cloned',
          shareCode: result.shareCode ?? null,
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

  async function applyAudioSample(rawBlob: Blob) {
    setErrorNote(null);
    setStatusNote(copy.cloningBtn);
    setVoiceId(null);
    setVoiceKind(null);
    setShareCode(null);

    let prepared: Blob;
    setPreparing(true);
    try {
      prepared = await prepareVoiceSampleForCloning(rawBlob);
    } finally {
      setPreparing(false);
    }
    lastBlobRef.current = prepared;
    const dataUrl = await blobToDataUrl(prepared);
    setGreetingDataUrl(dataUrl);
    const resolvedName = speakerName.trim() || RELATION_OPTIONS[relationKey][language];
    if (!speakerName.trim()) {
      setSpeakerName(resolvedName);
    }
    const updated: ApnapanProfile = {
      relationKey,
      speakerName: resolvedName,
      greetingDataUrl: dataUrl,
      elevenLabsVoiceId: null,
      voiceKind: null,
      shareCode: null,
      updatedAt: new Date().toISOString(),
    };
    await syncElevenLabsVoice(prepared, updated);
  }

  async function handleClaimShareCode() {
    if (!client) return;
    const normalized = claimInput.trim().toUpperCase();
    if (!/^[0-9A-F]{6}$/.test(normalized)) {
      setErrorNote(copy.claimInvalid);
      return;
    }
    setClaimingCode(true);
    setErrorNote(null);
    setStatusNote(null);
    try {
      const status = await client.claimApnapanShareCode(normalized);
      if (!status.sharedVoice) {
        setErrorNote(copy.claimInvalid);
        return;
      }
      setSpeakerName(status.sharedVoice.speakerName);
      setVoiceId(status.sharedVoice.voiceId);
      setVoiceKind('cloned');
      setShareCode(normalized);
      const packKeys = status.sharedVoice.packClips ?? [];
      commitProfile({
        relationKey,
        speakerName: status.sharedVoice.speakerName,
        greetingDataUrl: null,
        elevenLabsVoiceId: status.sharedVoice.voiceId,
        voiceKind: 'cloned',
        shareCode: normalized,
        packReadyKeys: packKeys,
        updatedAt: new Date().toISOString(),
      });
      setClaimInput('');
      setStatusNote(copy.clonedMsg);
    } catch (err) {
      setErrorNote(err instanceof Error ? err.message : copy.claimInvalid);
    } finally {
      setClaimingCode(false);
    }
  }

  function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setErrorNote(null);
    setStatusNote(null);
    void applyAudioSample(file);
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
        void applyAudioSample(blob);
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
    const resolvedName = speakerName.trim() || RELATION_OPTIONS[relationKey][language];
    if (!speakerName.trim()) {
      setSpeakerName(resolvedName);
    }
    const next: ApnapanProfile = {
      relationKey,
      speakerName: resolvedName,
      greetingDataUrl,
      elevenLabsVoiceId: resolvedVoiceId,
      voiceKind: resolvedKind,
      shareCode: shareCode ?? profile?.shareCode ?? null,
      packReadyKeys: profile?.packReadyKeys ?? [],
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
    const oldId = voiceId ?? profile?.elevenLabsVoiceId ?? undefined;
    setSpeakerName('');
    setGreetingDataUrl(null);
    setVoiceId(null);
    setVoiceKind(null);
    setShareCode(null);
    setCachedPackCount(0);
    lastBlobRef.current = null;
    void clearVoicePackCache(oldId);
    commitProfile(null);
    setStatusNote(copy.clearedMsg);
    setErrorNote(null);
  }

  async function handleBuildVoicePack() {
    if (!client || !voiceId) return;
    setErrorNote(null);
    setPackProgress({ done: 0, total: VOICE_PACK_CLIP_DEFS.length });
    try {
      const name = speakerName.trim() || RELATION_OPTIONS[relationKey][language];
      const built = await buildPermanentVoicePack(client, voiceId, language, name, (done, total) => {
        setPackProgress({ done, total });
      });
      const mergedKeys = Array.from(new Set([...(profile?.packReadyKeys ?? []), ...built]));
      setCachedPackCount(built.length);
      commitProfile({
        relationKey,
        speakerName: speakerName.trim(),
        greetingDataUrl,
        elevenLabsVoiceId: voiceId,
        voiceKind: voiceKind ?? 'cloned',
        shareCode: shareCode ?? profile?.shareCode ?? null,
        packReadyKeys: mergedKeys,
        updatedAt: new Date().toISOString(),
      });
      setStatusNote(copy.packReadyMsg);
    } catch (err) {
      setErrorNote(err instanceof Error ? err.message : copy.micDenied);
    } finally {
      setPackProgress(null);
    }
  }

  async function handlePreviewPackClip(clipKey: VoicePackClipKey) {
    if (!voiceId) return;
    setTestingClone(true);
    setErrorNote(null);
    try {
      const name = speakerName.trim() || RELATION_OPTIONS[relationKey][language];
      const url = await resolvePackClipUrl(client, voiceId, language, clipKey, name);
      if (!url) return;
      previewAudioRef.current?.pause();
      const audio = new Audio(url);
      previewAudioRef.current = audio;
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
    } catch (err) {
      setErrorNote(err instanceof Error ? err.message : copy.micDenied);
    } finally {
      setTestingClone(false);
    }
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

  async function handleTestClonedVoice() {
    if (!client || !voiceId) return;
    setTestingClone(true);
    setErrorNote(null);
    try {
      const name = speakerName.trim() || RELATION_OPTIONS[relationKey][language];
      const testLine = hi
        ? `नमस्ते, मैं ${name} बोल रहा हूँ। आज सैर से पहले मौसम ध्यान से देखें।`
        : `Hello, this is ${name}. Please check the morning weather before walking.`;
      const { audioBase64, audioUrl, contentType } = await client.speakApnapan(voiceId, testLine, language);
      const url = audioUrl ?? base64AudioToObjectUrl(audioBase64 ?? '', contentType);
      previewAudioRef.current?.pause();
      const audio = new Audio(url);
      previewAudioRef.current = audio;
      audio.onended = () => {
        if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      };
      await audio.play();
    } catch (err) {
      setErrorNote(err instanceof Error ? err.message : copy.micDenied);
    } finally {
      setTestingClone(false);
    }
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
    if (sampleBlob) {
      setPreparing(true);
      try {
        sampleBlob = await prepareVoiceSampleForCloning(sampleBlob);
      } finally {
        setPreparing(false);
      }
    }

    const resolvedName = speakerName.trim() || RELATION_OPTIONS[relationKey][language];
    if (!speakerName.trim()) {
      setSpeakerName(resolvedName);
    }

    const updated: ApnapanProfile = {
      relationKey,
      speakerName: resolvedName,
      greetingDataUrl,
      elevenLabsVoiceId: voiceId,
      voiceKind,
      shareCode: shareCode ?? profile?.shareCode ?? null,
      updatedAt: new Date().toISOString(),
    };
    await syncElevenLabsVoice(sampleBlob, updated);
  }

  // Once uploaded/saved on the onboarding view (Family tab), hide the full recorder box cleanly
  // only after any active voice cloning has completed, and point users to Settings to update later.
  if (mode === 'onboarding' && profile && !busyCloning) {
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
            {profile.shareCode ? (
              <p className="mt-2 inline-flex items-center gap-2 rounded-lg bg-surface-subtle px-3 py-1 text-sm font-bold text-ink">
                <span>{copy.shareCodeLabel}:</span>
                <span className="font-mono tracking-wider">{profile.shareCode}</span>
              </p>
            ) : null}
            {profile.elevenLabsVoiceId ? (
              <p className="mt-2 text-xs font-semibold text-ink-muted">
                {copy.packDesc(cachedPackCount, VOICE_PACK_CLIP_DEFS.length)}
              </p>
            ) : null}
          </div>
        </div>

        {profile.elevenLabsVoiceId && client && cachedPackCount < VOICE_PACK_CLIP_DEFS.length ? (
          <button
            type="button"
            disabled={packProgress !== null}
            onClick={() => void handleBuildVoicePack()}
            className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-black px-4 text-sm font-bold text-white hover:bg-brand-hover disabled:opacity-60"
          >
            {packProgress
              ? copy.buildingPackBtn(packProgress.done, packProgress.total)
              : copy.buildPackBtn}
          </button>
        ) : null}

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
                className={`min-h-12 rounded-xl border px-3 py-2 text-sm font-bold transition-colors ${active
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
            disabled={busyCloning}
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

        {voiceId && client ? (
          <button
            type="button"
            disabled={testingClone || busyCloning}
            onClick={() => void handleTestClonedVoice()}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-black bg-surface px-4 py-2.5 text-base font-bold text-ink hover:bg-surface-subtle disabled:opacity-60"
          >
            <Play className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{testingClone ? copy.testingCloneBtn : copy.testCloneBtn}</span>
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
          disabled={busyCloning || serverConfigured === false}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-black px-4 text-base font-bold text-white hover:bg-brand-hover disabled:opacity-60"
        >
          {busyCloning ? copy.cloningBtn : copy.cloneBtn}
        </button>
      </form>

      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          disabled={busyCloning}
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

      {client && serverConfigured ? (
        <form
          className="flex flex-wrap items-end gap-2 rounded-xl border border-border bg-canvas p-3.5"
          onSubmit={e => {
            e.preventDefault();
            void handleClaimShareCode();
          }}
        >
          <label htmlFor={`apnapan-share-code-${mode}`} className="min-w-[180px] flex-1 text-sm font-bold text-ink">
            {copy.claimHeading}
            <input
              id={`apnapan-share-code-${mode}`}
              name="apnapanShareCode"
              type="text"
              maxLength={6}
              value={claimInput}
              onChange={e => setClaimInput(e.target.value.toUpperCase())}
              placeholder={copy.claimPlaceholder}
              className="mt-1 min-h-11 w-full rounded-xl border border-border bg-surface px-3 font-mono text-base uppercase text-ink"
            />
          </label>
          <button
            type="submit"
            disabled={claimingCode || !claimInput.trim()}
            className="min-h-11 rounded-xl border border-black bg-surface px-4 text-sm font-bold text-ink hover:bg-surface-subtle disabled:opacity-50"
          >
            {copy.claimBtn}
          </button>
        </form>
      ) : null}

      {shareCode && mode === 'settings' ? (
        <p className="rounded-xl bg-surface-subtle px-3.5 py-2.5 text-sm font-bold text-ink">
          {copy.shareCodeLabel}: <span className="font-mono tracking-wider">{shareCode}</span>
        </p>
      ) : null}

      {voiceId && client ? (
        <div className="space-y-2.5 rounded-xl border border-border bg-canvas p-3.5">
          <p className="text-sm font-bold text-ink">{copy.packHeading}</p>
          <p className="text-xs leading-relaxed text-ink-muted">
            {copy.packDesc(cachedPackCount, VOICE_PACK_CLIP_DEFS.length)}
          </p>
          <button
            type="button"
            disabled={packProgress !== null || busyCloning}
            onClick={() => void handleBuildVoicePack()}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-black px-4 text-sm font-bold text-white hover:bg-brand-hover disabled:opacity-60"
          >
            {packProgress
              ? copy.buildingPackBtn(packProgress.done, packProgress.total)
              : copy.buildPackBtn}
          </button>
          <div className="flex flex-wrap gap-2">
            {(['advisory_consider_later', 'road_fog_alert', 'zone_exit'] as const).map(clipKey => {
              const def = VOICE_PACK_CLIP_DEFS.find(c => c.key === clipKey)!;
              return (
                <button
                  key={clipKey}
                  type="button"
                  disabled={testingClone || packProgress !== null}
                  onClick={() => void handlePreviewPackClip(clipKey)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border bg-surface-subtle px-3 text-xs font-bold text-ink hover:bg-[#E5E5E5] disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{hi ? def.labelHi : def.labelEn}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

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
