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
import { ArrowUp, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  DEFAULT_IMPRINT,
  loadSiteConfig,
  SITE_CONFIG_UPDATED_EVENT,
  type CompanyImprintConfig,
} from '@/lib/siteConfig';
import { LEGAL_PAGES } from '@/lib/cms/legalCatalog';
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
    desc: 'Yapılan ve kalan taşeron sözleşmelerini, sözleşme bedellerini ve irtibat numaralarını tek tıkla yönetin.',
  },
  {
    icon: Calendar01Icon,
    tint: 'green' as const,
    title: 'Haftalık Karşılaştırma',
    sub: 'Dönemsel fark analizi',
    desc: 'Önceki haftalara göre blok bazlı ilerleme farklarını ve saha hız trendini otomatik izleyin.',
  },
];

export const LANDING_PLANS = [
  {
    id: 'free',
    name: 'Ücretsiz',
    monthlyPrice: '₺0',
    annualPrice: '₺0',
    price: '₺0',
    period: '/ay',
    badge: 'Başlangıç',
    variant: 'secondary' as const,
    highlight: false,
    desc: 'Sistemi incelemek, demo görmek ve hesap oluşturmak için.',
    items: [
      'Hesap oluşturma & ön inceleme',
      'Standart şantiye şablonu inceleme',
      'Plan yükseltme ve demo talebi',
      'Dashboard erişimi ücretli planda açılır',
    ],
    cta: 'Ücretsiz Kayıt Ol',
    href: '/giris?mode=register',
  },
  {
    id: 'individual',
    name: 'Bireysel',
    monthlyPrice: '₺1.490',
    annualPrice: '₺1.190',
    price: '₺1.490',
    period: '/ay',
    badge: 'Tekil Mühendis',
    variant: 'success' as const,
    highlight: false,
    desc: 'Bireysel şantiye şefleri ve proje mühendisleri için tam erişim.',
    items: [
      'Sınırsız proje & blok takibi',
      'Blok × Kat ağırlıklı imalat matrisi',
      'Sözleşme, maliyet & satın alma',
      'Günlük şantiye ajandası (03:00 kilidi)',
      'Excel içe / dışa aktarım',
    ],
    cta: 'Bireysel Planla Başla',
    href: '/giris?mode=register&plan=individual',
  },
  {
    id: 'team',
    name: 'Takım',
    monthlyPrice: '₺3.990',
    annualPrice: '₺3.190',
    price: '₺3.990',
    period: '/ay',
    badge: 'En Popüler · Ekip',
    variant: 'default' as const,
    highlight: true,
    desc: 'Müteahhit (Team Leader), Şef (Yönetici) ve İşçi rol yönetimi.',
    items: [
      'Bireysel plandaki tüm modüller',
      'Müteahhit → Takım Lideri tam kontrol',
      'Şef → Yönetici & İşçi atamaları',
      'Proje bazlı rol ve yetki izolasyonu',
      'Satın alma onay akışı & öncelikli destek',
    ],
    cta: 'Takım Planına Geç',
    href: '/giris?mode=register&plan=team',
  },
  {
    id: 'enterprise',
    name: 'Kurumsal',
    monthlyPrice: 'Özel',
    annualPrice: 'Özel',
    price: 'Özel',
    period: '/teklif',
    badge: 'Holding & Büyük Proje',
    variant: 'outline' as const,
    highlight: false,
    desc: 'Çoklu şantiye grubu, özel ERP entegrasyonu ve SLA garantisi.',
    items: [
      'Sınırsız şantiye & kullanıcı koltuğu',
      'Özel domain, marka ve logo uyarlama',
      'Yerinde eğitim & veri taşıma desteği',
      'Özel KVKK veri işleme sözleşmesi',
    ],
    cta: 'Teklif Al',
    href: '/iletisim',
  },
];

