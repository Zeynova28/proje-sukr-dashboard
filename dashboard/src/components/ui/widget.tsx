'use client';

import { motion, useReducedMotion } from 'motion/react';
import { type ReactNode, useState } from 'react';

export type WidgetTint =
  | 'zinc'
  | 'blue'
  | 'teal'
  | 'green'
  | 'amber'
  | 'orange'
  | 'red'
  | 'purple';

const CHIP_FILL: Record<WidgetTint, string> = {
  zinc: 'bg-zinc-900 text-white',
  blue: 'bg-blue-600 text-white',
  teal: 'bg-teal-600 text-white',
  green: 'bg-emerald-600 text-white',
  amber: 'bg-amber-500 text-white',
  orange: 'bg-orange-500 text-white',
  red: 'bg-rose-600 text-white',
  purple: 'bg-violet-600 text-white',
};

export interface WidgetProps {
  index?: number;
  pressable?: boolean;
  onPress?: () => void;
  className?: string;
  label?: string;
  children: ReactNode;
}

/**
 * Panora referanslı animasyonlu Widget kabuğu:
 * Staggered entrance, hover lift, tap press ve yumuşak yüzey halkası.
 */
export function Widget({
  index = 0,
  pressable = false,
  onPress,
  className = '',
  label,
  children,
}: WidgetProps) {
  const reduce = useReducedMotion();
  const [landed, setLanded] = useState(false);

  return (
    <motion.article
      aria-label={label}
      className={`relative isolate min-w-0 rounded-2xl bg-white dark:bg-zinc-900 p-4 sm:p-5 ring-1 ring-zinc-200/80 dark:ring-zinc-800 shadow-[0_1px_3px_rgba(0,0,0,0.03)] transition-shadow hover:shadow-[0_8px_24px_-6px_rgba(0,0,0,0.08)] dark:hover:shadow-[0_8px_24px_-6px_rgba(0,0,0,0.4)] ${
        pressable ? 'cursor-pointer' : ''
      } ${className}`}
      initial={reduce ? false : { opacity: 0, y: 16, scale: 0.97, filter: 'blur(4px)' }}
      animate={{
        opacity: 1,
        y: 0,
        scale: 1,
        filter: 'blur(0px)',
        transitionEnd: { filter: 'none' },
        transition: {
          delay: landed ? 0 : 0.05 * index,
          type: 'spring',
          stiffness: 260,
          damping: 26,
        },
      }}
      onAnimationComplete={() => setLanded(true)}
      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
      whileHover={reduce ? undefined : { y: -3 }}
      whileTap={pressable && !reduce ? { scale: 0.98 } : undefined}
      onClick={onPress}
    >
      {children}
    </motion.article>
  );
}

export function WidgetHeader({
  icon,
  title,
  subtitle,
  tint = 'zinc',
  extra,
}: {
  icon?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  tint?: WidgetTint;
  extra?: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5">
      {icon ? (
        <span
          className={`grid size-7 shrink-0 place-items-center rounded-full ${CHIP_FILL[tint]}`}
        >
          {icon}
        </span>
      ) : null}
      <div className="min-w-0 flex-1 leading-tight">
        <div className="truncate text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">{title}</div>
        {subtitle ? <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">{subtitle}</div> : null}
      </div>
      {extra}
    </div>
  );
}
