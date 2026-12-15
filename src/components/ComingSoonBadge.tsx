// The "coming soon" treatment used across the app: anything that is not built
// yet is shown as a quiet, visibly inactive control instead of a button that
// looks live and does nothing when it is pressed.
import type { ReactNode } from 'react';

interface ComingSoonBadgeProps {
  label?: ReactNode;
  className?: string;
}

export function ComingSoonBadge({ label = 'Coming soon', className = '' }: ComingSoonBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide bg-slate-100 text-slate-500 border border-slate-200 dark:bg-slate-800/70 dark:text-slate-400 dark:border-slate-700 whitespace-nowrap ${className}`}
    >
      <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500" />
      {label}
    </span>
  );
}

interface ComingSoonButtonProps {
  children: ReactNode;
  label?: ReactNode;
  hint?: ReactNode;
  className?: string;
}

// A button that reads as disabled on purpose: no hover state, not-allowed
// cursor, aria-disabled and a short reason underneath.
export function ComingSoonButton({ children, label = 'Coming soon', hint, className = '' }: ComingSoonButtonProps) {
  return (
    <div className={className}>
      <button
        type="button"
        disabled
        aria-disabled="true"
        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400 cursor-not-allowed select-none"
      >
        <span>{children}</span>
        <ComingSoonBadge label={label} className="bg-white/70 dark:bg-slate-900/60" />
      </button>
      {hint ? <p className="mt-2 text-[11px] text-center text-slate-400 dark:text-slate-500">{hint}</p> : null}
    </div>
  );
}
