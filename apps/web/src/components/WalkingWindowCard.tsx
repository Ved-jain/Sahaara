import { CalendarClock, ClockAlert, SlidersHorizontal } from 'lucide-react';
import type { RelativeForecast } from '../../../../packages/core/src/index';
import type { AdvisoryStatus, Language, WindowResult } from '../api/types';
import type { Translations } from '../i18n/translations';
import {
  formatDateTimeInZone,
  formatTimeInZone,
  formatTimeZoneShort,
  formatVisibility,
} from '../utils/format';

interface WalkingWindowCardProps {
  windowResult: WindowResult;
  advisoryStatus: AdvisoryStatus;
  comparison: RelativeForecast | null;
  now: number;
  weatherFresh: boolean;
  airFresh: boolean;
  timeZone: string;
  durationMinutes: number;
  language: Language;
  t: Translations;
  onOpenPreferences: () => void;
}

export function WalkingWindowCard({
  windowResult,
  advisoryStatus,
  comparison,
  now,
  weatherFresh,
  airFresh,
  timeZone,
  durationMinutes,
  language,
  t,
  onOpenPreferences,
}: WalkingWindowCardProps) {
  if (windowResult.status === 'FOUND') {
    const startText = formatTimeInZone(windowResult.start, timeZone, language);
    const endText = formatTimeInZone(windowResult.end, timeZone, language);
    const tzShort = formatTimeZoneShort(windowResult.start, timeZone, language);
    const runStartText = formatTimeInZone(windowResult.runStart, timeZone, language);
    const runEndText = formatTimeInZone(windowResult.runEnd, timeZone, language);
    const showFullStretch =
      windowResult.runStart !== windowResult.start || windowResult.runEnd !== windowResult.end;

    const headlineText =
      advisoryStatus !== 'favourable'
        ? t.windowAfterPrefix(startText)
        : `${startText} – ${endText}`;

    return (
      <section
        aria-label={t.windowSectionTitle}
        className="rounded-2xl border border-favourable-border bg-surface p-5"
      >
        <div className="flex items-start gap-3.5">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-favourable-bg text-favourable-badge"
            aria-hidden="true"
          >
            <CalendarClock className="h-6 w-6" strokeWidth={2.2} />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <h2 className="text-base font-bold text-ink-muted">{t.windowSectionTitle}</h2>
            <p className="tabular-nums text-[26px] font-bold leading-snug text-favourable-ink">
              {headlineText}
            </p>
            <p className="tabular-nums text-lg font-semibold text-ink">
              {startText} – {endText}{' '}
              <span className="text-base font-medium text-ink-muted">({tzShort})</span>
            </p>
            <p className="text-base text-ink">
              {t.windowDurationLabel}:{' '}
              <strong className="tabular-nums">
                {durationMinutes} {t.minutesUnit}
              </strong>
            </p>
            {showFullStretch ? (
              <p className="tabular-nums text-base text-ink-muted">
                {t.windowFullStretchLabel}: {runStartText} – {runEndText}
              </p>
            ) : null}
            <p className="text-sm text-ink-muted">
              {formatDateTimeInZone(windowResult.start, timeZone, language)}
            </p>
          </div>
        </div>

        <p className="mt-4 rounded-xl bg-surface-subtle px-3.5 py-2.5 text-sm font-medium text-ink-muted">
          {t.windowHourlyCaution}
        </p>
      </section>
    );
  }

  const relativeBest =
    comparison && weatherFresh && airFresh && Date.parse(comparison.validAt) > now ? comparison : null;

  return (
    <section
      aria-label={t.windowSectionTitle}
      className="rounded-2xl border border-border bg-surface p-5"
    >
      <div className="flex items-start gap-3.5">
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface-subtle text-ink-muted"
          aria-hidden="true"
        >
          <ClockAlert className="h-6 w-6" strokeWidth={2.2} />
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <h2 className="text-base font-bold text-ink-muted">{t.windowSectionTitle}</h2>
          <p className="text-xl font-bold leading-snug text-ink">{t.windowNoneHeadline}</p>
          <p className="text-base leading-relaxed text-ink-muted">{t.windowNoneDetail}</p>
        </div>
      </div>

      {relativeBest ? (
        <p className="mt-3.5 rounded-xl border border-brand/20 bg-brand-soft px-3.5 py-3 text-base font-medium text-ink">
          {t.windowRelativeBest(
            formatTimeInZone(relativeBest.validAt, timeZone, language),
            Math.round(relativeBest.usAqi),
            formatVisibility(relativeBest.visibilityM, language).primary,
            relativeBest.advisory,
          )}
        </p>
      ) : null}

      <button
        type="button"
        onClick={onOpenPreferences}
        className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-brand bg-brand-soft px-4 py-2.5 text-base font-semibold text-brand transition-colors hover:bg-[#CFE6DD]"
      >
        <SlidersHorizontal className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>{t.adjustWalkTimes}</span>
      </button>
    </section>
  );
}
