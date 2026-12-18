import { useState } from 'react';
import type { HistoricalReplay } from '../../../../packages/core/src/index';
import type { SahaaraApiClient } from '../api/client';
import type { Language } from '../api/types';

export function HistoricalReplayPanel({ client, language }: { client: SahaaraApiClient; language: Language }) {
  const hi = language === 'hi';
  const [data, setData] = useState<HistoricalReplay | null>(null);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function open() {
    setLoading(true);
    setFailed(false);
    try {
      const replay = await client.familyRequest<HistoricalReplay>('/replay/2025-12-24');
      if (replay.mode !== 'historical_replay' || replay.observations.length === 0) throw new Error('No historical observations');
      setIndex(0);
      setData(replay);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }
  const item = data?.observations[index];
  const time = new Intl.DateTimeFormat(hi ? 'hi-IN' : 'en-IN', {
    timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short',
  });
  const button = 'min-h-12 rounded-xl border border-border px-4 py-2 font-bold disabled:opacity-50';
  return (
    <section aria-labelledby="history-label" className="space-y-3 rounded-2xl border border-border bg-surface p-5">
      <h2 id="history-label" className="text-xl font-bold">{hi ? 'पुराने मौसम का रीप्ले' : 'Historical weather replay'}</h2>
      {!data && <button className={button} type="button" disabled={loading} onClick={() => void open()}>
        {hi ? 'दिल्ली हवाई अड्डे के पुराने रिकॉर्ड देखें' : 'Open archived Delhi airport observations'}
      </button>}
      {failed && <p role="alert">{hi ? 'पुराने रिकॉर्ड उपलब्ध नहीं हैं।' : 'Historical observations are unavailable.'}</p>}
      {data && item && (
        <>
          <p>{hi ? 'पुराना रिकॉर्ड · दिल्ली हवाई अड्डा' : 'Archive · Delhi airport'} ({data.station})</p>
          <p>{hi ? 'ये हवाई अड्डे की पुरानी रीडिंग हैं। AQI उपलब्ध नहीं है।' :
            'These are archived airport observations. AQI is unavailable.'}</p>
          <div aria-live="polite" className="rounded-xl bg-surface-subtle p-4">
            <p className="font-bold">{time.format(Date.parse(item.at))} IST</p>
            <p>{hi ? 'दृश्यता' : 'Visibility'}: {item.visibilityM === null ? '—' : `${item.visibilityM} m`}</p>
            <p>{hi ? 'तापमान' : 'Temperature'}: {item.temperatureC === null ? '—' : `${item.temperatureC} °C`}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={button} disabled={index === 0} type="button" onClick={() => setIndex(value => value - 1)}>{hi ? 'पिछली रीडिंग' : 'Previous observation'}</button>
            <button className={button} disabled={index >= data.observations.length - 1} type="button" onClick={() => setIndex(value => value + 1)}>{hi ? 'अगली रीडिंग' : 'Next observation'}</button>
            <button className={button} type="button" onClick={() => setData(null)}>{hi ? 'रीप्ले बंद करें' : 'Close replay'}</button>
          </div>
          <a className="inline-flex min-h-12 items-center underline" href={data.sourceUrl} rel="noreferrer" target="_blank">{data.source}</a>
        </>
      )}
    </section>
  );
}
