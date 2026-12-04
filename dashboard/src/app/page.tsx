'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowRight01Icon,
  Building01Icon,
  Calendar01Icon,
  CheckmarkBadge01Icon,
  File01Icon,
  HardHatIcon,
  Layers01Icon,
  SparklesIcon,
} from '@hugeicons/core-free-icons';
import { supabase } from '@/lib/supabase';
import { Widget, WidgetHeader } from '@/components/ui/widget';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { ProgressBar } from '@/components/ui/progress-bar';

const FEATURES = [
  {
    icon: Building01Icon,
    tint: 'blue' as const,
    title: 'Blok Bazlı İlerleme',
    sub: 'Anlık şantiye özeti',
    desc: 'Her blok için devam eden ve planlanan işleri kartlarda takip edin, ilerlemeyi tek bakışta görün.',
  },
  {
    icon: Layers01Icon,
    tint: 'amber' as const,
    title: 'Blok × Kat Matrisi',
    sub: 'Kaba, İnce, Mekanik, Elektrik',
    desc: 'Kat ve imalat bazlı işaretleme ile %30 / %35 / %20 / %15 ağırlıklı gerçek ilerleme hesaplayın.',
  },
  {
    icon: File01Icon,
    tint: 'purple' as const,
    title: 'Sözleşmeler & Taşeronlar',
    sub: 'İrtibat ve kapsam yönetimi',
    desc: 'Yapılan ve kalan taşeron sözleşmelerini, irtibat numaralarını tek tıkla güncelleyin.',
  },
  {
    icon: Calendar01Icon,
    tint: 'green' as const,
    title: 'Haftalık Karşılaştırma',
    sub: 'Dönemsel fark analizi',
    desc: 'Önceki haftalara göre blok bazlı ilerleme farklarını ve hız trendini otomatik izleyin.',
  },
];

const PLANS = [
  {
    name: 'Başlangıç',
    price: '₺0',
    period: '/ay',
    badge: 'Ücretsiz',
    variant: 'secondary' as const,
    highlight: false,
    desc: 'Sistemi incelemek ve hesap oluşturmak için.',
    items: ['Landing & hesap oluşturma', 'Plan yükseltme talebi', 'Dashboard erişimi kapalı'],
    cta: 'Ücretsiz Kayıt Ol',
    href: '/giris?mode=register',
  },
  {
    name: 'Pro',
    price: '₺1.490',
    period: '/ay',
    badge: 'Önerilen',
    variant: 'success' as const,
    highlight: true,
    desc: 'Aktif şantiyeler ve mühendislik ekipleri için tam erişim.',
    items: [
      'Sınırsız proje & blok takibi',
      'Blok × Kat imalat matrisi',
      'Sözleşme & taşeron yönetimi',
      'Haftalık ilerleme karşılaştırması',
    ],
    cta: 'Pro Plan ile Başla',
    href: '/giris?mode=register&plan=pro',
  },
  {
    name: 'Kurumsal',
    price: '₺3.990',
    period: '/ay',
    badge: 'Çoklu Şantiye',
    variant: 'default' as const,
    highlight: false,
    desc: 'Büyük ölçekli inşaat firmaları ve çoklu şantiye merkezleri.',
    items: [
      'Pro plandaki tüm özellikler',
      'Çoklu yönetici & ekip erişimi',
      'Öncelikli destek ve kurulum',
      'Özel şablon & raporlama',
    ],
    cta: 'Kurumsal Başvuru',
    href: '/giris?mode=register&plan=enterprise',
  },
];

export default function LandingPage() {
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setLoggedIn(Boolean(data.session?.user));
    });
  }, []);

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50">
      {/* Üst Menü */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900">
              <HugeiconsIcon icon={HardHatIcon} size={16} />
            </div>
            <span className="text-sm font-semibold tracking-tight">Şantiye Paneli</span>
          </div>

          <nav className="hidden items-center gap-6 text-xs font-medium text-zinc-600 dark:text-zinc-400 md:flex">
            <a href="#ozellikler" className="hover:text-zinc-950 dark:hover:text-zinc-100">
              Özellikler
            </a>
            <a href="#planlar" className="hover:text-zinc-950 dark:hover:text-zinc-100">
              Planlar
            </a>
          </nav>

          <div className="flex items-center gap-2">
            {loggedIn ? (
              <Link href="/panel">
                <Button variant="default" size="sm">
                  Panele Git
                  <HugeiconsIcon icon={ArrowRight01Icon} size={14} />
                </Button>
              </Link>
            ) : (
              <>
                <Link href="/giris">
                  <Button variant="ghost" size="sm">
                    Giriş Yap
                  </Button>
                </Link>
                <Link href="/giris?mode=register">
                  <Button variant="default" size="sm">
                    Kayıt Ol
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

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
              <Link href={loggedIn ? '/panel' : '/giris?mode=register'}>
                <Button variant="default" size="md">
                  {loggedIn ? 'Dashboard’a Geç' : 'Hemen Başla'}
                  <HugeiconsIcon icon={ArrowRight01Icon} size={15} />
                </Button>
              </Link>
              <a href="#planlar">
                <Button variant="outline" size="md">
                  Planları İncele
                </Button>
              </a>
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
      <section id="ozellikler" className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40 py-14 sm:py-18">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-8 max-w-xl">
            <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
              Şantiye yönetimi için ihtiyacınız olan her modül
            </h2>
            <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400 sm:text-sm">
              Masaüstünde tam kontrol, sahada mobil uyumlu hızlı kullanım.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f, idx) => (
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
        </div>
      </section>

      {/* Fiyatlandırma / Planlar */}
      <section id="planlar" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="mb-10 text-center">
          <h2 className="text-xl font-bold tracking-tight sm:text-2xl">Planlar & Abonelik</h2>
          <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400 sm:text-sm">
            Dashboard erişimi aktif ücretli plana (Pro veya Kurumsal) sahip kullanıcılar içindir.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {PLANS.map((plan, idx) => (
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

      <footer className="border-t border-zinc-200 dark:border-zinc-800 py-6 text-center text-xs text-zinc-500">
        © {new Date().getFullYear()} Şantiye Yönetim Paneli — Tüm hakları saklıdır.
      </footer>
    </div>
  );
}
