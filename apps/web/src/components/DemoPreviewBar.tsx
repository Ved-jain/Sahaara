import { RotateCcw, Sparkles } from 'lucide-react';
import type { DemoScenarioId } from '../data/demoScenarios';
import type { Translations } from '../i18n/translations';

interface DemoActiveBannerProps {
  t: Translations;
  onExit: () => void;
}

export function DemoActiveBanner({ t, onExit }: DemoActiveBannerProps) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-caution-border bg-sun-soft px-3.5 py-2.5 text-sm font-semibold text-caution-ink"
    >
      <span>{t.demoActiveBanner}</span>
      <button
        type="button"
        onClick={onExit}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-surface px-3 font-bold text-brand hover:bg-brand-soft"
      >
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
        <span>{t.demoExitButton}</span>
      </button>
    </div>
  );
}

interface DemoPreviewBarProps {
  scenario: DemoScenarioId;
  t: Translations;
  onChange: (next: DemoScenarioId) => void;
}

export function DemoPreviewBar({ scenario, t, onChange }: DemoPreviewBarProps) {
  const options: { id: DemoScenarioId; label: string }[] = [
    { id: 'live', label: t.demoLiveOption },
    { id: 'dense_fog', label: t.demoFogOption },
    { id: 'clear_sun', label: t.demoClearOption },
  ];

  return (
    <section
      aria-label={t.demoModeLabel}
      className="rounded-2xl border border-border bg-surface p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-ink">
          <Sparkles className="h-4 w-4 text-sun" aria-hidden="true" />
          <span>{t.demoModeLabel}</span>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t.demoModeLabel}>
          {options.map(item => {
            const active = scenario === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChange(item.id)}
                className={`min-h-11 rounded-xl border px-3 py-1.5 text-sm font-semibold transition-colors ${
                  active
                    ? 'border-brand bg-brand text-white'
                    : 'border-border bg-canvas text-ink hover:bg-brand-soft'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
