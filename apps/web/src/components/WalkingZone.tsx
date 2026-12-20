import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  LocateFixed,
  MapPinCheck,
  Play,
  ShieldAlert,
  Square,
  Volume2,
} from 'lucide-react';
import {
  startBenchCheck,
  updateBenchCheck,
  type BenchCheckState,
} from '../../../../packages/core/src/benchCheck';
import { startWalk, updateWalk, validZone } from '../../../../packages/core/src/geofence';
import type { WalkZone } from '../../../../packages/core/src/geofence';
import {
  findNearestRoad,
  findNearestSafePark,
  startRoadExposure,
  updateRoadExposure,
} from '../../../../packages/core/src/roadRisk';
import type { HourlyReading, Language } from '../api/types';
import { useForegroundWalk } from '../hooks/useForegroundWalk';
import type { RunningWalk, WalkEvent } from '../hooks/useForegroundWalk';
import { departureText, walkCopy } from './walkCopy';
import { useSharedWalk } from '../hooks/useSharedWalk';
import type { SahaaraApiClient } from '../api/client';
import type { FamilyLink } from './FamilyPanel';
import {
  base64AudioToObjectUrl,
  resolvePackClipUrl,
  type ApnapanProfile,
} from '../utils/apnapanVoice';
import { fetchNearbyRoadsAndParks, type NearbyRoadContext } from '../utils/osmRoads';
import { loadWeeklyWalkCount, recordCompletedWalk } from '../utils/weatherInsights';

const zoneKey = 'sahaara.walkZone';
const demoZone: WalkZone = { lat: 28.6, lon: 77.2, radiusM: 150 };
const demoSamples = [
  { second: 0, metres: 15, accuracyM: 8 },
  { second: 10, metres: 152, accuracyM: 18 },
  { second: 20, metres: 220, accuracyM: 8 },
  { second: 30, metres: 60, accuracyM: 8 },
  { second: 40, metres: 228, accuracyM: 9 },
  { second: 50, metres: 240, accuracyM: 9 },
  { second: 60, metres: 250, accuracyM: 8 },
  { second: 70, metres: 230, accuracyM: 9 },
  { second: 80, metres: 45, accuracyM: 9 },
  { second: 90, metres: 35, accuracyM: 8 },
];

const RADIUS_PRESETS = [100, 150, 300] as const;

const inputClass =
  'mt-1 min-h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-base font-normal text-ink';
const secondary =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-base font-bold text-ink hover:bg-surface-subtle disabled:opacity-50';
const primary =
  'inline-flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl bg-brand px-5 py-3 text-lg font-bold text-white hover:bg-brand-hover disabled:opacity-50';

function loadZone(): WalkZone | null {
  try {
    const zone = JSON.parse(localStorage.getItem(zoneKey) ?? 'null') as WalkZone | null;
    return zone && validZone(zone) ? zone : null;
  } catch {
    return null;
  }
}

const demoRoadFogSamples = [
  { second: 0, roadDistM: 45, roadName: 'Lodhi Gardens Path', visM: 320, insideSafe: true, park: 'Lodhi Gardens' },
  { second: 15, roadDistM: 6, roadName: 'Lodhi Road', visM: 320, insideSafe: false, park: 'Lodhi Gardens (~110 m inside)' },
  { second: 35, roadDistM: 5, roadName: 'Lodhi Road', visM: 320, insideSafe: false, park: 'Lodhi Gardens (~125 m inside)' },
  { second: 62, roadDistM: 4, roadName: 'Lodhi Road', visM: 320, insideSafe: false, park: 'Lodhi Gardens (~140 m inside)' },
  { second: 85, roadDistM: 35, roadName: 'Lodhi Gardens Inner Lane', visM: 320, insideSafe: true, park: 'Lodhi Gardens' },
];

