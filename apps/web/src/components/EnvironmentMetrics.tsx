import {
  AlertTriangle,
  Droplets,
  Eye,
  HelpCircle,
  Info,
  OctagonAlert,
  Thermometer,
  Wind,
} from 'lucide-react';
import { compareAqiToBaseline, type AirBaseline } from '../api/baseline';
import type { AdvisoryResult, ComfortRange, HourlyReading, Language, Reason } from '../api/types';
import { describeReason, type Translations } from '../i18n/translations';
import {
  formatNumber,
  formatVisibility,
  getWmoCondition,
  hasNumericValue,
} from '../utils/format';

interface EnvironmentMetricsProps {
  current: HourlyReading | null;
  advisory: AdvisoryResult;
  baseline: AirBaseline | null;
  comfort: ComfortRange | null;
  weatherFresh: boolean;
  airFresh: boolean;
  language: Language;
  t: Translations;
}

function getVisibilityBand(meters: number | null | undefined, fresh: boolean, t: Translations): {
  label: string;
  tone: string;
} {
  if (!fresh) {
    return { label: t.staleStatus, tone: 'bg-uncertain-bg text-uncertain-ink' };
  }
  if (!hasNumericValue(meters) || meters < 0) {
    return { label: t.unavailableStatus, tone: 'bg-uncertain-bg text-uncertain-ink' };
  }
  if (meters < 500) {
    return { label: t.visibilityBands.low, tone: 'bg-consider-bg text-consider-ink' };
  }
  if (meters < 1000) {
    return { label: t.visibilityBands.limited, tone: 'bg-caution-bg text-caution-ink' };
  }
  return { label: t.visibilityBands.favourable, tone: 'bg-favourable-bg text-favourable-ink' };
}

function getAqiBand(aqi: number | null | undefined, fresh: boolean, t: Translations): {
  label: string;
  tone: string;
} {
  if (!fresh) {
    return { label: t.staleStatus, tone: 'bg-uncertain-bg text-uncertain-ink' };
  }
  if (!hasNumericValue(aqi) || aqi < 0) {
    return { label: t.unavailableStatus, tone: 'bg-uncertain-bg text-uncertain-ink' };
  }
  if (aqi > 100) {
    return { label: t.aqiBands.high, tone: 'bg-consider-bg text-consider-ink' };
  }
  if (aqi > 50) {
    return { label: t.aqiBands.moderate, tone: 'bg-caution-bg text-caution-ink' };
  }
  return { label: t.aqiBands.favourable, tone: 'bg-favourable-bg text-favourable-ink' };
}

function ReasonIcon({ severity }: { severity: Reason['severity'] }) {
  switch (severity) {
    case 'adverse':
      return <OctagonAlert className="mt-0.5 h-5 w-5 shrink-0 text-consider-badge" aria-hidden="true" />;
    case 'caution':
      return <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-caution-badge" aria-hidden="true" />;
    case 'unknown':
      return <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-uncertain-badge" aria-hidden="true" />;
    default:
      return <Info className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden="true" />;
  }
}

