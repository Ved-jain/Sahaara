import { CloudFog, Droplets, Thermometer, Wind } from 'lucide-react';
import { compareAqiToBaseline, type AirBaseline } from '../api/baseline';
import type { ComfortRange, HourlyReading, Language } from '../api/types';
import type { Translations } from '../i18n/translations';
import { formatNumber, formatVisibility, hasNumericValue } from '../utils/format';
import { assessDewPointFogRisk } from '../utils/weatherInsights';
import { SightlineDiagram } from './MorningSceneIllustration';

interface EnvironmentDepthCardProps {
  current: HourlyReading | null;
  baseline: AirBaseline | null;
  comfort: ComfortRange | null;
  weatherFresh: boolean;
  airFresh: boolean;
  language: Language;
  t: Translations;
}

function getFogLevel(
  meters: number | null | undefined,
  fresh: boolean,
  t: Translations,
): {
  segment: 0 | 1 | 2 | null;
  badge: string;
  badgeTone: string;
  meaning: string;
} {
  if (!fresh) {
    return {
      segment: null,
      badge: t.staleStatus,
      badgeTone: 'bg-uncertain-bg text-uncertain-ink border-uncertain-border',
      meaning: t.unavailableValue,
    };
  }
  if (!hasNumericValue(meters) || meters < 0) {
    return {
      segment: null,
      badge: t.unavailableStatus,
      badgeTone: 'bg-uncertain-bg text-uncertain-ink border-uncertain-border',
      meaning: t.unavailableValue,
    };
  }
  if (meters < 500) {
    return {
      segment: 0,
      badge: t.visibilityBands.low,
      badgeTone: 'bg-consider-bg text-consider-ink border-consider-border',
      meaning: t.fogMeaningDense,
    };
  }
  if (meters < 1000) {
    return {
      segment: 1,
      badge: t.visibilityBands.limited,
      badgeTone: 'bg-caution-bg text-caution-ink border-caution-border',
      meaning: t.fogMeaningMisty,
    };
  }
  return {
    segment: 2,
    badge: t.visibilityBands.favourable,
    badgeTone: 'bg-favourable-bg text-favourable-ink border-favourable-border',
    meaning: t.fogMeaningClear,
  };
}

function getAirLevel(
  aqi: number | null | undefined,
  fresh: boolean,
  t: Translations,
): {
  segment: 0 | 1 | 2 | null;
  badge: string;
  badgeTone: string;
  meaning: string;
} {
  if (!fresh) {
    return {
      segment: null,
      badge: t.staleStatus,
      badgeTone: 'bg-uncertain-bg text-uncertain-ink border-uncertain-border',
      meaning: t.unavailableValue,
    };
  }
  if (!hasNumericValue(aqi) || aqi < 0) {
    return {
      segment: null,
      badge: t.unavailableStatus,
      badgeTone: 'bg-uncertain-bg text-uncertain-ink border-uncertain-border',
      meaning: t.unavailableValue,
    };
  }
  if (aqi <= 50) {
    return {
      segment: 0,
      badge: t.aqiBands.favourable,
      badgeTone: 'bg-favourable-bg text-favourable-ink border-favourable-border',
      meaning: t.airMeaningClean,
    };
  }
  if (aqi <= 100) {
    return {
      segment: 1,
      badge: t.aqiBands.moderate,
      badgeTone: 'bg-caution-bg text-caution-ink border-caution-border',
      meaning: t.airMeaningModerate,
    };
  }
  return {
    segment: 2,
    badge: t.aqiBands.high,
    badgeTone: 'bg-consider-bg text-consider-ink border-consider-border',
    meaning: aqi > 200 ? t.airMeaningSevere : t.airMeaningHeavy,
  };
}

function getTemperatureHint(temp: number | null | undefined, t: Translations): string | null {
  if (!hasNumericValue(temp)) return null;
  if (temp < 10) return t.tempColdHint;
  if (temp < 17) return t.tempCoolHint;
  if (temp <= 26) return t.tempPleasantHint;
  return t.tempWarmHint;
}

function ThreeStepMeter({
  labels,
  activeSegment,
  tones,
}: {
  labels: [string, string, string];
  activeSegment: 0 | 1 | 2 | null;
  tones: [string, string, string];
}) {
  return (
    <div className="mt-3 grid grid-cols-3 gap-1.5" aria-hidden="true">
      {labels.map((label, idx) => {
        const isActive = activeSegment === idx;
        return (
          <div
            key={label}
            className={`flex min-h-12 items-center justify-center rounded-lg border px-2 py-1.5 text-center text-sm font-semibold leading-snug ${
              isActive
                ? `${tones[idx]} border-current font-bold`
                : 'border-border bg-surface text-ink-muted opacity-65'
            }`}
          >
            {label}
          </div>
        );
      })}
    </div>
  );
}

