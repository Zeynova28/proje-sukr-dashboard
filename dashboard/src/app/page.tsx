'use client';

import Link from 'next/link';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowRight01Icon,
  Building01Icon,
  CheckmarkBadge01Icon,
  SparklesIcon,
} from '@hugeicons/core-free-icons';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { ProgressBar } from '@/components/ui/progress-bar';
import { ERP_MODULES } from '@/lib/erpModules';
import {
  LANDING_FEATURES,
  LANDING_PLANS,
  LandingFooter,
  LandingHeader,
  useLandingAuth,
} from '@/components/landing/LandingShell';

export default function LandingPage() {
  const loggedIn = useLandingAuth();

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50">
      <LandingHeader />

      {/* Hero Bölümü */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-2">
          <div className="space-y-5">
            <Badge variant="success">
              <HugeiconsIcon icon={SparklesIcon} size={12} />
              İnşaat Mühendisleri İçin Akıllı Takip
            </Badge>
            <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-5xl sm:leading-[1.1]">
              Şantiye ilerlemesini karmaşık Excel’lerden kurtarın.
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-base">
              Tüm projelerinizi standart bir formatta yönetin: blok ve kat bazlı imalat matrisi,
              bölüm ağırlıklı ilerleme (%30 Kaba / %35 İnce / %20 Mekanik / %15 Elektrik), taşeron
              sözleşmeleri ve haftalık karşılaştırmalar tek panelde.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link href={loggedIn ? '/overview' : '/giris?mode=register'}>
                <Button variant="default" size="md">
                  {loggedIn ? 'Dashboard’a Geç' : 'Hemen Başla'}
                  <HugeiconsIcon icon={ArrowRight01Icon} size={15} />
                </Button>
              </Link>
              <Link href="/planlar">
                <Button variant="outline" size="md">
                  Planları İncele
                </Button>
              </Link>
            </div>
          </div>

          {/* Canlı Önizleme Widget Kartları */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Widget index={0}>
              <WidgetHeader
                icon={<HugeiconsIcon icon={CheckmarkBadge01Icon} size={15} />}
                title="A BLOK"
                subtitle="5 kat / bölüm"
                tint="green"
                extra={<Badge variant="success">İleri Safha</Badge>}
              />
              <div className="mt-4 text-3xl font-bold tracking-tight">
                <AnimatedNumber value={74.8} prefix="%" format={{ minimumFractionDigits: 1 }} />
              </div>
              <ProgressBar value={74.8} tone="green" className="mt-3" />
              <div className="mt-3 space-y-1 border-t border-zinc-100 dark:border-zinc-800 pt-2.5 text-[11px]">
                <div className="font-medium text-emerald-600 dark:text-emerald-400">
                  ● ASMA TAVAN DEVAM EDİYOR.
                </div>
                <div className="font-medium text-amber-600 dark:text-amber-400">
                  ○ PLANLANAN: SATEN ALÇI
                </div>
              </div>
            </Widget>

            <Widget index={1}>
              <WidgetHeader
                icon={<HugeiconsIcon icon={Building01Icon} size={15} />}
                title="C BLOK"
                subtitle="5 kat / bölüm"
                tint="amber"
                extra={<Badge variant="warning">Devam Ediyor</Badge>}
              />
              <div className="mt-4 text-3xl font-bold tracking-tight">
                <AnimatedNumber value={58.4} prefix="%" format={{ minimumFractionDigits: 1 }} />
              </div>
              <ProgressBar value={58.4} tone="amber" className="mt-3" />
              <div className="mt-3 grid grid-cols-2 gap-1.5 text-[10px]">
                <div className="flex justify-between rounded-md bg-zinc-50 dark:bg-zinc-800 px-2 py-1">
                  <span>Kaba</span>
                  <span className="font-mono font-semibold">%100</span>
                </div>
                <div className="flex justify-between rounded-md bg-zinc-50 dark:bg-zinc-800 px-2 py-1">
                  <span>İnce</span>
                  <span className="font-mono font-semibold">%62</span>
                </div>
              </div>
            </Widget>
          </div>
        </div>
      </section>

      {/* Özellikler */}
      <section className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 py-14 sm:py-18">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-xl">
              <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                Şantiye yönetimi için ihtiyacınız olan her modül
              </h2>
              <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400 sm:text-sm">
                Masaüstünde tam kontrol, sahada mobil uyumlu hızlı kullanım.
              </p>
            </div>
            <Link href="/ozellikler" className="text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:underline">
              Tüm özellikleri gör →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {LANDING_FEATURES.map((f, idx) => (
              <Widget key={f.title} index={idx}>
                <WidgetHeader
                  icon={<HugeiconsIcon icon={f.icon} size={15} />}
                  title={f.title}
                  subtitle={f.sub}
                  tint={f.tint}
                />
                <p className="mt-3 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {f.desc}
                </p>
              </Widget>
            ))}
          </div>

          {/* 12 İnşaat ERP Modülü Vitrini */}
          <div className="mt-14 pt-12 border-t border-zinc-200 dark:border-zinc-800">
            <div className="mb-8 max-w-2xl">
              <Badge variant="default" className="mb-3">
                12 Entegre Birim Modülü
              </Badge>
              <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                Firmanın her birimi için ayrı ekran, tek ortak kayıt
              </h2>
              <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400 sm:text-sm">
                İhtiyacınız olan modüllerle başlayın, büyüdükçe açın. Hepsi aynı projeyi, aynı pozu ve aynı maliyet merkezini kullanır.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {ERP_MODULES.map((mod, idx) => (
                <Link key={mod.key} href={`/moduller/${mod.key}`} className="block">
                  <Widget index={idx} pressable label={mod.title} className="h-full">
                    <WidgetHeader
                      icon={<HugeiconsIcon icon={mod.icon} size={15} />}
                      title={mod.title}
                      subtitle={mod.subtitle}
                      tint={mod.tint}
                    />
                    <p className="mt-3 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {mod.shortDesc}
                    </p>
                  </Widget>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Fiyatlandırma / Planlar */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="mb-10 text-center">
          <h2 className="text-xl font-bold tracking-tight sm:text-2xl">Planlar & Abonelik</h2>
          <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400 sm:text-sm">
            Dashboard erişimi aktif ücretli plana (Bireysel veya Takım) sahip kullanıcılar içindir.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {LANDING_PLANS.map((plan, idx) => (
            <Widget
              key={plan.name}
              index={idx}
              className={
                plan.highlight ? 'ring-2 ring-zinc-900 dark:ring-zinc-100' : ''
              }
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold">{plan.name}</h3>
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
      </section>

      <LandingFooter />
    </div>
  );
}
