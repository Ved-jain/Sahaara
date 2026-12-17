import { AlertCircle, RefreshCw } from 'lucide-react';
import type { Translations } from '../i18n/translations';

export function DashboardSkeleton({ message }: { message: string }) {
  return (
    <div aria-busy="true" aria-label={message} className="space-y-4">
      <div className="rounded-2xl border border-border bg-surface p-5">
        <p className="text-base font-semibold text-ink-muted">{message}</p>
        <div className="mt-4 h-7 w-40 animate-pulse rounded-full bg-surface-subtle" />
        <div className="mt-3 h-8 w-4/5 animate-pulse rounded-lg bg-surface-subtle" />
        <div className="mt-2 h-16 w-full animate-pulse rounded-lg bg-surface-subtle" />
        <div className="mt-4 h-14 w-full animate-pulse rounded-xl bg-surface-subtle" />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[0, 1, 2, 3].map(idx => (
          <div
            key={idx}
            className="h-32 animate-pulse rounded-2xl border border-border bg-surface"
          />
        ))}
      </div>
    </div>
  );
}

export function ErrorBanner({
  message,
  t,
  onRetry,
}: {
  message: string;
  t: Translations;
  onRetry: () => void;
}) {
  return (
    <section
      role="alert"
      className="rounded-2xl border-2 border-consider-border bg-consider-bg p-5 text-consider-ink"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-6 w-6 shrink-0 text-consider-badge" aria-hidden="true" />
        <div className="space-y-2">
          <h2 className="text-xl font-bold">{t.errorHeading}</h2>
          <p className="text-base leading-relaxed">{message}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-consider-badge px-5 text-base font-bold text-white transition-colors hover:bg-[#991B1B]"
      >
        <RefreshCw className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>{t.tryAgainButton}</span>
      </button>
    </section>
  );
}