const LANDING_NAV = [
  { href: '/', label: 'Ana Sayfa' },
  { href: '/ozellikler', label: 'Özellikler' },
  { href: '/planlar', label: 'Planlar' },
  { href: '/blog', label: 'Blog' },
  { href: '/iletisim', label: 'İletişim' },
  { href: '/kunye', label: 'Künye' },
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
    <header className="sticky top-0 z-40 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm shadow-blue-600/25">
            <HugeiconsIcon icon={HardHatIcon} size={18} />
          </div>
          <div className="leading-tight">
            <span className="block text-sm font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Şantiyem Paneli
            </span>
            <span className="hidden text-[10px] font-medium text-zinc-500 sm:block">
              Construction Workspace OS
            </span>
          </div>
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
              <Button variant="default" size="sm" className="!bg-blue-600 !border-blue-600 !text-white hover:!bg-blue-700">
                Şantiyem Paneline Git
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
                <Button
                  variant="default"
                  size="sm"
                  className="!bg-blue-600 !border-blue-600 !text-white hover:!bg-blue-700 shadow-sm shadow-blue-600/20"
                >
                  Ücretsiz Başla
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
  const [imprint, setImprint] = useState<CompanyImprintConfig>(DEFAULT_IMPRINT);

  useEffect(() => {
    const sync = () => setImprint(loadSiteConfig().imprint);
    const id = setTimeout(sync, 0);
    window.addEventListener(SITE_CONFIG_UPDATED_EVENT, sync);
    return () => {
      clearTimeout(id);
      window.removeEventListener(SITE_CONFIG_UPDATED_EVENT, sync);
    };
  }, []);

  return (
    <footer className="bg-zinc-950 text-zinc-300 border-t border-zinc-800">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-16">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Marka & Şirket Künyesi Özeti */}
          <div className="space-y-5 lg:col-span-4">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
                <HugeiconsIcon icon={HardHatIcon} size={18} />
              </div>
              <span className="text-base font-bold tracking-tight text-white">
                {imprint.brandName}
              </span>
            </Link>
            <p className="max-w-sm text-xs leading-relaxed text-zinc-400">
              Blok &amp; kat bazlı imalat matrisi, günlük şantiye ajandası, taşeron sözleşmeleri,
              maliyet kontrolü ve satın alma süreçlerini tek workspace’te birleştiren şantiye
              işletim sistemi.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {['KVKK Uyumlu', 'AES-256 Güvenlik', 'PWA Mobil Hazır', '%99.9 Uptime'].map(
                (badge) => (
                  <span
                    key={badge}
                    className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[10px] font-medium text-zinc-400"
                  >
                    <ShieldCheck className="h-3 w-3 text-emerald-500" />
                    {badge}
                  </span>
                )
              )}
            </div>

            <div className="space-y-2 border-t border-zinc-800/80 pt-4 text-xs text-zinc-400">
              <div className="font-semibold text-zinc-200">{imprint.companyName}</div>
              <div className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500" />
                <span>
                  {imprint.address}, {imprint.cityCountry}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                <a href={`mailto:${imprint.email}`} className="hover:text-white">
                  {imprint.email}
                </a>
              </div>
              {imprint.phone && (
                <div className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                  <a href={`tel:${imprint.phone}`} className="hover:text-white">
                    {imprint.phone}
                  </a>
                </div>
              )}
              <div className="text-[11px] text-zinc-500 font-mono">
                MERSİS: {imprint.mersisNo} · VKN: {imprint.taxNumber}
              </div>
            </div>
          </div>

          {/* Link Sütunları */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-8">
            <div>
              <h4 className="mb-4 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Platform
              </h4>
              <ul className="space-y-2.5 text-xs">
                <li>
                  <Link href="/" className="hover:text-white transition-colors">
                    Ana Sayfa
                  </Link>
                </li>
                <li>
                  <Link href="/ozellikler" className="hover:text-white transition-colors">
                    Özellikler &amp; Modüller
                  </Link>
                </li>
                <li>
                  <Link href="/planlar" className="hover:text-white transition-colors">
                    Planlar &amp; Fiyatlandırma
                  </Link>
                </li>
                <li>
                  <Link href="/blog" className="hover:text-white transition-colors">
                    Blog &amp; Duyurular
                  </Link>
                </li>
                <li>
                  <Link href="/p/hakkimizda" className="hover:text-white transition-colors">
                    Hakkımızda
                  </Link>
                </li>
                <li>
                  <Link href="/iletisim" className="hover:text-white transition-colors">
                    İletişim &amp; Demo
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="mb-4 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Şantiyem Workspace
              </h4>
              <ul className="space-y-2.5 text-xs">
                <li>
                  <Link href="/ozellikler" className="hover:text-white transition-colors">
                    Blok &amp; Kat İmalat Matrisi
                  </Link>
                </li>
                <li>
                  <Link href="/ozellikler" className="hover:text-white transition-colors">
                    Şantiye Günlüğü &amp; Ajanda
                  </Link>
                </li>
                <li>
                  <Link href="/ozellikler" className="hover:text-white transition-colors">
                    Maliyet &amp; Bütçe Analizi
                  </Link>
                </li>
                <li>
                  <Link href="/ozellikler" className="hover:text-white transition-colors">
                    Taşeron &amp; Sözleşmeler
                  </Link>
                </li>
                <li>
                  <Link href="/ozellikler" className="hover:text-white transition-colors">
                    Satın Alma Talepleri
                  </Link>
                </li>
                <li>
                  <Link href="/admin?tab=page-editor" className="hover:text-white transition-colors">
                    Sayfa Yöneticisi (Admin)
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="mb-4 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Yasal &amp; Şirket Künyesi
              </h4>
              <ul className="space-y-2.5 text-xs">
                {LEGAL_PAGES.map((item) => (
                  <li key={item.key}>
                    <Link href={item.path} className="hover:text-white transition-colors">
                      {item.navLabel}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Alt Telif Şeridi */}
        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-zinc-800/80 pt-6 text-[11px] text-zinc-500 sm:flex-row">
          <span>
            © 2026 {imprint.brandName} · {imprint.companyName}. Tüm hakları saklıdır.
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/kunye" className="hover:text-zinc-200">
              Künye
            </Link>
            <Link href="/gizlilik-politikasi" className="hover:text-zinc-200">
              Gizlilik &amp; KVKK
            </Link>
            <Link href="/kullanim-kosullari" className="hover:text-zinc-200">
              Koşullar
            </Link>
            <Link href="/cerez-politikasi" className="hover:text-zinc-200">
              Çerezler
            </Link>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              aria-label="Yukarı çık"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-800 text-zinc-400 transition hover:border-zinc-600 hover:text-white cursor-pointer"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
