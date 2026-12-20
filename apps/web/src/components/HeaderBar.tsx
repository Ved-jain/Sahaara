import { Sun } from 'lucide-react';
import type { Language } from '../api/types';
import type { Translations } from '../i18n/translations';

interface HeaderBarProps {
  language: Language;
  t: Translations;
  onLanguageChange: (language: Language) => void;
  disabled?: boolean;
}

export function HeaderBar({ language, t, onLanguageChange, disabled = false }: HeaderBarProps) {
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand text-white"
            aria-hidden="true"
          >
            <Sun className="h-6 w-6" strokeWidth={2.2} />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-bold leading-snug text-ink">{t.appName}</h1>
            <p className="text-sm font-medium leading-snug text-ink-muted">{t.appSubtitle}</p>
          </div>
        </div>

        <div
          role="group"
          aria-label={t.languageSwitchLabel}
          className="inline-flex shrink-0 rounded-xl border border-border bg-surface-subtle p-1"
        >
          <button
            type="button"
            disabled={disabled}
            aria-pressed={language === 'hi'}
            onClick={() => onLanguageChange('hi')}
            lang="hi"
            className={`min-h-12 rounded-lg px-3 text-base font-semibold transition-colors ${
              language === 'hi'
                ? 'bg-brand text-white'
                : 'text-ink hover:bg-surface disabled:opacity-60'
            }`}
          >
            {t.hindiLabel}
          </button>
          <button
            type="button"
            disabled={disabled}
            aria-pressed={language === 'en'}
            onClick={() => onLanguageChange('en')}
            lang="en"
            className={`min-h-12 rounded-lg px-3 text-base font-semibold transition-colors ${
              language === 'en'
                ? 'bg-brand text-white'
                : 'text-ink hover:bg-surface disabled:opacity-60'
            }`}
          >
            {t.englishLabel}
          </button>
        </div>
      </div>
    </header>
  );
}
