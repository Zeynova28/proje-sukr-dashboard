'use client';

import Link from 'next/link';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon, SparklesIcon } from '@hugeicons/core-free-icons';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  LANDING_FEATURES,
  LandingFooter,
  LandingHeader,
  useLandingAuth,
} from '@/components/landing/LandingShell';

export default function OzelliklerPage() {
  const loggedIn = useLandingAuth();

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50">
      <LandingHeader />

      <main className="mx-auto max-w-6xl space-y-10 px-4 py-12 sm:px-6 sm:py-16">
        <div className="max-w-2xl space-y-3">
          <Badge variant="success">
            <HugeiconsIcon icon={SparklesIcon} size={12} />
            Özellikler & Modüller
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight sm:text-4xl">
            Şantiye yönetimi için tek merkezli modüler yapı
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Şantiye günlüğünden imalat matrisine, satın alma taleplerinden taşeron sözleşmelerine kadar tüm süreçler tek bir URL yapısı ve hızlı arayüzle yönetilir.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {LANDING_FEATURES.map((f, idx) => (
            <Widget key={f.title} index={idx}>
              <WidgetHeader
                icon={<HugeiconsIcon icon={f.icon} size={16} />}
                title={f.title}
                subtitle={f.sub}
                tint={f.tint}
              />
              <p className="mt-3 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-sm">
                {f.desc}
              </p>
            </Widget>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link href={loggedIn ? '/overview' : '/giris?mode=register'}>
            <Button variant="default" size="md">
              {loggedIn ? 'Panele Geç' : 'Hemen Başla'}
              <HugeiconsIcon icon={ArrowRight01Icon} size={15} />
            </Button>
          </Link>
          <Link href="/planlar">
            <Button variant="outline" size="md">
              Planları Karşılaştır
            </Button>
          </Link>
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
