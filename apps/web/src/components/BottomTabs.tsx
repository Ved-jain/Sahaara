import { Compass, Navigation, Settings, Users } from 'lucide-react';
import type { Translations } from '../i18n/translations';

export type AppTab = 'today' | 'walk' | 'family' | 'settings';

interface BottomTabsProps {
  activeTab: AppTab;
  t: Translations;
  onSelectTab: (tab: AppTab) => void;
}

export function BottomTabs({ activeTab, t, onSelectTab }: BottomTabsProps) {
  const tabs: Array<{ id: AppTab; label: string; Icon: typeof Compass }> = [
    { id: 'today', label: t.tabToday, Icon: Compass },
    { id: 'walk', label: t.tabWalk, Icon: Navigation },
    { id: 'family', label: t.tabFamily, Icon: Users },
    { id: 'settings', label: t.tabSettings, Icon: Settings },
  ];

  return (
    <nav
      aria-label={t.mainTabsLabel}
      className="z-40 border-border bg-surface/95 backdrop-blur-sm max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:border-t max-md:pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:z-30 md:border-b"
    >
      <div className="mx-auto grid max-w-6xl grid-cols-4 gap-1 px-2 py-1.5 sm:px-6 md:flex md:items-center md:gap-2 md:py-2.5 lg:px-8">
        {tabs.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onSelectTab(id)}
              className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-xs font-bold transition-colors sm:text-sm md:min-h-11 md:flex-row md:gap-2 md:px-5 md:py-2 md:text-base ${
                active
                  ? 'bg-brand text-white'
                  : 'text-ink-muted hover:bg-surface-subtle hover:text-ink'
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
              <span className="leading-tight">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