export function WalkingZone({
  language,
  client,
  familyLinks = [],
  current = null,
  weatherFresh = true,
  apnapan = null,
}: {
  language: Language;
  client?: SahaaraApiClient;
  familyLinks?: FamilyLink[];
  current?: HourlyReading | null;
  weatherFresh?: boolean;
  apnapan?: ApnapanProfile | null;
}) {
  const hi = language === 'hi';
  const t = walkCopy[language];
  const [linkId, setLinkId] = useState('');
  const { condition, start: startSharing, send, end } = useSharedWalk(client);
  const activeLinks = familyLinks.filter(link => link.state === 'active');
  const selectedLink = activeLinks.find(link => link.id === linkId);

  const sharingCopy = hi
    ? {
        label: 'इस वॉक का स्टेटस परिवार को दिखाएं',
        private: 'सिर्फ़ मेरे फ़ोन पर (प्राइवेट वॉक)',
        note: 'शेयर करने पर परिवार को सिर्फ़ सेफ़्टी स्टेटस दिखता है।',
        starting: 'शेयरिंग शुरू हो रही है…',
        sharing: 'परिवार के साथ लाइव स्टेटस शेयर हो रहा है',
        paused: 'शेयरिंग रुकी है',
        ending: 'शेयरिंग बंद हो रही है…',
        error: 'शेयरिंग बंद करने में दिक्कत आई। फिर ट्राई करें।',
        stop: 'शेयरिंग बंद करें',
      }
    : {
        label: 'Share walk status with family',
        private: 'Private walk (only on this phone)',
        note: 'Only your park status and allowed alerts are shared with linked family.',
        starting: 'Starting sharing…',
        sharing: 'Sharing live status with family',
        paused: 'Sharing paused',
        ending: 'Ending sharing…',
        error: 'Sharing could not be confirmed. You can retry stopping it.',
        stop: 'Stop sharing',
      };

  const elderCopy = hi
    ? {
        readyTitle: (r: number) => `वॉक के लिए पार्क तैयार है (${r} मीटर दायरा)`,
        notReadyTitle: 'अभी वॉकिंग पार्क सेट नहीं है',
        notReadyDesc: 'जब आप अपने पार्क या घर के पास हों, तो नीचे बटन दबाकर लोकेशन सेव करें।',
        radiusChipsLabel: 'वॉक ज़ोन का साइज़ चुनें',
        radiusNames: { 100: '100 मी · छोटा पार्क', 150: '150 मी · नॉर्मल पार्क', 300: '300 मी · बड़ा मैदान' },
        setHereNow: 'अभी की जगह को अपना पार्क बनाएं',
        toolsToggleShow: 'अभ्यास सैर और हाथ से निर्देशांक भरें',
        toolsToggleHide: 'डेमो व कोऑर्डिनेट्स छुपाएं',
        weeklyBadge: (count: number) => `इस हफ्ते वॉक: ${count}`,
        safeReturnBanner: (count: number) =>
          `वॉक पूरी हुई — सुरक्षित घर वापसी लॉग हो गई (इस हफ्ते ${count} बार)।`,
      }
    : {
        readyTitle: (r: number) => `Your walking park is ready (${r} m circle)`,
        notReadyTitle: 'No walking park saved yet',
        notReadyDesc: 'Stand near your usual park or street and tap once below to save it.',
        radiusChipsLabel: 'Park area size',
        radiusNames: { 100: '100 m · Small park', 150: '150 m · Standard park', 300: '300 m · Large ground' },
        setHereNow: 'Save where I am as my park',
        toolsToggleShow: 'Manual coordinates & practice walk',
        toolsToggleHide: 'Hide manual & practice tools',
        weeklyBadge: (count: number) => `Walks this week: ${count}`,
        safeReturnBanner: (count: number) =>
          `Walk finished — safe return logged (${count} walk${count === 1 ? '' : 's'} this week).`,
      };

  const [zone, setZone] = useState(loadZone);
  const [weeklyWalks, setWeeklyWalks] = useState(() => loadWeeklyWalkCount());
  const [returnedSafely, setReturnedSafely] = useState(false);
  const [lat, setLat] = useState(zone ? String(zone.lat) : '');
  const [lon, setLon] = useState(zone ? String(zone.lon) : '');
  const [radius, setRadius] = useState(String(zone?.radiusM ?? 150));
  const [toolsOpen, setToolsOpen] = useState(false);
  const [formNotice, setFormNotice] = useState<
    'saved' | 'invalid' | 'permission' | 'unavailable' | 'unsupported' | 'sessionOnly' | null
  >(null);
  const [locating, setLocating] = useState(false);
  const [walk, setWalk] = useState<RunningWalk | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [demoIndex, setDemoIndex] = useState(0);
  const [roadDemoActive, setRoadDemoActive] = useState(false);
  const [roadDemoIdx, setRoadDemoIdx] = useState(0);
  const [roadState, setRoadState] = useState(() => startRoadExposure());
  const [benchState, setBenchState] = useState<BenchCheckState>(() => startBenchCheck());
  const [benchDemoActive, setBenchDemoActive] = useState(false);
  const [spoken, setSpoken] = useState(true);
  const [audioError, setAudioError] = useState(false);
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const cloneAlertAudioRef = useRef<HTMLAudioElement | null>(null);
  const roadContextRef = useRef<NearbyRoadContext | null>(null);
  const roadDemoStartRef = useRef<number>(Date.now());
  const announced = useRef(0);
  const roadAnnounced = useRef(0);
  const benchAnnounced = useRef(0);
  const running = Boolean(walk && walk.state.status !== 'STOPPED');
  const activeVisM = weatherFresh ? (current?.visibilityM ?? null) : null;

  const update = useCallback((event: WalkEvent) => {
    setWalk(current => {
      if (!current) return current;
      const state = updateWalk(current.state, current.zone, event);
      return state === current.state ? current : { ...current, state };
    });
  }, []);

  const updateLive = useCallback(
    (event: WalkEvent) => {
      send(event);
      update(event);
      if (event.type === 'sample') {
        setBenchState(prev =>
          updateBenchCheck(prev, {
            type: 'sample',
            now: event.now,
            fix: event.fix,
          }),
        );
      } else if (event.type === 'tick') {
        setBenchState(prev => updateBenchCheck(prev, { type: 'tick', now: event.now }));
      }
      if (event.type === 'sample' && walk?.mode === 'real') {
        const fix = event.fix;
        const zoneRef = walk.zone;
        void fetchNearbyRoadsAndParks(fix).then(ctx => {
          roadContextRef.current = ctx;
          if (ctx.unavailable) return;
          const nearestRoad = findNearestRoad(fix, ctx.roads);
          const nearestPark = findNearestSafePark(fix, ctx.parks);
          const distFromZone = Math.hypot(
            (fix.lat - zoneRef.lat) * 111_195,
            (fix.lon - zoneRef.lon) * 97_000,
          );
          const insideMappedPark =
            Boolean(nearestPark && nearestPark.distanceM <= 80) &&
            (!nearestRoad || nearestRoad.distanceM > 15);
          const awayFromRoadInsideZone =
            distFromZone <= Math.max(20, zoneRef.radiusM - 25) &&
            (!nearestRoad || nearestRoad.distanceM > 22);
          setRoadState(prev =>
            updateRoadExposure(prev, {
              now: event.now,
              accuracyM: fix.accuracyM,
              roadDistanceM: nearestRoad?.distanceM ?? null,
              roadName: nearestRoad?.name ?? null,
              insideSafeZone: insideMappedPark || awayFromRoadInsideZone,
              visibilityM: activeVisM,
              saferPark: nearestPark,
            }),
          );
        });
      }
    },
    [send, update, walk?.mode, walk?.zone, activeVisM],
  );
  const finish = useCallback(() => {
    updateLive({ type: 'stop', now: Date.now() });
    setRoadDemoActive(false);
    setBenchDemoActive(false);
    setRoadState(startRoadExposure());
    setBenchState(startBenchCheck());
    setWeeklyWalks(recordCompletedWalk());
    setReturnedSafely(true);
  }, [updateLive]);
  const { issue, awake } = useForegroundWalk(
    running && walk?.mode === 'real' ? walk.zone : null,
    finish,
    updateLive,
  );

  useEffect(() => {
    if (!running || walk?.mode !== 'real') return;
    const { startedAt } = walk.state;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setElapsedMs(now - startedAt);
      update({ type: 'tick', now });
      setBenchState(prev => updateBenchCheck(prev, { type: 'tick', now }));
      if (now - startedAt >= 2 * 60 * 60_000) void end();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, walk?.mode, walk?.state.startedAt, update, end]);

  const speakAlertClip = useCallback(
    async (clipKey: 'zone_exit' | 'road_fog_alert' | 'road_walk_alert' | 'bench_check') => {
      const fallbackMessage =
        clipKey === 'bench_check'
          ? hi
            ? 'आप एक ही जगह पर काफ़ी देर से रुके हैं — क्या आप बेंच पर आराम कर रहे हैं? अगर सब ठीक है तो ठीक हूँ दबाएँ।'
            : 'Still on a bench? You have been in one spot for a while — tap I am okay if you are resting.'
          : clipKey === 'road_walk_alert'
            ? hi
              ? 'आप मुख्य सड़क के किनारे चल रहे हैं — कृपया सुरक्षित पार्क या फुटपाथ पर आ जाएं।'
              : 'You have been walking along a main road — please move into a safer park or inner path.'
            : clipKey === 'road_fog_alert'
              ? hi
                ? 'कोहरा ज़्यादा है और आप सड़क के पास काफ़ी देर से चल रहे हैं — कृपया किसी सुरक्षित पार्क या अंदरूनी रास्ते पर आ जाएं।'
                : 'There is fog around and you are near the road — please move into a safer park or colony lane.'
              : departureText[language];

      if (apnapan?.elevenLabsVoiceId) {
        try {
          let url: string | null = null;
          if (clipKey === 'zone_exit' || clipKey === 'road_fog_alert') {
            url = await resolvePackClipUrl(
              client,
              apnapan.elevenLabsVoiceId,
              language,
              clipKey,
              apnapan.speakerName,
            );
          } else if (client) {
            const name = apnapan.speakerName.trim();
            const customLine = name
              ? hi
                ? `नमस्ते, मैं ${name} बोल रहा हूँ। ${fallbackMessage}`
                : `This is ${name}. ${fallbackMessage}`
              : fallbackMessage;
            const res = await client.speakApnapan(
              apnapan.elevenLabsVoiceId,
              customLine.slice(0, 195),
              language,
            );
            url = res.audioUrl ?? base64AudioToObjectUrl(res.audioBase64 ?? '', res.contentType);
          }
          if (url) {
            cloneAlertAudioRef.current?.pause();
            const audio = new Audio(url);
            cloneAlertAudioRef.current = audio;
            audio.onended = () => {
              if (url.startsWith('blob:')) URL.revokeObjectURL(url);
            };
            setAudioError(false);
            await audio.play();
            return;
          }
        } catch {
          // Fall back smoothly to on-device Hindi/English voice if custom audio isn't cached or fails.
        }
      }

      const speech = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
      if (speech && typeof SpeechSynthesisUtterance !== 'undefined') {
        const voices = speech.getVoices();
        const voice =
          voices.find(v => v.lang.toLowerCase().split('-')[0] === language && v.localService) ??
          voices.find(v => v.lang.toLowerCase().split('-')[0] === language);
        if (utterance.current) speech.cancel();
        const line = new SpeechSynthesisUtterance(fallbackMessage);
        utterance.current = line;
        if (voice) {
          line.voice = voice;
          line.lang = voice.lang;
        } else {
          line.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
        }
        line.rate = 0.9;
        line.onerror = event => {
          if (utterance.current === line) {
            utterance.current = null;
            if (event.error !== 'interrupted' && event.error !== 'canceled') setAudioError(true);
          }
        };
        line.onend = () => {
          if (utterance.current === line) utterance.current = null;
        };
        setAudioError(false);
        speech.speak(line);
        return;
      }

      // Gentle Web Audio chime if SpeechSynthesis is unavailable on the browser.
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(clipKey === 'bench_check' ? 523.25 : 659.25, ctx.currentTime);
          gain.gain.setValueAtTime(0.08, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.45);
          osc.onended = () => void ctx.close().catch(() => undefined);
          setAudioError(false);
          return;
        }
      } catch {
        // Fall through to visible on-screen notice.
      }
      setAudioError(true);
    },
    [apnapan?.elevenLabsVoiceId, apnapan?.speakerName, client, hi, language],
  );

  const speak = useCallback(() => {
    void speakAlertClip('zone_exit');
  }, [speakAlertClip]);

  useEffect(() => {
    const count = walk?.state.reminders ?? 0;
    if (!running || count <= announced.current) return;
    announced.current = count;
    if (spoken) void speakAlertClip('zone_exit');
  }, [walk?.state.reminders, running, spoken, speakAlertClip]);

  useEffect(() => {
    if (roadState.roadAlerts <= roadAnnounced.current) return;
    roadAnnounced.current = roadState.roadAlerts;
    if (spoken) {
      void speakAlertClip(
        roadState.reason === 'prolonged_road' ? 'road_walk_alert' : 'road_fog_alert',
      );
    }
  }, [roadState.roadAlerts, roadState.reason, spoken, speakAlertClip]);

  useEffect(() => {
    if (benchState.benchPrompts <= benchAnnounced.current) return;
    benchAnnounced.current = benchState.benchPrompts;
    if (spoken) void speakAlertClip('bench_check');
  }, [benchState.benchPrompts, spoken, speakAlertClip]);

  useEffect(() => {
    function silence() {
      cloneAlertAudioRef.current?.pause();
      if (!utterance.current) return;
      utterance.current = null;
      window.speechSynthesis?.cancel();
    }
    function onVisibility() {
      if (document.hidden) silence();
    }
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', silence);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', silence);
      silence();
    };
  }, [running]);

  function commitZone(candidate: WalkZone) {
    if (!validZone(candidate)) {
      setFormNotice('invalid');
      return;
    }
    setZone(candidate);
    setLat(String(candidate.lat));
    setLon(String(candidate.lon));
    setRadius(String(candidate.radiusM));
    try {
      localStorage.setItem(zoneKey, JSON.stringify(candidate));
      setFormNotice('saved');
    } catch {
      setFormNotice('sessionOnly');
    }
  }

  function saveZone() {
    if (!lat.trim() || !lon.trim()) {
      setFormNotice('invalid');
      return;
    }
    commitZone({ lat: Number(lat), lon: Number(lon), radiusM: Number(radius) });
  }

  function locateAndSave() {
    if (!navigator.geolocation || !window.isSecureContext) {
      setFormNotice('unsupported');
      return;
    }
    setFormNotice(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      position => {
        const nextLat = Number(position.coords.latitude.toFixed(6));
        const nextLon = Number(position.coords.longitude.toFixed(6));
        const chosenRadius = Number(radius) || 150;
        commitZone({ lat: nextLat, lon: nextLon, radiusM: chosenRadius });
        setLocating(false);
      },
      error => {
        setFormNotice(error.code === 1 ? 'permission' : 'unavailable');
        setLocating(false);
      },
      { maximumAge: 0, timeout: 15_000 },
    );
  }

  function selectRadiusPreset(nextRadius: number) {
    setRadius(String(nextRadius));
    if (zone) {
      commitZone({ ...zone, radiusM: nextRadius });
    }
  }

  async function start(mode: RunningWalk['mode']) {
    const activeZone = mode === 'simulation' ? demoZone : zone;
    if (!activeZone) return;
    if (mode === 'real' && selectedLink && !(await startSharing(selectedLink.id, activeZone))) {
      return;
    }
    setLinkId('');
    announced.current = 0;
    roadAnnounced.current = 0;
    benchAnnounced.current = 0;
    setRoadDemoActive(false);
    setBenchDemoActive(false);
    setRoadState(startRoadExposure());
    setBenchState(startBenchCheck());
    window.speechSynthesis?.getVoices();
    setFormNotice(null);
    setAudioError(false);
    setReturnedSafely(false);
    setElapsedMs(0);
    setDemoIndex(0);
    setWalk({ zone: activeZone, mode, state: startWalk(Date.now()) });
  }

  function simulateBenchRestPrompt() {
    benchAnnounced.current = 0;
    setBenchDemoActive(true);
    const t0 = Date.now() - 8 * 60_000;
    const fix = { lat: zone?.lat ?? demoZone.lat, lon: zone?.lon ?? demoZone.lon, accuracyM: 8 };
    const seeded = updateBenchCheck(startBenchCheck(), { type: 'sample', now: t0, fix });
    setBenchState(updateBenchCheck(seeded, { type: 'tick', now: Date.now() + 5_000 }));
  }

  function simulateBenchTimeoutNudge() {
    setBenchDemoActive(true);
    setBenchState(prev => {
      const t = prev.promptedAt ?? Date.now();
      return updateBenchCheck(prev, { type: 'tick', now: t + 2 * 60_000 + 1_000 });
    });
  }

  function ackBenchOkay() {
    setBenchState(prev => updateBenchCheck(prev, { type: 'ack_ok', now: Date.now() }));
    setBenchDemoActive(false);
  }

  function simulateRoadWalkAlertNow() {
    roadAnnounced.current = 0;
    setRoadDemoActive(true);
    setRoadDemoIdx(4);
    const now = Date.now();
    const t0 = now - 55_000;
    roadDemoStartRef.current = t0;
    const vis = activeVisM ?? 320;
    const s1 = updateRoadExposure(startRoadExposure(), {
      now: t0,
      accuracyM: 8,
      roadDistanceM: 5,
      roadName: 'Main Ring Road',
      insideSafeZone: false,
      visibilityM: vis,
      saferPark: { name: 'Lodhi Gardens (~120 m)', distanceM: 120 },
    });
    const s2 = updateRoadExposure(s1, {
      now: t0 + 25_000,
      accuracyM: 8,
      roadDistanceM: 5,
      roadName: 'Main Ring Road',
      insideSafeZone: false,
      visibilityM: vis,
      saferPark: { name: 'Lodhi Gardens (~120 m)', distanceM: 120 },
    });
    setRoadState(
      updateRoadExposure(s2, {
        now,
        accuracyM: 8,
        roadDistanceM: 4,
        roadName: 'Main Ring Road',
        insideSafeZone: false,
        visibilityM: vis,
        saferPark: { name: 'Lodhi Gardens (~120 m)', distanceM: 120 },
      }),
    );
  }

  function startRoadDemo() {
    announced.current = 0;
    roadAnnounced.current = 0;
    setRoadDemoActive(true);
    setRoadDemoIdx(1);
    const t0 = Date.now();
    roadDemoStartRef.current = t0;
    const s0 = demoRoadFogSamples[0]!;
    setRoadState(
      updateRoadExposure(startRoadExposure(), {
        now: t0,
        accuracyM: 8,
        roadDistanceM: s0.roadDistM,
        roadName: s0.roadName,
        insideSafeZone: s0.insideSafe,
        visibilityM: s0.visM,
        saferPark: { name: s0.park, distanceM: 90 },
      }),
    );
  }

  function stepRoadDemo() {
    const sample = demoRoadFogSamples[roadDemoIdx];
    if (!sample) {
      setRoadDemoActive(false);
      setRoadState(startRoadExposure());
      return;
    }
    const at = roadDemoStartRef.current + sample.second * 1000;
    setRoadState(prev =>
      updateRoadExposure(prev, {
        now: at,
        accuracyM: 8,
        roadDistanceM: sample.roadDistM,
        roadName: sample.roadName,
        insideSafeZone: sample.insideSafe,
        visibilityM: sample.visM,
        saferPark: { name: sample.park, distanceM: 120 },
      }),
    );
    setRoadDemoIdx(i => i + 1);
  }

  function stepDemo() {
    if (walk?.mode !== 'simulation' || !running) return;
    const sample = demoSamples[demoIndex];
    if (!sample) {
      update({ type: 'stop', now: walk.state.startedAt + elapsedMs });
      return;
    }
    const at = walk.state.startedAt + sample.second * 1000;
    setElapsedMs(sample.second * 1000);
    update({
      type: 'sample',
      now: at,
      fix: {
        lat: demoZone.lat + sample.metres / 111_195,
        lon: demoZone.lon,
        accuracyM: sample.accuracyM,
        at,
      },
    });
    setDemoIndex(index => index + 1);
  }

  const state = walk?.state;
  const realIssue = walk?.mode === 'real' ? issue : null;
  const notice =
    formNotice === 'sessionOnly'
      ? hi
        ? 'क्षेत्र इस पेज के लिए सहेजा गया है।'
        : 'Zone saved for this page.'
      : formNotice
        ? t[formNotice]
        : null;
  const mins = Math.floor(elapsedMs / 60_000);
  const seconds = Math.floor(elapsedMs / 1000) % 60;

  return (
    <section
      aria-labelledby="walking-zone"
      className="space-y-4 rounded-2xl border border-border bg-surface p-5"
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
            zone ? 'bg-favourable-bg text-favourable-badge' : 'bg-brand-soft text-brand'
          }`}
          aria-hidden="true"
        >
          <MapPinCheck className="h-6 w-6" strokeWidth={2.2} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="walking-zone" className="text-xl font-bold text-ink">
              {t.heading}
            </h2>
            {weeklyWalks > 0 ? (
              <span className="rounded-full border border-favourable-border bg-favourable-bg px-3 py-0.5 text-sm font-bold text-favourable-ink">
                {elderCopy.weeklyBadge(weeklyWalks)}
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-base font-semibold text-ink-muted">
            {zone ? elderCopy.readyTitle(zone.radiusM) : elderCopy.notReadyTitle}
          </p>
        </div>
      </div>

      {returnedSafely && !running ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-favourable-border bg-favourable-bg px-4 py-3 text-base font-semibold text-favourable-ink"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{elderCopy.safeReturnBanner(weeklyWalks)}</span>
        </div>
      ) : null}

      {!running ? (
        <div className="space-y-4">
          {!zone ? (
            <p className="rounded-xl bg-canvas px-4 py-3 text-base text-ink-muted">
              {elderCopy.notReadyDesc}
            </p>
          ) : null}

          <button
            className={secondary + ' w-full'}
            type="button"
            onClick={locateAndSave}
            disabled={locating}
          >
            <LocateFixed className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
            <span>{locating ? t.locating : elderCopy.setHereNow}</span>
          </button>

          <div>
            <p className="mb-2 text-sm font-semibold text-ink-muted">
              {elderCopy.radiusChipsLabel}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {RADIUS_PRESETS.map(preset => {
                const selected = Number(radius) === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => selectRadiusPreset(preset)}
                    className={`min-h-12 rounded-xl border px-3 py-2 text-sm font-bold transition-colors ${
                      selected
                        ? 'border-brand bg-brand-soft text-brand'
                        : 'border-border bg-canvas text-ink hover:bg-surface-subtle'
                    }`}
                  >
                    {elderCopy.radiusNames[preset]}
                  </button>
                );
              })}
            </div>
          </div>

          {notice ? (
            <p
              role="status"
              className={`rounded-xl border px-3.5 py-2.5 text-base font-medium ${
                formNotice === 'saved' || formNotice === 'sessionOnly'
                  ? 'border-favourable-border bg-favourable-bg text-favourable-ink'
                  : 'border-consider-border bg-consider-bg text-consider-ink'
              }`}
            >
              {notice}
            </p>
          ) : null}

          {activeLinks.length > 0 ? (
            <label htmlFor="walk-share-link" className="block text-base font-semibold text-ink">
              {sharingCopy.label}
              <select
                id="walk-share-link"
                name="walkShareLink"
                className={inputClass}
                value={selectedLink?.id ?? ''}
                onChange={event => setLinkId(event.target.value)}
              >
                <option value="">{sharingCopy.private}</option>
                {activeLinks.map(link => (
                  <option key={link.id} value={link.id}>
                    {link.id.slice(0, 8)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <button
            className={primary}
            type="button"
            disabled={!zone || locating || condition === 'starting' || condition === 'ending'}
            onClick={() => void start('real')}
          >
            <Play className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{t.start}</span>
          </button>

          <p className="text-sm text-ink-muted">
            {selectedLink ? sharingCopy.note : t.localOnly}
          </p>
        </div>
      ) : null}

      {walk && state ? (
        <div
          className={`space-y-3 rounded-xl border-2 p-4 ${
            state.status === 'OUTSIDE'
              ? 'border-consider-border bg-consider-bg text-consider-ink'
              : state.status === 'INSIDE'
                ? 'border-favourable-border bg-favourable-bg text-favourable-ink'
                : 'border-border bg-surface-subtle text-ink'
          }`}
        >
          <p className="text-sm font-bold opacity-85">
            {walk.mode === 'simulation' ? t.demo : t.live}
          </p>
          {walk.mode === 'simulation' ? <p className="text-sm">{t.demoHint}</p> : null}

          <div aria-live="polite" className="space-y-1">
            <p className="text-2xl font-bold leading-snug">{t.status[state.status]}</p>
            {state.reason && t.reason[state.reason] && running ? (
              <p className="text-base font-medium">{t.reason[state.reason]}</p>
            ) : null}
            {realIssue ? (
              <p className="text-base font-medium">
                {t[realIssue === 'denied' ? 'permission' : realIssue]}
              </p>
            ) : null}
          </div>

          <p className="tabular-nums text-base font-medium">
            {t.elapsed} {mins}:{String(seconds).padStart(2, '0')} · {t.reminders} {state.reminders}
          </p>

          {running && walk.mode === 'real' ? (
            <p className="text-sm opacity-85">{awake ? t.awake : t.awakeOff}</p>
          ) : null}

          {running && state.lastFix ? (
            <p className="tabular-nums text-sm opacity-90">
              {t.update}{' '}
              {walk.mode === 'simulation'
                ? `+${Math.round((state.lastFix.at - state.startedAt) / 1000)}s`
                : new Date(state.lastFix.at).toLocaleTimeString(hi ? 'hi-IN' : 'en-IN')}{' '}
              · {t.distance} {Math.round(state.lastFix.distanceM)} m · {t.accuracy} ±
              {Math.round(state.lastFix.accuracyM)} m
            </p>
          ) : null}

          {running && state.status === 'OUTSIDE' && state.reason !== 'boundary' ? (
            <div className="space-y-2.5 rounded-xl bg-surface p-3.5 text-ink">
              <p role="status" className="text-lg font-bold">
                {departureText[language]}
              </p>
              <button className={secondary + ' w-full'} type="button" onClick={speak}>
                <Volume2 className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
                <span>{t.listen}</span>
              </button>
            </div>
          ) : null}

          {running ? (
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-border bg-surface p-3 text-ink sm:grid-cols-2">
              <div className="space-y-0.5">
                <p className="text-xs font-bold uppercase tracking-wide text-ink-muted">
                  {hi ? 'सड़क सुरक्षा निगरानी' : 'Road watch'}
                </p>
                <p className="text-sm font-bold">
                  {roadState.phase === 'alert'
                    ? hi
                      ? `चेतावनी: ${roadState.nearestRoadName ?? 'मुख्य सड़क'} के पास`
                      : `Alert: on ${roadState.nearestRoadName ?? 'main road'}`
                    : roadState.phase === 'crossing'
                      ? hi
                        ? `सड़क के पास (${roadState.roadDurationSec}s)`
                        : `Near road (${roadState.roadDurationSec}s)`
                      : roadState.nearestRoadName
                        ? hi
                          ? `सुरक्षित (${roadState.nearestRoadName} से ${roadState.nearestRoadDistM ?? 0} मी)`
                          : `Clear (${roadState.nearestRoadDistM ?? 0} m from ${roadState.nearestRoadName})`
                        : hi
                          ? 'मुख्य सड़कों से दूर · निगरानी चालू'
                          : 'Clear of main roads · watching'}
                </p>
              </div>
              <div className="space-y-0.5">
                <p className="text-xs font-bold uppercase tracking-wide text-ink-muted">
                  {hi ? 'बेंच / विश्राम जाँच' : 'Bench rest check'}
                </p>
                <p className="text-sm font-bold">
                  {benchState.phase === 'prompting'
                    ? hi
                      ? 'जाँच: क्या आप बेंच पर हैं?'
                      : 'Prompting: Still on a bench?'
                    : benchState.phase === 'family_nudge'
                      ? hi
                        ? 'कोई उत्तर नहीं · परिवार को सूचना'
                        : 'Unanswered rest check'
                      : benchState.phase === 'resting'
                        ? hi
                          ? 'बेंच विश्राम पुष्टि (ठीक हैं)'
                          : 'Resting confirmed (okay)'
                        : benchState.stationarySec >= 60
                          ? hi
                            ? `एक जगह रुके: ${Math.floor(benchState.stationarySec / 60)} मिनट`
                            : `Paused in spot: ${Math.floor(benchState.stationarySec / 60)} min`
                          : hi
                            ? 'नियमित चल रहे हैं'
                            : 'Walking steadily'}
                </p>
              </div>
            </div>
          ) : null}

          {running ? (
            <div className="flex flex-col gap-2.5 pt-1">
              {walk.mode === 'simulation' && demoIndex < demoSamples.length ? (
                <button className={secondary + ' w-full'} type="button" onClick={stepDemo}>
                  {t.next}
                </button>
              ) : null}
              <button
                className={primary}
                type="button"
                onClick={
                  walk.mode === 'simulation'
                    ? () => {
                        update({ type: 'stop', now: walk.state.startedAt + elapsedMs });
                        setRoadDemoActive(false);
                        setBenchDemoActive(false);
                        setRoadState(startRoadExposure());
                        setBenchState(startBenchCheck());
                      }
                    : finish
                }
              >
                <Square className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{t.end}</span>
              </button>
              <div className="flex flex-wrap items-center justify-end gap-1.5 pt-0.5 text-xs text-ink-muted">
                <span>{hi ? 'डेमो:' : 'Demo:'}</span>
                <button
                  type="button"
                  className="rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-ink-muted hover:bg-surface-subtle hover:text-ink"
                  onClick={simulateRoadWalkAlertNow}
                >
                  {hi ? 'सड़क चेतावनी टेस्ट करें' : 'Test road walk alert'}
                </button>
                <button
                  type="button"
                  className="rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-ink-muted hover:bg-surface-subtle hover:text-ink"
                  onClick={simulateBenchRestPrompt}
                >
                  {hi ? '"बेंच पर रुके?" टेस्ट करें' : 'Test "Still on bench?"'}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {condition !== 'private' ? (
        <p role="status" className="rounded-xl bg-brand-soft px-3.5 py-2.5 text-base font-medium">
          {sharingCopy[condition]}
        </p>
      ) : null}

      {condition === 'sharing' || condition === 'paused' || condition === 'error' ? (
        <button type="button" className={secondary + ' w-full'} onClick={() => void end()}>
          {sharingCopy.stop}
        </button>
      ) : null}

      {audioError ? (
        <p role="status" className="rounded-xl bg-surface-subtle px-3.5 py-2.5 text-sm text-ink-muted">
          {t.audioUnavailable}
        </p>
      ) : null}

      {benchState.phase !== 'moving' ? (
        <div
          role={benchState.phase === 'family_nudge' || benchState.phase === 'prompting' ? 'alert' : 'status'}
          className={`space-y-2.5 rounded-2xl border-2 p-4 ${
            benchState.phase === 'family_nudge'
              ? 'border-consider-border bg-consider-bg text-consider-ink'
              : benchState.phase === 'prompting'
                ? 'border-caution-border bg-caution-bg text-caution-ink'
                : 'border-favourable-border bg-favourable-bg text-favourable-ink'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <Clock3 className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-lg font-bold leading-snug">
                {benchState.phase === 'prompting'
                  ? hi
                    ? 'क्या आप अभी भी बेंच पर आराम कर रहे हैं?'
                    : 'Still on a bench?'
                  : benchState.phase === 'family_nudge'
                    ? hi
                      ? 'विश्राम जाँच का उत्तर नहीं मिला'
                      : 'Unanswered bench rest check'
                    : hi
                      ? 'बेंच विश्राम पुष्टि हो गई — 10 मिनट तक कोई अलर्ट नहीं'
                      : 'Resting on bench confirmed — alerts paused for 10 min'}
              </p>
              <p className="mt-1 text-base leading-relaxed">
                {benchState.phase === 'prompting'
                  ? hi
                    ? `आप लगभग ${Math.max(1, Math.round(benchState.stationarySec / 60))} मिनट से एक ही जगह रुके हैं। अगर आप आराम से बैठे हैं तो नीचे बटन दबाएं।`
                    : `You have stayed in one spot for about ${Math.max(1, Math.round(benchState.stationarySec / 60))} minutes. Tap below if you are resting comfortably.`
                  : benchState.phase === 'family_nudge'
                    ? hi
                      ? '2 मिनट से उत्तर नहीं मिला — साझा परिवार स्क्रीन पर शांत सूचना भेजी गई है। ठीक हैं तो नीचे दबाएं।'
                      : 'No reply after 2 minutes. Paired family sharing shows a calm nudge (call home if needed).'
                    : hi
                      ? 'जैसे ही आप दोबारा चलना शुरू करेंगे, निगरानी अपने आप फिर चालू हो जाएगी।'
                      : 'Walking watch will resume automatically as soon as you start walking again.'}
              </p>
            </div>
          </div>

          {benchState.phase === 'prompting' || benchState.phase === 'family_nudge' ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={primary} onClick={ackBenchOkay}>
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{hi ? 'मैं ठीक हूँ, बस आराम कर रहा हूँ' : 'I’m okay, just resting'}</span>
              </button>
              <button
                type="button"
                className={secondary + ' flex-1'}
                onClick={() => void speakAlertClip('bench_check')}
              >
                <Volume2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{hi ? 'आवाज़ में जाँच सुनें' : 'Hear check-in voice'}</span>
              </button>
              {benchDemoActive && benchState.phase === 'prompting' ? (
                <button
                  type="button"
                  className={secondary}
                  onClick={simulateBenchTimeoutNudge}
                >
                  {hi ? '2 मिनट बिना उत्तर दिखाएँ' : 'Simulate no reply (2m)'}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {(running || roadDemoActive) && (roadState.phase === 'alert' || roadState.phase === 'crossing' || roadDemoActive) ? (
        <div
          role={roadState.phase === 'alert' ? 'alert' : 'status'}
          className={`space-y-2.5 rounded-2xl border-2 p-4 ${
            roadState.phase === 'alert'
              ? 'border-consider-border bg-consider-bg text-consider-ink'
              : roadState.phase === 'crossing'
                ? 'border-caution-border bg-caution-bg text-caution-ink'
                : 'border-favourable-border bg-favourable-bg text-favourable-ink'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-lg font-bold leading-snug">
                {roadState.phase === 'alert'
                  ? roadState.reason === 'prolonged_road'
                    ? hi
                      ? 'आप मुख्य सड़क के किनारे चल रहे हैं — सुरक्षित रास्ते पर जाएं'
                      : 'Walking along a main road — move to a safer park path'
                    : hi
                      ? 'आप मुख्य सड़क के पास काफ़ी देर से हैं — आसपास कोहरा है'
                      : 'Too long on road with fog around — go to a safer place'
                  : roadState.phase === 'crossing'
                    ? hi
                      ? `सड़क के पास हैं (${roadState.roadDurationSec}s) — सावधान रहें`
                      : `Crossing / near road (${roadState.roadDurationSec}s) — stay alert`
                    : hi
                      ? 'सुरक्षित अंदरूनी रास्ता — सड़क से दूर'
                      : 'Safe inner path — clear of road traffic'}
              </p>
              <p className="mt-1 text-base leading-relaxed">
                {roadState.phase === 'alert'
                  ? hi
                    ? `कृपया मुख्य सड़क से हटकर सुरक्षित स्थान पर जाएं${roadState.saferRefugeLabel ? `: ${roadState.saferRefugeLabel}` : ' (पार्क या कॉलोनी के अंदर)'}।`
                    : `Please step off the main road into safety${roadState.saferRefugeLabel ? ` (${roadState.saferRefugeLabel})` : ' (park or inner lane)'}.`
                  : roadState.nearestRoadName
                    ? `${hi ? 'पास की सड़क' : 'Nearest road'}: ${roadState.nearestRoadName} (${roadState.nearestRoadDistM ?? 0} m)`
                    : null}
              </p>
            </div>
          </div>

          {roadState.phase === 'alert' ? (
            <button
              type="button"
              className={secondary + ' w-full'}
              onClick={() =>
                void speakAlertClip(
                  roadState.reason === 'prolonged_road' ? 'road_walk_alert' : 'road_fog_alert',
                )
              }
            >
              <Volume2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{hi ? 'सड़क सुरक्षा चेतावनी सुनें' : 'Hear road safety alert'}</span>
            </button>
          ) : null}

          {roadDemoActive ? (
            <div className="flex flex-wrap gap-2 pt-1">
              {roadDemoIdx < demoRoadFogSamples.length ? (
                <button type="button" className={secondary} onClick={stepRoadDemo}>
                  {hi ? 'अगला सड़क-कोहरा कदम' : 'Next road-in-fog step'}
                </button>
              ) : null}
              <button
                type="button"
                className={secondary}
                onClick={() => {
                  setRoadDemoActive(false);
                  setRoadState(startRoadExposure());
                }}
              >
                {hi ? 'सड़क अभ्यास बंद करें' : 'End road practice'}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {!running ? (
        <div className="border-t border-border pt-3">
          <button
            type="button"
            aria-expanded={toolsOpen}
            aria-controls="walk-advanced-tools"
            onClick={() => setToolsOpen(v => !v)}
            className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl px-2 text-left text-base font-bold text-brand hover:bg-brand-soft"
          >
            <span>{toolsOpen ? elderCopy.toolsToggleHide : elderCopy.toolsToggleShow}</span>
            {toolsOpen ? (
              <ChevronUp className="h-5 w-5 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-5 w-5 shrink-0" aria-hidden="true" />
            )}
          </button>

          {toolsOpen ? (
            <div id="walk-advanced-tools" className="mt-3 space-y-4 rounded-xl bg-canvas p-4">
              <form
                className="space-y-3"
                onSubmit={event => {
                  event.preventDefault();
                  saveZone();
                }}
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <label htmlFor="walk-zone-lat" className="block text-sm font-semibold text-ink">
                    {t.latitude}
                    <input
                      id="walk-zone-lat"
                      name="zoneLatitude"
                      className={inputClass}
                      value={lat}
                      onChange={event => setLat(event.target.value)}
                      type="number"
                      step="any"
                      min="-90"
                      max="90"
                      required
                    />
                  </label>
                  <label htmlFor="walk-zone-lon" className="block text-sm font-semibold text-ink">
                    {t.longitude}
                    <input
                      id="walk-zone-lon"
                      name="zoneLongitude"
                      className={inputClass}
                      value={lon}
                      onChange={event => setLon(event.target.value)}
                      type="number"
                      step="any"
                      min="-180"
                      max="180"
                      required
                    />
                  </label>
                </div>

                <label htmlFor="walk-zone-radius" className="block text-sm font-semibold text-ink">
                  {t.radius}
                  <input
                    id="walk-zone-radius"
                    name="zoneRadius"
                    className={inputClass}
                    value={radius}
                    onChange={event => setRadius(event.target.value)}
                    type="number"
                    min="50"
                    max="2000"
                    required
                  />
                </label>

                <div className="flex flex-wrap gap-2">
                  <button className={secondary} type="submit" disabled={locating}>
                    {t.save}
                  </button>
                  <button
                    className={secondary}
                    type="button"
                    disabled={locating || condition === 'starting' || condition === 'ending'}
                    onClick={() => void start('simulation')}
                  >
                    {t.simulate}
                  </button>
                  <button
                    className={secondary}
                    type="button"
                    onClick={startRoadDemo}
                  >
                    {hi ? 'सड़क + कोहरा अभ्यास' : 'Practice road-in-fog alert'}
                  </button>
                  <button
                    className={secondary}
                    type="button"
                    onClick={simulateBenchRestPrompt}
                  >
                    {hi ? '"बेंच पर रुके?" अभ्यास' : 'Practice bench rest check'}
                  </button>
                </div>
              </form>

              <div className="flex flex-wrap items-center gap-3 border-t border-border pt-3">
                <label
                  htmlFor="walk-speak-reminders"
                  className="inline-flex min-h-12 cursor-pointer items-center gap-2 text-base font-semibold text-ink"
                >
                  <input
                    id="walk-speak-reminders"
                    name="speakReminders"
                    type="checkbox"
                    checked={spoken}
                    onChange={event => setSpoken(event.target.checked)}
                    className="h-5 w-5 accent-brand"
                  />
                  <span>{t.voice}</span>
                </label>
                <button className={secondary} type="button" onClick={speak}>
                  {t.testVoice}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
