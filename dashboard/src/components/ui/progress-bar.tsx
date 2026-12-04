'use client';

import { motion, useReducedMotion } from 'motion/react';

export type ProgressTone = 'green' | 'amber' | 'blue' | 'zinc' | 'rose';

const TONE_CLASSES: Record<ProgressTone, string> = {
  green: 'bg-emerald-500',
  amber: 'bg-amber-500',
  blue: 'bg-blue-600',
  zinc: 'bg-zinc-900 dark:bg-zinc-200',
  rose: 'bg-rose-500',
};

interface ProgressBarProps {
  /** 0 - 100 arası yüzde değeri */
  value: number;
  tone?: ProgressTone;
  delay?: number;
  height?: 'sm' | 'md';
  className?: string;
}

/** Panora tarzı spring animasyonlu ilerleme çubuğu */
export function ProgressBar({
  value,
  tone = 'zinc',
  delay = 0.08,
  height = 'md',
  className = '',
}: ProgressBarProps) {
  const reduce = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, value));
  const hClass = height === 'sm' ? 'h-1.5' : 'h-2';

  return (
    <div className={`w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800 ${hClass} ${className}`}>
      <motion.div
        className={`h-full rounded-full ${TONE_CLASSES[tone]}`}
        initial={reduce ? { width: `${clamped}%` } : { width: '0%' }}
        animate={{ width: `${clamped}%` }}
        transition={{
          delay,
          duration: 0.75,
          ease: [0.22, 1, 0.36, 1],
        }}
      />
    </div>
  );
}
