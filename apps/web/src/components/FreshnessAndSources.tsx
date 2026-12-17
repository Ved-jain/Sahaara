import { AlertTriangle, Clock } from 'lucide-react';
import type { AdvisoryResult, EnvironmentSnapshot, Language } from '../api/types';
import { translateLimitation, type Translations } from '../i18n/translations';
import {
  formatDateTimeInZone,
  formatSourceAgeMinutes,
  formatTimeZoneShort,
  isSourceFresh,
} from '../utils/format';

interface FreshnessAndSourcesProps {
  snapshot: EnvironmentSnapshot;
  advisory: AdvisoryResult;
  timeZone: string;
  language: Language;
  t: Translations;
  nowMs: number;
}

function SourceStatusRow({
  label,
  timestamp,
  timeZone,
  language,
  t,
  nowMs,
  mode,
}: {
  label: string;
  timestamp: string | null;
  timeZone: string;
  language: Language;
  t: Translations;
  nowMs: number;
  mode: EnvironmentSnapshot['mode'];
}) {
  const fresh = isSourceFresh(timestamp, nowMs, mode);
  const ageMin = formatSourceAgeMinutes(timestamp, nowMs);

  let statusText = t.unavailableStatus;
  let badgeClass = 'bg-uncertain-bg text-uncertain-ink';
  if (timestamp) {
    if (fresh) {
      statusText = t.freshStatus;
      badgeClass = 'bg-favourable-bg text-favourable-ink';
    } else {
      statusText = t.staleStatus;
      badgeClass = 'bg-caution-bg text-caution-ink';
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-canvas px-3.5 py-2.5">
      <div>
        <p className="text-sm font-medium text-ink-muted">{label}</p>
        <p className="tabular-nums text-base font-semibold text-ink">
          {timestamp
            ? `${formatDateTimeInZone(timestamp, timeZone, language)} (${
                ageMin === 0 ? t.justNow : t.minutesAgo(ageMin ?? 0)
              })`
            : t.unavailableStatus}
        </p>
      </div>
      <span className={`rounded-lg px-2.5 py-1 text-sm font-semibold ${badgeClass}`}>
        {statusText}
      </span>
    </div>
  );
}

export function FreshnessAndSources({
  snapshot,
  advisory,
  timeZone,
  language,
  t,
  nowMs,
}: FreshnessAndSourcesProps) {
  const weatherStale =
    snapshot.weatherFetchedAt !== null &&
    !isSourceFresh(snapshot.weatherFetchedAt, nowMs, snapshot.mode);
  const airStale =
    snapshot.airFetchedAt !== null && !isSourceFresh(snapshot.airFetchedAt, nowMs, snapshot.mode);
  const partialSource =
    (snapshot.weatherFetchedAt === null) !== (snapshot.airFetchedAt === null);

  return (
    <section
      aria-label={t.freshnessHeading}
      className="rounded-2xl border border-border bg-surface p-5"
    >
      <div className="flex items-center gap-2">
        <Clock className="h-5 w-5 text-brand" aria-hidden="true" />
        <h2 className="text-lg font-bold text-ink">{t.freshnessHeading}</h2>
      </div>

      {weatherStale || airStale ? (
        <div
          role="status"
          className="mt-3 flex items-start gap-2.5 rounded-xl border border-caution-border bg-caution-bg px-3.5 py-2.5 text-base font-medium text-caution-ink"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{t.staleWarningBanner}</span>
        </div>
      ) : null}

      {partialSource ? (
        <div
          role="status"
          className="mt-3 flex items-start gap-2.5 rounded-xl border border-uncertain-border bg-uncertain-bg px-3.5 py-2.5 text-base font-medium text-uncertain-ink"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{t.partialSourceBanner}</span>
        </div>
      ) : null}

      <div className="mt-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-canvas px-3.5 py-2.5">
          <div>
            <p className="text-sm font-medium text-ink-muted">{t.forecastHourLabel}</p>
            <p className="tabular-nums text-base font-semibold text-ink">
              {formatDateTimeInZone(advisory.validAt, timeZone, language)}{' '}
              <span className="text-sm font-normal text-ink-muted">
                ({formatTimeZoneShort(advisory.validAt, timeZone, language)})
              </span>
            </p>
          </div>
          <span className="rounded-lg bg-brand-soft px-2.5 py-1 text-sm font-semibold text-brand">
            {t.modes[snapshot.mode]}
          </span>
        </div>

        <SourceStatusRow
          label={t.weatherSourceLabel}
          timestamp={snapshot.weatherFetchedAt}
          timeZone={timeZone}
          language={language}
          t={t}
          nowMs={nowMs}
          mode={snapshot.mode}
        />

        <SourceStatusRow
          label={t.airSourceLabel}
          timestamp={snapshot.airFetchedAt}
          timeZone={timeZone}
          language={language}
          t={t}
          nowMs={nowMs}
          mode={snapshot.mode}
        />
      </div>

      {snapshot.sources.length > 0 || snapshot.limitations.length > 0 ? (
        <div className="mt-4 space-y-3 border-t border-border pt-4 text-sm text-ink-muted">
          {snapshot.sources.length > 0 ? (
            <div>
              <h3 className="font-bold text-ink">{t.sourcesHeading}</h3>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {snapshot.sources.map(source => (
                  <li key={source}>{source}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {snapshot.limitations.length > 0 ? (
            <div>
              <h3 className="font-bold text-ink">{t.limitationsHeading}</h3>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {snapshot.limitations.map(limitation => (
                  <li key={limitation}>{translateLimitation(limitation, language)}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
