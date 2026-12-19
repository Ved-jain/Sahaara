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
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur-sm"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto grid max-w-[540px] grid-cols-4 gap-1 px-2 py-1.5">
        {tabs.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onSelectTab(id)}
              className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-xs font-bold transition-colors sm:text-sm ${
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
