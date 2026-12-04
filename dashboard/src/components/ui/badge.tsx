import * as React from 'react';

type BadgeVariant = 'default' | 'secondary' | 'success' | 'warning' | 'outline';

const badgeClasses: Record<BadgeVariant, string> = {
  default: 'bg-zinc-900 text-zinc-50 border-zinc-900',
  secondary: 'bg-zinc-100 text-zinc-700 border-zinc-200',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-700 border-amber-200',
  outline: 'bg-white text-zinc-700 border-zinc-200',
};

export function Badge({
  variant = 'secondary',
  className = '',
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${badgeClasses[variant]} ${className}`}
      {...props}
    />
  );
}
