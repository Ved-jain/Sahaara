import { useCallback, useEffect, useRef, useState } from 'react';
import { startWalk, updateWalk, validZone } from '../../../../packages/core/src/geofence';
import type { WalkZone } from '../../../../packages/core/src/geofence';
import type { Language } from '../api/types';
import { useForegroundWalk } from '../hooks/useForegroundWalk';
import type { RunningWalk, WalkEvent } from '../hooks/useForegroundWalk';
import { departureText, walkCopy } from './walkCopy';
import { useSharedWalk } from '../hooks/useSharedWalk';
import type { SahaaraApiClient } from '../api/client';
import type { FamilyLink } from './FamilyPanel';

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

const inputClass = 'min-h-12 w-full rounded-xl border border-border bg-canvas px-3 text-base';
const secondary = 'min-h-12 rounded-xl border border-border bg-surface px-4 py-2 font-bold text-ink';
const primary = 'min-h-12 rounded-xl bg-brand px-4 py-2 font-bold text-white disabled:opacity-50';

function loadZone(): WalkZone | null {
  try {
    const zone = JSON.parse(localStorage.getItem(zoneKey) ?? 'null') as WalkZone | null;
    return zone && validZone(zone) ? zone : null;
  } catch {
    return null;
  }
}

export function WalkingZone({ language, client, familyLinks = [] }: {
  language: Language; client?: SahaaraApiClient; familyLinks?: FamilyLink[];
}) {
  const t = walkCopy[language];
  const [linkId, setLinkId] = useState('');
  const { condition, start: startSharing, send, end } = useSharedWalk(client);
  const activeLinks = familyLinks.filter(link => link.state === 'active');
  const selectedLink = activeLinks.find(link => link.id === linkId);
  const sharingCopy = language === 'hi' ? {
    label: 'इस सैर की स्थिति साझा करें', private: 'निजी सैर', note: 'साझा सैर की GPS जानकारी सर्वर पर जाँची जाती है। परिवार को केवल सैर की स्थिति और अनुमत सूचनाएँ दिखती हैं।',
    starting: 'साझाकरण शुरू हो रहा है…', sharing: 'परिवार के साथ साझा हो रहा है',
    paused: 'साझाकरण रुका है', ending: 'साझाकरण बंद हो रहा है…',
    error: 'साझाकरण की पुष्टि नहीं हुई। दोबारा बंद करने की कोशिश करें।', stop: 'साझाकरण बंद करें',
  } : {
    label: 'Share this walk’s status', private: 'Private walk', note: 'For a shared walk, the server checks GPS fixes in memory. Your family sees status and permitted alerts.',
    starting: 'Starting sharing…', sharing: 'Sharing with family', paused: 'Sharing paused',
    ending: 'Ending sharing…', error: 'Sharing could not be confirmed. You can retry stopping it.', stop: 'Stop sharing',
  };
  const [zone, setZone] = useState(loadZone);
  const [lat, setLat] = useState(zone ? String(zone.lat) : '');
  const [lon, setLon] = useState(zone ? String(zone.lon) : '');
  const [radius, setRadius] = useState(String(zone?.radiusM ?? 150));
  const [formNotice, setFormNotice] = useState<'saved' | 'invalid' | 'permission' | 'unavailable' | 'unsupported' | 'sessionOnly' | null>(null);
  const [locating, setLocating] = useState(false);
  const [walk, setWalk] = useState<RunningWalk | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [demoIndex, setDemoIndex] = useState(0);
  const [spoken, setSpoken] = useState(true);
  const [audioError, setAudioError] = useState(false);
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const announced = useRef(0);
  const running = Boolean(walk && walk.state.status !== 'STOPPED');

  const update = useCallback((event: WalkEvent) => {
    setWalk(current => {
      if (!current) return current;
      const state = updateWalk(current.state, current.zone, event);
      return state === current.state ? current : { ...current, state };
    });
  }, []);

  const updateLive = useCallback((event: WalkEvent) => {
    send(event);
    update(event);
  }, [send, update]);
  const finish = useCallback(() => updateLive({ type: 'stop', now: Date.now() }), [updateLive]);
  const { issue, awake } = useForegroundWalk(running && walk?.mode === 'real' ? walk.zone : null, finish, updateLive);

  useEffect(() => {
    if (!running || walk?.mode !== 'real') return;
    const { startedAt } = walk.state;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setElapsedMs(now - startedAt);
      update({ type: 'tick', now });
      if (now - startedAt >= 2 * 60 * 60_000) void end();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, walk?.mode, walk?.state.startedAt, update, end]);

  const speak = useCallback(() => {
    const speech = window.speechSynthesis;
    const voice = speech?.getVoices().find(voice => voice.lang.toLowerCase().split('-')[0] === language && voice.localService);
    if (!voice || typeof SpeechSynthesisUtterance === 'undefined') {
      setAudioError(true);
      return;
    }
    if (utterance.current) speech.cancel();
    const line = new SpeechSynthesisUtterance(departureText[language]);
    utterance.current = line;
    line.voice = voice;
    line.lang = voice.lang;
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
  }, [language]);

  useEffect(() => {
    const count = walk?.state.reminders ?? 0;
    if (!running || count <= announced.current) return;
    announced.current = count;
    if (spoken) speak();
  }, [walk?.state.reminders, running, spoken, speak]);

  useEffect(() => {
    function silence() {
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

  function saveZone() {
    const candidate = { lat: Number(lat), lon: Number(lon), radiusM: Number(radius) };
    if (!lat.trim() || !lon.trim() || !validZone(candidate)) {
      setFormNotice('invalid');
      return;
    }
    setZone(candidate);
    try {
      localStorage.setItem(zoneKey, JSON.stringify(candidate));
      setFormNotice('saved');
    } catch {
      setFormNotice('sessionOnly');
    }
  }

  function locate() {
    if (!navigator.geolocation || !window.isSecureContext) {
      setFormNotice('unsupported');
      return;
    }
    setFormNotice(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(position => {
      setLat(position.coords.latitude.toFixed(6));
      setLon(position.coords.longitude.toFixed(6));
      setLocating(false);
    }, error => {
      setFormNotice(error.code === 1 ? 'permission' : 'unavailable');
      setLocating(false);
    }, { maximumAge: 0, timeout: 15_000 });
  }

  async function start(mode: RunningWalk['mode']) {
    const activeZone = mode === 'simulation' ? demoZone : zone;
    if (!activeZone) return;
    if (mode === 'real' && selectedLink && !await startSharing(selectedLink.id, activeZone)) return;
    setLinkId('');
    announced.current = 0;
    window.speechSynthesis?.getVoices();
    setFormNotice(null);
    setAudioError(false);
    setElapsedMs(0);
    setDemoIndex(0);
    setWalk({ zone: activeZone, mode, state: startWalk(Date.now()) });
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
    update({ type: 'sample', now: at, fix: {
      lat: demoZone.lat + sample.metres / 111_195, lon: demoZone.lon,
      accuracyM: sample.accuracyM, at,
    } });
    setDemoIndex(index => index + 1);
  }

  const state = walk?.state;
  const realIssue = walk?.mode === 'real' ? issue : null;
  const notice = formNotice === 'sessionOnly'
    ? (language === 'hi' ? 'क्षेत्र इस पेज के लिए सहेजा गया है।' : 'Zone saved for this page.')
    : formNotice ? t[formNotice] : null;
  const mins = Math.floor(elapsedMs / 60_000);
  const seconds = Math.floor(elapsedMs / 1000) % 60;

  return (
    <section aria-labelledby="walking-zone" className="space-y-4 rounded-2xl border border-border bg-surface p-5">
      <h2 id="walking-zone" className="text-xl font-bold">{t.heading}</h2>
      {!running && (
        <>
          <p>{t.setup}</p>
          <form className="space-y-3" onSubmit={event => { event.preventDefault(); saveZone(); }}>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="font-semibold">{t.latitude}<input className={inputClass} value={lat}
                onChange={event => setLat(event.target.value)} type="number" step="any" min="-90" max="90" required /></label>
              <label className="font-semibold">{t.longitude}<input className={inputClass} value={lon}
                onChange={event => setLon(event.target.value)} type="number" step="any" min="-180" max="180" required /></label>
            </div>
            <label className="block font-semibold">{t.radius}<input className={inputClass} value={radius}
              onChange={event => setRadius(event.target.value)} type="number" min="50" max="2000" required /></label>
            <div className="flex flex-wrap gap-2">
              <button className={secondary} type="button" onClick={locate} disabled={locating}>{locating ? t.locating : t.current}</button>
              <button className={secondary} type="submit" disabled={locating}>{t.save}</button>
            </div>
          </form>
          {notice && <p role="status">{notice}</p>}
          <p>{selectedLink ? sharingCopy.note : t.localOnly}</p>
          {activeLinks.length > 0 && (
            <label className="block font-semibold">{sharingCopy.label}
              <select className={inputClass} value={selectedLink?.id ?? ''} onChange={event => setLinkId(event.target.value)}>
                <option value="">{sharingCopy.private}</option>
                {activeLinks.map(link => <option key={link.id} value={link.id}>{link.id.slice(0, 8)}</option>)}
              </select>
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <button className={primary} type="button" disabled={!zone || locating || condition === 'starting' || condition === 'ending'} onClick={() => void start('real')}>{t.start}</button>
            <button className={secondary} type="button" disabled={locating || condition === 'starting' || condition === 'ending'} onClick={() => void start('simulation')}>{t.simulate}</button>
          </div>
        </>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex min-h-12 items-center gap-2 font-semibold">
          <input type="checkbox" checked={spoken} onChange={event => setSpoken(event.target.checked)} />{t.voice}
        </label>
        <button className={secondary} type="button" onClick={speak}>{t.testVoice}</button>
      </div>
      {walk && state && (
        <div className="space-y-3 rounded-xl bg-surface-subtle p-4">
          <p className="font-bold">{walk.mode === 'simulation' ? t.demo : t.live}</p>
          {walk.mode === 'simulation' && <p>{t.demoHint}</p>}
          <div aria-live="polite">
            <p className="text-xl font-bold">{t.status[state.status]}</p>
            {state.reason && t.reason[state.reason] && running && <p>{t.reason[state.reason]}</p>}
            {realIssue && <p>{t[realIssue === 'denied' ? 'permission' : realIssue]}</p>}
          </div>
          <p>{t.elapsed} {mins}:{String(seconds).padStart(2, '0')} · {t.reminders} {state.reminders}</p>
          {running && walk.mode === 'real' && <p>{awake ? t.awake : t.awakeOff}</p>}
          {running && state.lastFix && (
            <p>{t.update} {walk.mode === 'simulation'
              ? `+${Math.round((state.lastFix.at - state.startedAt) / 1000)}s`
              : new Date(state.lastFix.at).toLocaleTimeString(language === 'hi' ? 'hi-IN' : 'en-IN')} · {t.distance} {Math.round(state.lastFix.distanceM)} m · {t.accuracy} ±{Math.round(state.lastFix.accuracyM)} m</p>
          )}
          {running && state.status === 'OUTSIDE' && state.reason !== 'boundary' && (
            <div>
              <p role="status">{departureText[language]}</p>
              <button className={secondary} type="button" onClick={speak}>{t.listen}</button>
            </div>
          )}
          {running && (
            <div className="flex flex-wrap gap-2">
              {walk.mode === 'simulation' && demoIndex < demoSamples.length && (
                <button className={secondary} type="button" onClick={stepDemo}>{t.next}</button>
              )}
              <button className={primary} type="button" onClick={walk.mode === 'simulation'
                ? () => update({ type: 'stop', now: walk.state.startedAt + elapsedMs })
                : finish}>{t.end}</button>
            </div>
          )}
        </div>
      )}
      {condition !== 'private' && <p role="status">{sharingCopy[condition]}</p>}
      {(condition === 'sharing' || condition === 'paused' || condition === 'error') &&
        <button type="button" className={secondary} onClick={() => void end()}>{sharingCopy.stop}</button>}
      {audioError && <p role="status">{t.audioUnavailable}</p>}
    </section>
  );
}