export function EnvironmentMetrics({
  current,
  advisory,
  baseline,
  comfort,
  weatherFresh,
  airFresh,
  language,
  t,
}: EnvironmentMetricsProps) {
  const visibility = formatVisibility(current?.visibilityM, language);
  const visibilityBand = getVisibilityBand(current?.visibilityM, weatherFresh, t);

  const aqiText =
    hasNumericValue(current?.usAqi) && current.usAqi >= 0
      ? formatNumber(Math.round(current.usAqi))
      : null;
  const aqiBand = getAqiBand(current?.usAqi, airFresh, t);

  const tempText = hasNumericValue(current?.temperatureC)
    ? `${formatNumber(current.temperatureC, Number.isInteger(current.temperatureC) ? 0 : 1)} °C`
    : t.unavailableValue;

  const tempOutsideComfort =
    comfort &&
    hasNumericValue(current?.temperatureC) &&
    (current.temperatureC < comfort.minC || current.temperatureC > comfort.maxC);

  const humidityText =
    hasNumericValue(current?.humidityPct) && current.humidityPct >= 0
      ? `${formatNumber(Math.round(current.humidityPct))} %`
      : t.unavailableValue;

  const skyText = getWmoCondition(current?.weatherCode, language);
  const windText =
    hasNumericValue(current?.windKmh) && current.windKmh >= 0
      ? `${formatNumber(current.windKmh, 0)} km/h`
      : null;
  const dewPointText = hasNumericValue(current?.dewPointC)
    ? `${formatNumber(current.dewPointC, 1)} °C`
    : null;
  const pm25Text =
    hasNumericValue(current?.pm25UgM3) && current.pm25UgM3 >= 0
      ? `${formatNumber(current.pm25UgM3, 1)} µg/m³`
      : null;

  const extraReasons = advisory.reasons
    .filter(reason => reason.code !== 'FORECAST_WEATHER_CODE')
    .slice(3);

  const comparisonAqi =
    hasNumericValue(current?.usAqi) && current.usAqi >= 0
      ? current.usAqi
      : baseline?.todayAvgAqi ?? null;
  const baselineComparison =
    baseline && comparisonAqi !== null
      ? compareAqiToBaseline(comparisonAqi, baseline.avg14dAqi)
      : null;

  return (
    <section aria-label={t.readingsSectionTitle} className="space-y-4">
      <div className="rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-xl font-bold text-ink">{t.readingsSectionTitle}</h2>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:gap-3">
          {/* Visibility */}
          <div className="min-w-0 rounded-xl border border-border bg-canvas p-3.5 sm:p-4">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-ink-muted sm:text-base">
              <Eye className="h-4 w-4 shrink-0 text-brand sm:h-5 sm:w-5" aria-hidden="true" />
              <span>{t.visibilityLabel}</span>
            </div>
            <p className="tabular-nums mt-2 text-2xl font-bold text-ink sm:text-3xl">
              {visibility.primary}
            </p>
            {visibility.secondary ? (
              <p className="tabular-nums text-xs text-ink-muted sm:text-sm">{visibility.secondary}</p>
            ) : null}
            <span
              className={`mt-2.5 inline-block rounded-lg px-2 py-1 text-xs font-semibold sm:px-2.5 sm:text-sm ${visibilityBand.tone}`}
            >
              {visibilityBand.label}
            </span>
          </div>

          {/* Regional US AQI */}
          <div className="min-w-0 rounded-xl border border-border bg-canvas p-3.5 sm:p-4">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-ink-muted sm:text-base">
              <Wind className="h-4 w-4 shrink-0 text-brand sm:h-5 sm:w-5" aria-hidden="true" />
              <span>{t.aqiLabel}</span>
            </div>
            <p className="tabular-nums mt-2 text-2xl font-bold text-ink sm:text-3xl">
              {aqiText ?? t.unavailableValue}
            </p>
            <span
              className={`mt-2.5 inline-block rounded-lg px-2 py-1 text-xs font-semibold sm:px-2.5 sm:text-sm ${aqiBand.tone}`}
            >
              {aqiBand.label}
            </span>
            <p className="mt-2 text-xs leading-snug text-ink-muted">{t.aqiScaleHint}</p>
          </div>

          {/* Temperature */}
          <div className="min-w-0 rounded-xl border border-border bg-canvas p-3.5 sm:p-4">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-ink-muted sm:text-base">
              <Thermometer
                className="h-4 w-4 shrink-0 text-brand sm:h-5 sm:w-5"
                aria-hidden="true"
              />
              <span>{t.temperatureLabel}</span>
            </div>
            <p className="tabular-nums mt-2 text-2xl font-bold text-ink sm:text-3xl">{tempText}</p>
            {tempOutsideComfort ? (
              <span className="mt-2.5 inline-block rounded-lg bg-caution-bg px-2 py-1 text-xs font-semibold text-caution-ink sm:px-2.5 sm:text-sm">
                {comfort.minC}–{comfort.maxC} °C
              </span>
            ) : null}
          </div>

          {/* Humidity */}
          <div className="min-w-0 rounded-xl border border-border bg-canvas p-3.5 sm:p-4">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-ink-muted sm:text-base">
              <Droplets className="h-4 w-4 shrink-0 text-brand sm:h-5 sm:w-5" aria-hidden="true" />
              <span>{t.humidityLabel}</span>
            </div>
            <p className="tabular-nums mt-2 text-2xl font-bold text-ink sm:text-3xl">
              {humidityText}
            </p>
          </div>
        </div>

        {/* Supporting observations when available */}
        {skyText || windText || dewPointText || pm25Text || current?.daylight !== null ? (
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-border pt-4 text-base sm:grid-cols-3">
            {skyText ? (
              <div>
                <dt className="text-sm font-medium text-ink-muted">{t.skyLabel}</dt>
                <dd className="font-semibold text-ink">{skyText}</dd>
              </div>
            ) : null}
            {windText ? (
              <div>
                <dt className="text-sm font-medium text-ink-muted">{t.windLabel}</dt>
                <dd className="tabular-nums font-semibold text-ink">{windText}</dd>
              </div>
            ) : null}
            {dewPointText ? (
              <div>
                <dt className="text-sm font-medium text-ink-muted">{t.dewPointLabel}</dt>
                <dd className="tabular-nums font-semibold text-ink">{dewPointText}</dd>
              </div>
            ) : null}
            {pm25Text ? (
              <div>
                <dt className="text-sm font-medium text-ink-muted">{t.pm25Label}</dt>
                <dd className="tabular-nums font-semibold text-ink">{pm25Text}</dd>
              </div>
            ) : null}
            {current && current.daylight !== null ? (
              <div>
                <dt className="text-sm font-medium text-ink-muted">{t.daylightLabel}</dt>
                <dd className="font-semibold text-ink">
                  {current.daylight ? t.yesLabel : t.noLabel}
                </dd>
              </div>
            ) : null}
          </dl>
        ) : null}

        {baseline ? (
          <div className="mt-4 rounded-xl border border-border bg-canvas p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-ink">{t.baselineTitle}</h3>
              {baselineComparison ? (
                <span
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold sm:text-sm ${
                    baselineComparison.band === 'better'
                      ? 'bg-favourable-bg text-favourable-ink'
                      : baselineComparison.band === 'worse'
                        ? 'bg-consider-bg text-consider-ink'
                        : 'bg-uncertain-bg text-uncertain-ink'
                  }`}
                >
                  {baselineComparison.band === 'better'
                    ? t.baselineBetterTag
                    : baselineComparison.band === 'worse'
                      ? t.baselineWorseTag
                      : t.baselineTypicalTag}
                </span>
              ) : null}
            </div>

            {baselineComparison ? (
              <p className="mt-1.5 text-base font-semibold text-ink">
                {baselineComparison.band === 'better'
                  ? t.baselineBetterText(baselineComparison.deltaAqi, baselineComparison.deltaPct)
                  : baselineComparison.band === 'worse'
                    ? t.baselineWorseText(baselineComparison.deltaAqi, baselineComparison.deltaPct)
                    : t.baselineTypicalText}
              </p>
            ) : null}

            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div>
                <dt className="font-medium text-ink-muted">{t.baselineAvgLabel}</dt>
                <dd className="tabular-nums text-base font-bold text-ink">
                  {baseline.avg14dAqi}
                </dd>
              </div>
              {baseline.sameHourAvg14dAqi !== null ? (
                <div>
                  <dt className="font-medium text-ink-muted">{t.baselineSameHourLabel}</dt>
                  <dd className="tabular-nums text-base font-bold text-ink">
                    {baseline.sameHourAvg14dAqi}
                  </dd>
                </div>
              ) : null}
              {baseline.todayAvgAqi !== null ? (
                <div>
                  <dt className="font-medium text-ink-muted">{t.baselineTodayAvgLabel}</dt>
                  <dd className="tabular-nums text-base font-bold text-ink">
                    {baseline.todayAvgAqi}
                  </dd>
                </div>
              ) : null}
              <div>
                <dt className="font-medium text-ink-muted">{t.baselineRangeLabel}</dt>
                <dd className="tabular-nums text-base font-bold text-ink">
                  {baseline.min14dAqi}–{baseline.max14dAqi}
                </dd>
              </div>
            </dl>

            <p className="mt-3 text-xs leading-relaxed text-ink-muted">{t.baselineIndiaNote}</p>
          </div>
        ) : null}
      </div>

      {/* Overflow advisory reasons beyond the three primary reasons shown in the verdict card */}
      {extraReasons.length > 0 ? (
        <div className="rounded-2xl border border-border bg-surface p-5">
          <h3 className="text-lg font-bold text-ink">{t.reasonsHeading}</h3>
          <ul className="mt-3 space-y-2.5">
            {extraReasons.map((reason, index) => (
              <li
                key={`${reason.code}-${index}`}
                className="flex items-start gap-2.5 rounded-xl bg-canvas px-3.5 py-2.5 text-base text-ink"
              >
                <ReasonIcon severity={reason.severity} />
                <span>{describeReason(reason, language)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
