import { useState } from 'react';
import type { HistoricalReplay } from '../../../../packages/core/src/index';
import type { SahaaraApiClient } from '../api/client';
import type { Language } from '../api/types';

function translateArchiveSource(source: string, hi: boolean): string {
  if (!hi) return source;
  if (source === 'Iowa Environmental Mesonet airport observations') {
    return 'आयोवा एनवायर्नमेंटल मेसोनेट हवाई अड्डा रिकॉर्ड';
  }
  return source;
}

function fogMeaningForReplay(visibilityM: number | null, hi: boolean): string | null {
  if (visibilityM === null) return null;
  if (visibilityM < 500) {
    return hi ? 'घना कोहरा (500 मी से कम दृश्यता)' : 'Dense winter fog (below 500 m)';
  }
  if (visibilityM < 1000) {
    return hi ? 'हल्की धुंध (500–999 मी)' : 'Misty visibility (500–999 m)';
  }
  return hi ? 'साफ़ दृश्यता (1,000 मी+)' : 'Clear visibility (1,000 m+)';
}

export function HistoricalReplayPanel({
  client,
  language,
}: {
  client: SahaaraApiClient;
  language: Language;
}) {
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
      if (replay.mode !== 'historical_replay' || replay.observations.length === 0) {
        throw new Error('No historical observations');
      }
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
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const button =
    'min-h-12 rounded-xl border border-border bg-surface px-4 py-2 text-base font-bold text-ink hover:bg-surface-subtle disabled:opacity-50';
  const fogNote = item ? fogMeaningForReplay(item.visibilityM, hi) : null;

  return (
    <section
      aria-labelledby="history-label"
      className="space-y-3 rounded-2xl border border-border bg-surface p-5"
    >
      <div className="space-y-1">
        <h2 id="history-label" className="text-lg font-bold text-ink">
          {hi ? 'पुराने कोहरे का रिकॉर्ड (24 दिसम्बर 2025)' : 'Historical weather replay'}
        </h2>
        <p className="text-sm text-ink-muted">
          {hi
            ? 'दिल्ली में सर्दियों के असली कोहरे को समझने के लिए पुराना उदाहरण देखें।'
            : 'Step through real Delhi winter fog observations from December 24, 2025.'}
        </p>
      </div>

      {!data ? (
        <button className={button} type="button" disabled={loading} onClick={() => void open()}>
          {hi ? 'दिल्ली हवाई अड्डे के पुराने रिकॉर्ड देखें' : 'Open archived Delhi airport observations'}
        </button>
      ) : null}

      {failed ? (
        <p role="alert" className="text-base text-consider-ink">
          {hi ? 'पुराने रिकॉर्ड उपलब्ध नहीं हैं।' : 'Historical observations are unavailable.'}
        </p>
      ) : null}

      {data && item ? (
        <>
          <p className="text-sm font-semibold text-ink-muted">
            {hi ? 'पुराना रिकॉर्ड · दिल्ली हवाई अड्डा' : 'Archive · Delhi airport'} ({data.station})
          </p>
          <p className="text-sm text-ink-muted">
            {hi
              ? 'ये हवाई अड्डे की पुरानी रीडिंग हैं। AQI उपलब्ध नहीं है।'
              : 'These are archived airport observations. AQI is unavailable.'}
          </p>
          <div aria-live="polite" className="space-y-1 rounded-xl bg-canvas p-4">
            <p className="tabular-nums text-base font-bold text-ink">
              {time.format(Date.parse(item.at))} IST
            </p>
            <p className="tabular-nums text-base font-semibold text-ink">
              {hi ? 'दृश्यता' : 'Visibility'}:{' '}
              {item.visibilityM === null ? '—' : `${item.visibilityM} m`}
            </p>
            {fogNote ? <p className="text-sm font-medium text-ink-muted">{fogNote}</p> : null}
            <p className="tabular-nums text-base font-semibold text-ink">
              {hi ? 'तापमान' : 'Temperature'}:{' '}
              {item.temperatureC === null ? '—' : `${item.temperatureC} °C`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              className={button}
              disabled={index === 0}
              type="button"
              onClick={() => setIndex(value => value - 1)}
            >
              {hi ? 'पिछली रीडिंग' : 'Previous observation'}
            </button>
            <button
              className={button}
              disabled={index >= data.observations.length - 1}
              type="button"
              onClick={() => setIndex(value => value + 1)}
            >
              {hi ? 'अगली रीडिंग' : 'Next observation'}
            </button>
            <button className={button} type="button" onClick={() => setData(null)}>
              {hi ? 'रीप्ले बंद करें' : 'Close replay'}
            </button>
          </div>
          <a
            className="inline-flex min-h-12 items-center text-sm font-medium text-brand underline underline-offset-4"
            href={data.sourceUrl}
            rel="noreferrer"
            target="_blank"
          >
            {translateArchiveSource(data.source, hi)}
          </a>
        </>
      ) : null}
    </section>
  );
}
