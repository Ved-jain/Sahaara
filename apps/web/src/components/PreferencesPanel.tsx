import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ChevronDown, ChevronUp, SlidersHorizontal } from 'lucide-react';
import type { Preferences, PreferencesPatch } from '../api/types';
import { COMMON_TIMEZONES } from '../data/presets';
import type { Translations } from '../i18n/translations';

interface PreferencesPanelProps {
  preferences: Preferences;
  t: Translations;
  open: boolean;
  saving: boolean;
  savedMessage: string | null;
  saveError: string | null;
  onToggleOpen: () => void;
  onSave: (patch: PreferencesPatch) => Promise<void>;
}

const DURATION_OPTIONS = [15, 30, 45, 60, 90, 120] as const;

export function PreferencesPanel({
  preferences,
  t,
  open,
  saving,
  savedMessage,
  saveError,
  onToggleOpen,
  onSave,
}: PreferencesPanelProps) {
  const [start, setStart] = useState(preferences.start);
  const [end, setEnd] = useState(preferences.end);
  const [durationMinutes, setDurationMinutes] = useState(preferences.durationMinutes);
  const [timeZone, setTimeZone] = useState(preferences.timeZone);
  const [useComfort, setUseComfort] = useState(preferences.comfort !== null);
  const [minC, setMinC] = useState(String(preferences.comfort?.minC ?? 10));
  const [maxC, setMaxC] = useState(String(preferences.comfort?.maxC ?? 28));
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setStart(preferences.start);
    setEnd(preferences.end);
    setDurationMinutes(preferences.durationMinutes);
    setTimeZone(preferences.timeZone);
    setUseComfort(preferences.comfort !== null);
    if (preferences.comfort) {
      setMinC(String(preferences.comfort.minC));
      setMaxC(String(preferences.comfort.maxC));
    }
  }, [preferences]);

  const timeZones = useMemo(() => {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const set = new Set<string>(COMMON_TIMEZONES);
    if (resolved) set.add(resolved);
    if (preferences.timeZone) set.add(preferences.timeZone);
    return [...set];
  }, [preferences.timeZone]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    if (start >= end) {
      setValidationError(t.prefValidationOrder);
      return;
    }

    let comfort: Preferences['comfort'] = null;
    if (useComfort) {
      const minVal = Number(minC);
      const maxVal = Number(maxC);
      if (!Number.isFinite(minVal) || !Number.isFinite(maxVal) || minVal > maxVal) {
        setValidationError(t.prefValidationTemp);
        return;
      }
      comfort = { minC: minVal, maxC: maxVal };
    }

    await onSave({
      start,
      end,
      durationMinutes,
      timeZone,
      comfort,
    });
  }

  return (
    <section
      id="walk-preferences-section"
      aria-label={t.preferencesTitle}
      className="rounded-2xl border border-border bg-surface p-4"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls="walk-preferences-form"
        onClick={onToggleOpen}
        className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-2 text-left text-base font-bold text-brand hover:bg-brand-soft"
      >
        <span className="flex items-center gap-2.5">
          <SlidersHorizontal className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{open ? t.preferencesToggleHide : t.preferencesToggleShow}</span>
        </span>
        {open ? (
          <ChevronUp className="h-5 w-5 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-5 w-5 shrink-0" aria-hidden="true" />
        )}
      </button>

      {open ? (
        <form
          id="walk-preferences-form"
          onSubmit={handleSubmit}
          noValidate
          className="mt-4 space-y-4 border-t border-border pt-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="pref-start" className="mb-1.5 block text-base font-semibold text-ink">
                {t.prefStartTime}
              </label>
              <input
                id="pref-start"
                name="start"
                type="time"
                value={start}
                onChange={event => setStart(event.target.value)}
                className="min-h-12 w-full rounded-xl border border-border bg-canvas px-3.5 text-base text-ink"
              />
            </div>

            <div>
              <label htmlFor="pref-end" className="mb-1.5 block text-base font-semibold text-ink">
                {t.prefEndTime}
              </label>
              <input
                id="pref-end"
                name="end"
                type="time"
                value={end}
                onChange={event => setEnd(event.target.value)}
                className="min-h-12 w-full rounded-xl border border-border bg-canvas px-3.5 text-base text-ink"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="pref-duration"
                className="mb-1.5 block text-base font-semibold text-ink"
              >
                {t.prefDuration}
              </label>
              <select
                id="pref-duration"
                name="durationMinutes"
                value={durationMinutes}
                onChange={event => setDurationMinutes(Number(event.target.value))}
                className="min-h-12 w-full rounded-xl border border-border bg-canvas px-3.5 text-base text-ink"
              >
                {DURATION_OPTIONS.map(mins => (
                  <option key={mins} value={mins}>
                    {mins} {t.minutesUnit}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="pref-timezone"
                className="mb-1.5 block text-base font-semibold text-ink"
              >
                {t.prefTimeZone}
              </label>
              <select
                id="pref-timezone"
                name="timeZone"
                value={timeZone}
                onChange={event => setTimeZone(event.target.value)}
                className="min-h-12 w-full rounded-xl border border-border bg-canvas px-3.5 text-base text-ink"
              >
                {timeZones.map(zone => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-canvas p-3.5">
            <label className="flex min-h-12 cursor-pointer items-center gap-3 text-base font-semibold text-ink">
              <input
                type="checkbox"
                checked={useComfort}
                onChange={event => setUseComfort(event.target.checked)}
                className="h-6 w-6 rounded border-border accent-brand"
              />
              <span>{t.prefComfortToggle}</span>
            </label>

            {useComfort ? (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="pref-min-temp"
                    className="mb-1.5 block text-sm font-semibold text-ink-muted"
                  >
                    {t.prefMinTemp}
                  </label>
                  <input
                    id="pref-min-temp"
                    name="minC"
                    type="number"
                    inputMode="numeric"
                    value={minC}
                    onChange={event => setMinC(event.target.value)}
                    className="min-h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-base text-ink"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pref-max-temp"
                    className="mb-1.5 block text-sm font-semibold text-ink-muted"
                  >
                    {t.prefMaxTemp}
                  </label>
                  <input
                    id="pref-max-temp"
                    name="maxC"
                    type="number"
                    inputMode="numeric"
                    value={maxC}
                    onChange={event => setMaxC(event.target.value)}
                    className="min-h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-base text-ink"
                  />
                </div>
              </div>
            ) : null}
          </div>

          {validationError ? (
            <p
              role="alert"
              className="rounded-xl border border-consider-border bg-consider-bg px-3.5 py-2.5 text-base font-medium text-consider-ink"
            >
              {validationError}
            </p>
          ) : null}

          {saveError ? (
            <p
              role="alert"
              className="rounded-xl border border-consider-border bg-consider-bg px-3.5 py-2.5 text-base font-medium text-consider-ink"
            >
              {saveError}
            </p>
          ) : null}

          {savedMessage ? (
            <p
              role="status"
              className="rounded-xl border border-favourable-border bg-favourable-bg px-3.5 py-2.5 text-base font-medium text-favourable-ink"
            >
              {savedMessage}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={saving}
            aria-busy={saving}
            className="inline-flex min-h-[52px] w-full items-center justify-center rounded-xl bg-brand px-5 text-lg font-bold text-white transition-colors hover:bg-brand-hover disabled:opacity-70"
          >
            {saving ? t.prefSavingButton : t.prefSaveButton}
          </button>
        </form>
      ) : null}
    </section>
  );
}
