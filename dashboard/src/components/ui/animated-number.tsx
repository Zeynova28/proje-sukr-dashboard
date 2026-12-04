'use client';

import NumberFlow, { type Format } from '@number-flow/react';

export interface AnimatedNumberProps {
  value: number;
  format?: Format;
  prefix?: string;
  suffix?: string;
  locales?: string;
  className?: string;
}

/** Panora / Apple tarzı dönen rakam animasyonu */
export function AnimatedNumber({
  value,
  format,
  prefix,
  suffix,
  locales = 'tr-TR',
  className = '',
}: AnimatedNumberProps) {
  return (
    <NumberFlow
      value={value}
      format={format}
      prefix={prefix}
      suffix={suffix}
      locales={locales}
      className={`tabular-nums ${className}`}
      transformTiming={{ duration: 700, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}
      spinTiming={{ duration: 700, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}
    />
  );
}
