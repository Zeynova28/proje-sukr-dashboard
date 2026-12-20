import * as React from 'react';

type BadgeVariant = 'default' | 'secondary' | 'success' | 'warning' | 'destructive' | 'outline';

const badgeClasses: Record<BadgeVariant, string> = {
  default: 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100',
  secondary: 'bg-zinc-700 text-white border-zinc-700 dark:bg-zinc-700 dark:text-white dark:border-zinc-600',
  success: 'bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-600 dark:text-white dark:border-emerald-500',
  warning: 'bg-amber-500 text-white border-amber-500 dark:bg-amber-500 dark:text-white dark:border-amber-400',
  destructive: 'bg-rose-600 text-white border-rose-600 dark:bg-rose-600 dark:text-white dark:border-rose-500',
  outline: 'bg-zinc-800 text-white border-zinc-700 dark:bg-zinc-800 dark:text-white dark:border-zinc-700',
};

export function Badge({
  variant = 'secondary',
  className = '',
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badgeClasses[variant]} ${className}`}
      {...props}
    />
  );
}
