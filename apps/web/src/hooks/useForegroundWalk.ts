import { useEffect, useState } from 'react';
import { updateWalk } from '../../../../packages/core/src/geofence';
import type { WalkState, WalkZone } from '../../../../packages/core/src/geofence';

type TrackingIssue = 'unsupported' | 'denied' | 'unavailable' | null;

export function useForegroundWalk(zone: WalkZone | null, finish: () => void, update: (event: Parameters<typeof updateWalk>[2]) => void) {
  const [issue, setIssue] = useState<TrackingIssue>(null);
  const [awake, setAwake] = useState(false);

  useEffect(() => {
    if (!zone) return;
    setIssue(null);
    const gps = navigator.geolocation;
    if (!gps || !window.isSecureContext) {
      setIssue('unsupported');
      finish();
      return;
    }

    let disposed = false;
    let foreground = false;
    let generation = 0;
    let watch: number | undefined;
    let wake: WakeLockSentinel | null = null;
    let permission: PermissionStatus | undefined;

    function stopTracking() {
      foreground = false;
      generation++;
      if (watch !== undefined) gps.clearWatch(watch);
      watch = undefined;
      void wake?.release().catch(() => undefined);
      wake = null;
      setAwake(false);
    }

    function permissionChanged() {
      if (permission?.state !== 'denied') return;
      setIssue('denied');
      stopTracking();
      finish();
    }

    function resume() {
      if (disposed || foreground || document.hidden || permission?.state === 'denied') return;
      foreground = true;
      const watching = ++generation;
      watch = gps.watchPosition(position => {
        if (disposed || watching !== generation || document.hidden) return;
        setIssue(null);
        update({ type: 'sample', now: Date.now(), fix: {
          lat: position.coords.latitude, lon: position.coords.longitude,
          accuracyM: position.coords.accuracy, at: position.timestamp,
        } });
      }, error => {
        if (disposed || watching !== generation || document.hidden) return;
        if (error.code === 1) {
          setIssue('denied');
          stopTracking();
          finish();
        } else {
          setIssue('unavailable');
          update({ type: 'pause', now: Date.now() });
        }
      }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 });

      void navigator.wakeLock?.request('screen').then(lock => {
        if (disposed || watching !== generation || document.hidden) {
          void lock.release().catch(() => undefined);
          return;
        }
        wake = lock;
        setAwake(true);
        lock.addEventListener('release', () => {
          if (wake !== lock) return;
          wake = null;
          setAwake(false);
        }, { once: true });
      }).catch(() => undefined);
    }

    function pause() {
      stopTracking();
      update({ type: 'pause', now: Date.now() });
    }

    function visibility() {
      if (document.hidden) pause();
      else resume();
    }

    void navigator.permissions?.query({ name: 'geolocation' }).then(result => {
      if (disposed) return;
      permission = result;
      permission.addEventListener('change', permissionChanged);
      permissionChanged();
    }).catch(() => undefined);

    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', pause);
    window.addEventListener('pageshow', resume);
    visibility();
    return () => {
      disposed = true;
      stopTracking();
      permission?.removeEventListener('change', permissionChanged);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', pause);
      window.removeEventListener('pageshow', resume);
    };
  }, [zone, finish, update]);

  return { issue, awake };
}

export type WalkEvent = Parameters<typeof updateWalk>[2];
export type RunningWalk = { zone: WalkZone; mode: 'real' | 'simulation'; state: WalkState };
