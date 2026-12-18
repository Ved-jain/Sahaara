import { useCallback, useEffect, useRef, useState } from 'react';
import type { SahaaraApiClient } from '../api/client';
import { ApiClientError } from '../api/client';
import type { WalkZone } from '../../../../packages/core/src/geofence';
import type { WalkEvent } from './useForegroundWalk';

type Sharing = { id: string; sequence: number; lastSent: number; accepting: boolean; pending?: AbortController };

export function useSharedWalk(client?: SahaaraApiClient) {
  const ref = useRef<Sharing | null>(null);
  const mounted = useRef(false);
  const [condition, setCondition] = useState<'private' | 'starting' | 'sharing' | 'paused' | 'ending' | 'error'>('private');

  const end = useCallback(async () => {
    const sharing = ref.current;
    if (!client || !sharing) return;
    sharing.accepting = false;
    sharing.pending?.abort();
    sharing.pending = undefined;
    setCondition('ending');
    try {
      await client.familyRequest(`/walks/${sharing.id}/end`, {});
      if (ref.current === sharing) {
        ref.current = null;
        setCondition('private');
      }
    } catch (error) {
      if (ref.current !== sharing) return;
      if (error instanceof ApiClientError && error.status === 404) {
        ref.current = null;
        setCondition('private');
      } else setCondition('error');
    }
  }, [client]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; void end(); };
  }, [end]);

  async function start(linkId: string, zone: WalkZone) {
    if (!client || ref.current || condition === 'starting') return false;
    setCondition('starting');
    try {
      const { id } = await client.familyRequest<{ id: string }>('/walks', { mode: 'live', linkId, zone });
      if (!mounted.current) {
        void client.familyRequest(`/walks/${id}/end`, {}).catch(() => undefined);
        return false;
      }
      ref.current = { id, sequence: 0, lastSent: 0, accepting: true };
      setCondition('sharing');
      return true;
    } catch {
      setCondition('error');
      return false;
    }
  }

  const send = useCallback((event: WalkEvent) => {
    const sharing = ref.current;
    if (!client || !sharing || !sharing.accepting) return;
    if (event.type === 'stop') {
      void end();
      return;
    }
    if (event.type === 'pause') {
      sharing.pending?.abort();
      sharing.pending = undefined;
      setCondition('paused');
      void client.familyRequest(`/walks/${sharing.id}/pause`, {}).catch(() => undefined);
      return;
    }
    if (event.type !== 'sample' || event.now - sharing.lastSent < 5000 || sharing.pending) return;
    if (!navigator.onLine) {
      setCondition('paused');
      return;
    }
    const controller = new AbortController();
    sharing.pending = controller;
    sharing.lastSent = event.now;
    void client.sendWalkFix(`/walks/${sharing.id}/samples`, { ...event.fix, sequence: sharing.sequence++ },
      AbortSignal.any([controller.signal, AbortSignal.timeout(8_000)])).then(() => {
      if (ref.current === sharing && !controller.signal.aborted) setCondition('sharing');
    }).catch(error => {
      if (ref.current !== sharing || controller.signal.aborted) return;
      if (error instanceof ApiClientError && [401, 403, 404].includes(error.status)) {
        ref.current = null;
        setCondition('private');
      } else setCondition('paused');
    }).finally(() => {
      if (sharing.pending === controller) sharing.pending = undefined;
    });
  }, [client, end]);

  return { condition, start, send, end };
}
