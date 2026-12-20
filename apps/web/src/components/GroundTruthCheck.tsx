import { useState } from 'react';
import { Eye } from 'lucide-react';
import type { Language } from '../api/types';
import type { Translations } from '../i18n/translations';
import { formatTimeInZone } from '../utils/format';
import {
  loadTodayGroundTruth,
  saveTodayGroundTruth,
  type GateFogLevel,
  type GroundTruthEntry,
} from '../utils/weatherInsights';

interface GroundTruthCheckProps {
  timeZone: string;
  language: Language;
  t: Translations;
}

export function GroundTruthCheck({ timeZone, language, t }: GroundTruthCheckProps) {
  const [saved, setSaved] = useState<GroundTruthEntry | null>(() => loadTodayGroundTruth());

  function handleSelect(level: GateFogLevel) {
    setSaved(saveTodayGroundTruth(level));
  }

  const options: { id: GateFogLevel; label: string }[] = [
    { id: 'clear', label: t.groundTruthOptions.clear },
    { id: 'misty', label: t.groundTruthOptions.misty },
    { id: 'dense', label: t.groundTruthOptions.dense },
  ];

  return (
    <section
      aria-label={t.groundTruthTitle}
      className="rounded-2xl border border-border bg-surface p-5"
    >
      <div className="flex items-start gap-2.5">
        <Eye className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
        <div>
          <h2 className="text-lg font-bold text-ink">{t.groundTruthTitle}</h2>
          <p className="mt-0.5 text-base leading-snug text-ink-muted">{t.groundTruthSubtitle}</p>
        </div>
      </div>

      <div className="mt-3.5 grid grid-cols-3 gap-2">
        {options.map(opt => {
          const active = saved?.level === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              onClick={() => handleSelect(opt.id)}
              className={`min-h-12 rounded-xl border px-2.5 py-2 text-center text-sm font-bold transition-colors sm:text-base ${
                active
                  ? 'border-brand bg-brand-soft text-brand'
                  : 'border-border bg-canvas text-ink hover:bg-surface-subtle'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {saved ? (
        <p className="mt-3 rounded-xl bg-brand-soft px-3.5 py-2.5 text-base font-medium text-brand">
          {t.groundTruthLogged(
            t.groundTruthOptions[saved.level],
            formatTimeInZone(saved.atIso, timeZone, language),
          )}
        </p>
      ) : null}
    </section>
  );
}