export function EnvironmentDepthCard({
  current,
  baseline,
  comfort,
  weatherFresh,
  airFresh,
  language,
  t,
}: EnvironmentDepthCardProps) {
  const visibility = formatVisibility(current?.visibilityM, language);
  const fog = getFogLevel(current?.visibilityM, weatherFresh, t);

  const aqiText =
    hasNumericValue(current?.usAqi) && current.usAqi >= 0
      ? formatNumber(Math.round(current.usAqi))
      : null;
  const air = getAirLevel(current?.usAqi, airFresh, t);

  const comparisonAqi =
    hasNumericValue(current?.usAqi) && current.usAqi >= 0
      ? current.usAqi
      : baseline?.todayAvgAqi ?? null;
  const baselineComparison =
    baseline && comparisonAqi !== null
      ? compareAqiToBaseline(comparisonAqi, baseline.avg14dAqi)
      : null;

  const tempText = hasNumericValue(current?.temperatureC)
    ? `${formatNumber(current.temperatureC, Number.isInteger(current.temperatureC) ? 0 : 1)} °C`
    : t.unavailableValue;
  const tempHint = getTemperatureHint(current?.temperatureC, t);
  const tempOutsideComfort =
    comfort &&
    hasNumericValue(current?.temperatureC) &&
    (current.temperatureC < comfort.minC || current.temperatureC > comfort.maxC);

  const humidityText =
    hasNumericValue(current?.humidityPct) && current.humidityPct >= 0
      ? `${formatNumber(Math.round(current.humidityPct))} %`
      : t.unavailableValue;

  const dewRisk = weatherFresh ? assessDewPointFogRisk(current) : null;

  return (
    <section
      aria-label={t.readingsSectionTitle}
      className="space-y-4 rounded-2xl border border-border bg-surface p-5"
    >
      <h2 className="text-xl font-bold text-ink">{t.readingsSectionTitle}</h2>

      {/* 1. Fog & sightline depth */}
      <div className="rounded-xl bg-canvas p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-lg font-bold text-ink">
            <CloudFog className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
            <h3>{t.fogCardTitle}</h3>
          </div>
          <span className={`rounded-lg border px-3 py-1 text-sm font-bold ${fog.badgeTone}`}>
            {fog.badge}
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
          <p className="tabular-nums text-3xl font-bold text-ink">{visibility.primary}</p>
          {visibility.secondary ? (
            <span className="tabular-nums text-base font-medium text-ink-muted">
              ({visibility.secondary})
            </span>
          ) : null}
        </div>

        <p className="mt-1.5 text-base leading-relaxed text-ink">{fog.meaning}</p>

        <SightlineDiagram
          visibilityM={current?.visibilityM}
          fresh={weatherFresh}
          labels={t.sightlineLabels}
        />

        {dewRisk?.likely ? (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-caution-border bg-sun-soft p-3 text-caution-ink">
            <Droplets className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="text-base font-bold leading-snug">{t.dewPointAlertTitle}</p>
              <p className="text-sm leading-relaxed">
                {t.dewPointAlertBody(formatNumber(dewRisk.spreadC, 1) ?? String(dewRisk.spreadC))}
              </p>
            </div>
          </div>
        ) : null}

        <ThreeStepMeter
          labels={t.fogScaleLabels}
          activeSegment={fog.segment}
          tones={[
            'bg-consider-bg text-consider-ink',
            'bg-caution-bg text-caution-ink',
            'bg-favourable-bg text-favourable-ink',
          ]}
        />
      </div>

      {/* 2. Air quality & breathing depth */}
      <div className="rounded-xl bg-canvas p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-lg font-bold text-ink">
            <Wind className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
            <h3>{t.airCardTitle}</h3>
          </div>
          <span className={`rounded-lg border px-3 py-1 text-sm font-bold ${air.badgeTone}`}>
            {air.badge}
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-baseline gap-2">
          <p className="tabular-nums text-3xl font-bold text-ink">
            {aqiText ?? t.unavailableValue}
          </p>
          {aqiText ? (
            <span className="text-base font-semibold text-ink-muted">{t.aqiLabel}</span>
          ) : null}
        </div>

        <p className="mt-1.5 text-base leading-relaxed text-ink">{air.meaning}</p>

        <ThreeStepMeter
          labels={t.airScaleLabels}
          activeSegment={air.segment}
          tones={[
            'bg-favourable-bg text-favourable-ink',
            'bg-caution-bg text-caution-ink',
            'bg-consider-bg text-consider-ink',
          ]}
        />

        {baseline && baselineComparison ? (
          <p className="mt-3 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base font-semibold text-ink">
            {baselineComparison.band === 'better'
              ? t.baselineBetterText(baselineComparison.deltaAqi, baselineComparison.deltaPct)
              : baselineComparison.band === 'worse'
                ? t.baselineWorseText(baselineComparison.deltaAqi, baselineComparison.deltaPct)
                : t.baselineTypicalText(baseline.avg14dAqi)}
          </p>
        ) : null}
      </div>

      {/* 3. Calm temperature & humidity row */}
      <div className="space-y-2 rounded-xl bg-canvas px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Thermometer className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
            <span className="text-base font-semibold text-ink-muted">{t.temperatureLabel}:</span>
            <span className="tabular-nums whitespace-nowrap text-xl font-bold text-ink">
              {tempText}
            </span>
            {tempOutsideComfort ? (
              <span className="whitespace-nowrap rounded-md bg-caution-bg px-2.5 py-0.5 text-sm font-bold text-caution-ink">
                {comfort.minC}–{comfort.maxC} °C
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-surface px-3 py-1.5">
            <Droplets className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
            <span className="text-sm font-medium text-ink-muted">{t.humidityLabel}</span>
            <span className="tabular-nums text-base font-bold text-ink">{humidityText}</span>
          </div>
        </div>
        {tempHint ? <p className="text-base leading-snug text-ink-muted">{tempHint}</p> : null}
      </div>
    </section>
  );
}
