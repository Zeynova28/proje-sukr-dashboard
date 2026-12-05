'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  ArrowRight01Icon,
  Building01Icon,
  Calendar01Icon,
  File01Icon,
  HardHatIcon,
  Layers01Icon,
} from '@hugeicons/core-free-icons';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';

export const LANDING_FEATURES = [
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

export const LANDING_PLANS = [
  {
    name: 'Ücretsiz',
    price: '₺0',
    period: '/ay',
    badge: 'Başlangıç',
    variant: 'secondary' as const,
    highlight: false,
    desc: 'Sistemi incelemek ve hesap oluşturmak için.',
    items: ['Landing & hesap oluşturma', 'Plan yükseltme talebi', 'Dashboard erişimi kapalı'],
    cta: 'Ücretsiz Kayıt Ol',
    href: '/giris?mode=register',
  },
  {
    name: 'Bireysel',
    price: '₺1.490',
    period: '/ay',
    badge: 'Tekil Kullanıcı',
    variant: 'success' as const,
    highlight: true,
    desc: 'Bireysel mühendisler ve tekil şantiye takibi için tam erişim.',
    items: [
      'Sınırsız proje & blok takibi',
      'Blok × Kat imalat matrisi',
      'Sözleşme, maliyet & satın alma',
      'Günlük şantiye ajandası',
    ],
    cta: 'Bireysel Plan ile Başla',
    href: '/giris?mode=register&plan=individual',
  },
  {
    name: 'Takım',
    price: '₺3.990',
    period: '/ay',
    badge: 'Müteahhit + Ekip',
    variant: 'default' as const,
    highlight: false,
    desc: 'Müteahhit (Team Leader), Şef (Yönetici) ve İşçi ekip yönetimi.',
    items: [
      'Bireysel plandaki tüm özellikler',
      'Müteahhit → Takım Lideri yetkisi',
      'Şef → Yönetici & İşçi ekleme',
      'Proje bazlı ekip atamaları',
    ],
    cta: 'Takım Planına Geç',
    href: '/giris?mode=register&plan=team',
  },
];

const LANDING_NAV = [
  { href: '/', label: 'Ana Sayfa' },
  { href: '/ozellikler', label: 'Özellikler' },
  { href: '/planlar', label: 'Planlar' },
  { href: '/blog', label: 'Blog' },
  { href: '/iletisim', label: 'İletişim' },
];

export function useLandingAuth() {
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setLoggedIn(Boolean(data.session?.user));
    });
  }, []);

  return loggedIn;
}

export function LandingHeader() {
  const pathname = usePathname();
  const loggedIn = useLandingAuth();

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900">
            <HugeiconsIcon icon={HardHatIcon} size={16} />
          </div>
          <span className="text-sm font-semibold tracking-tight">Şantiye Paneli</span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {LANDING_NAV.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-zinc-100'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {loggedIn ? (
            <Link href="/overview">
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

      {/* Mobil Yatay Sekme Çubuğu */}
      <div className="flex items-center gap-1 overflow-x-auto border-t border-zinc-100 dark:border-zinc-800 px-4 py-1.5 md:hidden">
        {LANDING_NAV.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium ${
                active
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </header>
  );
}

export function LandingFooter() {
  return (
    <footer className="border-t border-zinc-200 dark:border-zinc-800 py-8 text-xs text-zinc-500">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
        <span>© 2026 Şantiye Yönetim Paneli — Tüm hakları saklıdır.</span>
        <div className="flex flex-wrap items-center gap-4">
          {LANDING_NAV.map((item) => (
            <Link key={item.href} href={item.href} className="hover:text-zinc-900 dark:hover:text-zinc-200">
              {item.label}
            </Link>
          ))}
        </div>
      </div>
    </footer>
  );
}
