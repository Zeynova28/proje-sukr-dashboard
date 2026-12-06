'use client';

import Link from 'next/link';
import { Widget } from '@/components/ui/widget';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  LANDING_PLANS,
  LandingFooter,
  LandingHeader,
} from '@/components/landing/LandingShell';

export default function PlanlarPage() {
  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50">
      <LandingHeader />

      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="mb-10 text-center space-y-2">
          <h1 className="text-2xl font-bold tracking-tight sm:text-4xl">Planlar & Abonelik</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 sm:text-sm">
            İhtiyacınıza göre Ücretsiz, Bireysel veya Takım planlarından birini seçin.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
          {LANDING_PLANS.map((plan, idx) => (
            <Widget
              key={plan.name}
              index={idx}
              className={plan.highlight ? 'ring-2 ring-zinc-900 dark:ring-zinc-100' : ''}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">{plan.name}</h2>
                <Badge variant={plan.variant}>{plan.badge}</Badge>
              </div>
              <div className="mt-4 flex items-baseline gap-1">
                <span className="text-3xl font-bold tracking-tight">{plan.price}</span>
                <span className="text-xs text-zinc-500">{plan.period}</span>
              </div>
              <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">{plan.desc}</p>

              <ul className="mt-5 space-y-2 border-t border-zinc-100 dark:border-zinc-800 pt-4 text-xs text-zinc-700 dark:text-zinc-300">
                {plan.items.map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <span className="size-1.5 rounded-full bg-emerald-500" />
                    {item}
                  </li>
                ))}
              </ul>

              <Link href={plan.href} className="mt-6 block">
                <Button
                  variant={plan.highlight ? 'default' : 'outline'}
                  size="md"
                  className="w-full"
                >
                  {plan.cta}
                </Button>
              </Link>
            </Widget>
          ))}
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
