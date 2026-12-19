import { Home } from 'lucide-react';
import type { Translations } from '../i18n/translations';

interface IndoorAlternativeCardProps {
  t: Translations;
}

export function IndoorAlternativeCard({ t }: IndoorAlternativeCardProps) {
  return (
    <section
      aria-label={t.indoorPlanTitle}
      className="rounded-2xl border border-favourable-border bg-favourable-bg/65 p-5 text-ink"
    >
      <div className="flex items-start gap-3">
        <div
          aria-hidden="true"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-surface text-favourable-badge"
        >
          <Home className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-ink">{t.indoorPlanTitle}</h2>
          <p className="mt-0.5 text-base leading-snug text-ink-muted">{t.indoorPlanSubtitle}</p>
        </div>
      </div>

      <ul className="mt-3.5 space-y-2 rounded-xl bg-surface px-4 py-3.5 text-base text-ink">
        {t.indoorPlanItems.map(item => (
          <li key={item} className="flex items-start gap-2.5">
            <span aria-hidden="true" className="mt-2.5 h-2 w-2 shrink-0 rounded-full bg-favourable-badge" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
