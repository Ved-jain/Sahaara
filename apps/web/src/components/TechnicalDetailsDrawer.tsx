import { useState } from 'react';
import { ChevronDown, ChevronUp, Info } from 'lucide-react';
import { compareAqiToBaseline, type AirBaseline } from '../api/baseline';
import type { AdvisoryResult, EnvironmentSnapshot, HourlyReading, Language } from '../api/types';
import { describeReason, type Translations } from '../i18n/translations';
import { formatNumber, getWmoCondition, hasNumericValue } from '../utils/format';
import { FreshnessAndSources } from './FreshnessAndSources';

interface TechnicalDetailsDrawerProps {
  snapshot: EnvironmentSnapshot;
  current: HourlyReading | null;
  advisory: AdvisoryResult;
  baseline: AirBaseline | null;
  timeZone: string;
  language: Language;
  t: Translations;
  nowMs: number;
}

export function TechnicalDetailsDrawer({
  snapshot,
  current,
  advisory,
  baseline,
  timeZone,
  language,
  t,
  nowMs,
}: TechnicalDetailsDrawerProps) {
  const [open, setOpen] = useState(false);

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

  const comparisonAqi =
    hasNumericValue(current?.usAqi) && current.usAqi >= 0
      ? current.usAqi
      : baseline?.todayAvgAqi ?? null;
  const baselineComparison =
    baseline && comparisonAqi !== null
      ? compareAqiToBaseline(comparisonAqi, baseline.avg14dAqi)
      : null;

  const nonWeatherReasons = advisory.reasons.filter(r => r.code !== 'FORECAST_WEATHER_CODE');

  return (
    <section
      aria-label={t.technicalDetailsToggleShow}
      className="rounded-2xl border border-border bg-surface p-4"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls="technical-details-panel"
        onClick={() => setOpen(v => !v)}
        className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-2 text-left text-base font-bold text-brand hover:bg-brand-soft"
      >
        <span className="flex items-center gap-2.5">
          <Info className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{open ? t.technicalDetailsToggleHide : t.technicalDetailsToggleShow}</span>
        </span>
        {open ? (
          <ChevronUp className="h-5 w-5 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-5 w-5 shrink-0" aria-hidden="true" />
        )}
      </button>

      {open ? (
        <div id="technical-details-panel" className="mt-4 space-y-4 border-t border-border pt-4">
          {skyText || windText || dewPointText || pm25Text || current?.daylight !== null ? (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-xl bg-canvas p-4 text-base sm:grid-cols-3">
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
            <div className="rounded-xl bg-canvas p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-ink">{t.baselineTitle}</h3>
                {baselineComparison ? (
                  <span className="rounded-lg bg-surface px-2.5 py-1 text-sm font-bold text-ink">
                    {baselineComparison.band === 'better'
                      ? t.baselineBetterTag
                      : baselineComparison.band === 'worse'
                        ? t.baselineWorseTag
                        : t.baselineTypicalTag}
                  </span>
                ) : null}
              </div>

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

              <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">
                {t.aqiScaleHint}. {t.baselineIndiaNote}
              </p>
            </div>
          ) : null}

          {nonWeatherReasons.length > 0 ? (
            <div className="rounded-xl bg-canvas p-4">
              <h3 className="text-base font-bold text-ink">{t.reasonsHeading}</h3>
              <ul className="mt-2 space-y-1.5 text-sm text-ink">
                {nonWeatherReasons.map((reason, idx) => (
                  <li key={`${reason.code}-${idx}`}>• {describeReason(reason, language)}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <FreshnessAndSources
            snapshot={snapshot}
            advisory={advisory}
            timeZone={timeZone}
            language={language}
            t={t}
            nowMs={nowMs}
          />
        </div>
      ) : null}
    </section>
  );
}
