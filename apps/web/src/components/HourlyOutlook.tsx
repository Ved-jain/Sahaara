import type {
  AdvisoryStatus,
  ComfortRange,
  HourlyReading,
  Language,
  WindowResult,
} from '../api/types';
import type { Translations } from '../i18n/translations';
import { formatNumber, formatTimeInZone, formatVisibility, hasNumericValue } from '../utils/format';

interface HourlyOutlookProps {
  hours: HourlyReading[];
  validAt: string;
  windowResult: WindowResult;
  comfort: ComfortRange | null;
  weatherFresh: boolean;
  airFresh: boolean;
  timeZone: string;
  language: Language;
  t: Translations;
}

function classifyHour(
  hour: HourlyReading,
  comfort: ComfortRange | null,
  weatherFresh: boolean,
  airFresh: boolean,
): AdvisoryStatus {
  const vis = hour.visibilityM;
  const aqi = hour.usAqi;
  const visAdverse = weatherFresh && hasNumericValue(vis) && vis >= 0 && vis < 500;
  const aqiAdverse = airFresh && hasNumericValue(aqi) && aqi >= 0 && aqi > 100;
  if (visAdverse || aqiAdverse) return 'consider_later';

  const visMissing = !weatherFresh || !hasNumericValue(vis) || vis < 0;
  const aqiMissing = !airFresh || !hasNumericValue(aqi) || aqi < 0;
  if (visMissing || aqiMissing) return 'uncertain';

  const visCaution = vis < 1000;
  const aqiCaution = aqi > 50;
  const tempCaution =
    comfort !== null &&
    hasNumericValue(hour.temperatureC) &&
    (hour.temperatureC < comfort.minC || hour.temperatureC > comfort.maxC);
  if (visCaution || aqiCaution || tempCaution) return 'caution';

  return 'favourable';
}

const BADGE_CLASSES: Record<AdvisoryStatus, string> = {
  favourable: 'bg-favourable-bg text-favourable-ink border-favourable-border',
  caution: 'bg-caution-bg text-caution-ink border-caution-border',
  consider_later: 'bg-consider-bg text-consider-ink border-consider-border',
  uncertain: 'bg-uncertain-bg text-uncertain-ink border-uncertain-border',
};

export function HourlyOutlook({
  hours,
  validAt,
  windowResult,
  comfort,
  weatherFresh,
  airFresh,
  timeZone,
  language,
  t,
}: HourlyOutlookProps) {
  const currentMs = Date.parse(validAt);
  const upcoming = hours
    .filter(item => {
      const ms = Date.parse(item.validAt);
      return Number.isFinite(ms) && (!Number.isFinite(currentMs) || ms > currentMs);
    })
    .slice(0, 6);

  if (upcoming.length === 0) return null;

  const winStartMs = windowResult.status === 'FOUND' ? Date.parse(windowResult.start) : null;
  const winEndMs = windowResult.status === 'FOUND' ? Date.parse(windowResult.end) : null;

  return (
    <section aria-label={t.outlookTitle} className="rounded-2xl border border-border bg-surface p-5">
      <div>
        <h2 className="text-lg font-bold text-ink">{t.outlookTitle}</h2>
        <p className="text-sm text-ink-muted">{t.outlookSubtitle}</p>
      </div>

      <ul className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {upcoming.map(hour => {
          const ms = Date.parse(hour.validAt);
          const status = classifyHour(hour, comfort, weatherFresh, airFresh);
          const inSuggestedWindow =
            winStartMs !== null &&
            winEndMs !== null &&
            Number.isFinite(ms) &&
            ms >= winStartMs &&
            ms < winEndMs;
          const tempText = hasNumericValue(hour.temperatureC)
            ? `${formatNumber(hour.temperatureC, 0)} °C`
            : '—';
          const visText = formatVisibility(hour.visibilityM, language).primary;
          const aqiText =
            hasNumericValue(hour.usAqi) && hour.usAqi >= 0
              ? `${formatNumber(Math.round(hour.usAqi))} AQI`
              : null;

          return (
            <li
              key={hour.validAt}
              className={`rounded-xl border p-3 ${
                inSuggestedWindow
                  ? 'border-2 border-favourable-badge bg-favourable-bg/50'
                  : 'border-border bg-canvas'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="tabular-nums text-base font-bold text-ink">
                  {formatTimeInZone(hour.validAt, timeZone, language)}
                </span>
                {inSuggestedWindow ? (
                  <span className="rounded-md bg-favourable-badge px-1.5 py-0.5 text-[11px] font-bold text-white">
                    {t.outlookSuggestedTag}
                  </span>
                ) : null}
              </div>

              <p className="tabular-nums mt-1 text-lg font-bold text-ink">{tempText}</p>

              <p className="mt-1 truncate text-xs font-medium text-ink-muted">
                {visText}
                {aqiText ? ` · ${aqiText}` : ''}
              </p>

              <span
                className={`mt-2 inline-block rounded-lg border px-2 py-0.5 text-xs font-semibold ${
                  hour.daylight === false && status === 'favourable'
                    ? 'border-uncertain-border bg-uncertain-bg text-uncertain-ink'
                    : BADGE_CLASSES[status]
                }`}
              >
                {hour.daylight === false && status === 'favourable'
                  ? t.outlookDaylightOff
                  : t.outlookStatusLabels[status]}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
