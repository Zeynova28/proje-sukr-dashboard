'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardList,
  FileText,
  Layers,
  Map,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  LANDING_PLANS,
  LandingFooter,
  LandingHeader,
  useLandingAuth,
} from '@/components/landing/LandingShell';

const HERO_IMAGE =
  'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=2000&q=80';

const LIFECYCLE_STEPS = [
  {
    step: '01',
    badge: 'Proje & Blok Kurulumu',
    title: 'Excel’den dakikalar içinde standart matrise geçin',
    desc: 'Blok, kat ve imalat kalemlerini aktarın; Kaba (%30), İnce (%35), Mekanik (%20) ve Elektrik (%15) ağırlıkları otomatik kurulsun.',
    image:
      'https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&w=1000&q=80',
    metricLabel: 'A BLOK İLERLEME',
    metricValue: '%74,8',
    chip: '5 Kat · 4 Disiplin',
  },
  {
    step: '02',
    badge: 'Saha Günlüğü & Ekip',
    title: 'Şef, taşeron ve sahadaki tüm hareketi anlık izleyin',
    desc: 'Günlük personel, beton dökümü, hava durumu ve satın alma taleplerini 03:00 kilidiyle güvenle kayıt altına alın.',
    image:
      'https://images.unsplash.com/photo-1581094794329-c8112a89af12?auto=format&fit=crop&w=1000&q=80',
    metricLabel: 'AKTİF SAHA EKİBİ',
    metricValue: '48 Kişi',
    chip: '03:00 Otomatik Kilit',
  },
  {
    step: '03',
    badge: 'Maliyet & Teslim',
    title: 'Hakediş, bütçe ve haftalık farkı tek tıkla raporlayın',
    desc: 'Sözleşme bedellerini, nakit akışını ve haftalık ilerleme hızını yönetim kuruluna hazır grafiklerle sunun.',
    image:
      'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1000&q=80',
    metricLabel: 'BÜTÇE UYUMU',
    metricValue: '%98,4',
    chip: 'Haftalık Kıyas Hazır',
  },
];

const WORKSPACE_MODULES = [
  {
    no: '01',
    title: 'Blok & Kat Matrisi',
    tag: 'İmalat Takibi',
    desc: 'Kat ve iş kalemi bazında ağırlıklı gerçek ilerleme hesaplama.',
    icon: Layers,
    image:
      'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=800&q=80',
    stat: '%30 / %35 / %20 / %15',
  },
  {
    no: '02',
    title: 'Şantiye Günlüğü & Ajanda',
    tag: 'Günlük Kayıt',
    desc: 'Hava, beton metrajı, ekip mevcudu ve 03:00 değiştirilemez arşiv.',
    icon: CalendarDays,
    image:
      'https://images.unsplash.com/photo-1590650153855-d9e808231d41?auto=format&fit=crop&w=800&q=80',
    stat: 'Günlük Tutanak',
  },
  {
    no: '03',
    title: 'Maliyet & Bütçe Kontrolü',
    tag: 'Finans',
    desc: 'Planlanan vs gerçekleşen bütçe, taşeron hakediş ve sapma takibi.',
    icon: Wallet,
    image:
      'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=800&q=80',
    stat: 'Canlı Nakit Akışı',
  },
  {
    no: '04',
    title: 'Sözleşmeler & Taşeron',
    tag: 'Tedarik',
    desc: 'Yapılan ve kalan sözleşme kapsamları, tutarlar ve irtibat rehberi.',
    icon: FileText,
    image:
      'https://images.unsplash.com/photo-1521791136064-7986c2920216?auto=format&fit=crop&w=800&q=80',
    stat: 'Tek Tık Durum',
  },
  {
    no: '05',
    title: 'Satın Alma Talepleri',
    tag: 'Onay Akışı',
    desc: 'Sahadan gelen malzeme talepleri, teklif ve teslimat süreçleri.',
    icon: ShoppingCart,
    image:
      'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=800&q=80',
    stat: 'Hızlı Onay',
  },
  {
    no: '06',
    title: 'Haftalık Karşılaştırma',
    tag: 'Analitik',
    desc: 'Haftadan haftaya blok bazlı hız trendleri ve darboğaz tespiti.',
    icon: BarChart3,
    image:
      'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=800&q=80',
    stat: '+%6,4 / Hafta',
  },
  {
    no: '07',
    title: 'Kat Planı Planlayıcı',
    tag: 'Görsel Saha',
    desc: 'Blok ve kat yerleşimlerini görsel kanvas üzerinde planlama.',
    icon: Map,
    image:
      'https://images.unsplash.com/photo-1574359411659-15573a27fd0c?auto=format&fit=crop&w=800&q=80',
    stat: 'İnteraktif Plan',
  },
  {
    no: '08',
    title: 'Ekip & Rol Yönetimi',
    tag: 'Yetkilendirme',
    desc: 'Müteahhit (Team Leader), Şef ve İşçi rolleriyle proje izolasyonu.',
    icon: Users,
    image:
      'https://images.unsplash.com/photo-1531482615713-2afd69097998?auto=format&fit=crop&w=800&q=80',
    stat: 'Rol Bazlı RLS',
  },
];

const PARTNER_NAMES = [
  'KUZEY YAPI A.Ş.',
  'ANADOLU MÜHENDİSLİK',
  'MARMARA KONUT',
  'VADİ İNŞAAT GRUP',
  'EGE PROJE YÖNETİM',
];

export default function LandingPage() {
  const loggedIn = useLandingAuth();
  const [annualBilling, setAnnualBilling] = useState(true);
  const [comparePosition, setComparePosition] = useState(52);

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50">
      <LandingHeader />

      {/* 1. TAM GENİŞLİK FOTOĞRAFLI HERO BÖLÜMÜ */}
      <section className="relative overflow-hidden bg-zinc-950 text-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={HERO_IMAGE}
          alt="Modern şantiye sahasında mühendislik ekibi"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-zinc-950/75 via-zinc-950/60 to-zinc-950/90" />

        <div className="relative mx-auto flex max-w-6xl flex-col items-center px-4 pb-16 pt-20 text-center sm:px-6 sm:pb-24 sm:pt-28">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-[11px] font-semibold tracking-wide text-blue-100 backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            Şantiyem Paneli · Tek Merkezli Şantiye Workspace’i
          </span>

          <h1 className="mt-6 max-w-4xl text-3xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl lg:leading-[1.08]">
            Tüm Şantiyenizi Tek Yerden Yönetin.
            <span className="mt-3 inline-block rounded-2xl bg-blue-600 px-5 py-1.5 text-white shadow-xl shadow-blue-600/35">
              Daha Kârlı ve Kontrollü Büyüyün.
            </span>
          </h1>

          <p className="mt-6 max-w-2xl text-sm leading-relaxed text-zinc-200 sm:text-base">
            Karmaşık Excel dosyalarını ve dağınık saha gruplarını geride bırakın. Blok-kat imalat
            matrisi, taşeron sözleşmeleri, maliyet kontrolü ve günlük şantiye ajandası tek
            workspace’te birleşiyor.
          </p>

          {/* Hero Dual CTA */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href={loggedIn ? '/overview' : '/giris?mode=register'}
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-amber-400 px-6 text-sm font-bold text-zinc-950 shadow-lg shadow-amber-400/25 transition hover:bg-amber-300"
            >
              {loggedIn ? 'Şantiyem Paneline Geç' : 'Ücretsiz Hesap Oluştur'}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/iletisim"
              className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-6 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/20"
            >
              Canlı Demo Talep Et
            </Link>
          </div>

          <p className="mt-3 text-[11px] text-zinc-300">
            Kurulum gerektirmez · 2 dakikada ilk şantiyenizi oluşturun · KVKK uyumlu bulut altyapı
          </p>

          {/* Sosyal Kanıt & Güven Şeridi */}
          <div className="mt-12 w-full max-w-4xl rounded-2xl border border-white/15 bg-zinc-950/60 px-6 py-4 backdrop-blur-md">
            <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-xs font-bold tracking-widest text-zinc-300/90">
              {PARTNER_NAMES.map((name) => (
                <span key={name} className="opacity-85 hover:opacity-100 transition">
                  {name}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. UÇTAN UCA 3 ADIMLI İŞ AKIŞI (İLK KAZIDAN TESLİME) */}
      <section className="bg-white dark:bg-zinc-950 py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 dark:bg-zinc-100 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white dark:text-zinc-950">
              <ClipboardList className="h-3 w-3" />
              Uçtan Uca Süreç
            </span>
            <h2 className="mt-4 text-2xl font-bold tracking-tight sm:text-4xl">
              İlk kazıdan{' '}
              <span className="text-blue-600 dark:text-blue-400">anahtar teslimine kadar</span>
            </h2>
            <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">
              Her proje aşaması aynı standart veri modeli üzerinde akar; ofis ile şantiye arasında
              sıfır kopukluk yaşanır.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            {LIFECYCLE_STEPS.map((item) => (
              <div
                key={item.step}
                className="group overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs transition hover:-translate-y-1 hover:shadow-xl"
              >
                <div className="relative h-52 overflow-hidden bg-zinc-900">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.image}
                    alt={item.title}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105 opacity-90"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/85 via-zinc-950/20 to-transparent" />
                  <div className="absolute left-3 top-3 rounded-lg bg-zinc-950/75 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur">
                    {item.chip}
                  </div>
                  {/* Mini UI Önizleme Kartı */}
                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between rounded-xl border border-white/15 bg-white/95 dark:bg-zinc-900/95 px-3.5 py-2.5 text-zinc-900 dark:text-zinc-100 shadow-lg backdrop-blur">
                    <div>
                      <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-400">
                        {item.metricLabel}
                      </div>
                      <div className="text-base font-extrabold text-blue-600 dark:text-blue-400">
                        {item.metricValue}
                      </div>
                    </div>
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      <TrendingUp className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
                <div className="p-5">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      {item.step}
                    </span>
                    <span className="text-xs font-semibold text-zinc-500">{item.badge}</span>
                  </div>
                  <h3 className="mt-2.5 text-base font-bold tracking-tight">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-6 border-t border-zinc-100 dark:border-zinc-800 pt-8 text-xs font-medium text-zinc-600 dark:text-zinc-400">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              Sıfır manuel Excel formül hatası
            </span>
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              Müteahhit, Şef ve İşçi rol yetkilendirmesi
            </span>
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              Mobil &amp; masaüstünde anlık senkronizasyon
            </span>
          </div>
        </div>
      </section>

      {/* 3. WORKSPACE TANIMI: ŞANTİYEM PANELİ (8 MODÜL + PARLAK GRADIENT ARKA PLAN) */}
      <section className="relative overflow-hidden border-y border-zinc-200/80 dark:border-zinc-800 bg-gradient-to-b from-indigo-50/80 via-blue-50/70 to-indigo-100/70 dark:from-zinc-950 dark:via-blue-950/20 dark:to-zinc-950 py-20 sm:py-28">
        <div className="pointer-events-none absolute -top-24 left-1/2 h-96 w-[48rem] -translate-x-1/2 rounded-full bg-blue-500/20 blur-3xl" />

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 dark:bg-zinc-100 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white dark:text-zinc-950">
              <Building2 className="h-3 w-3" />
              Şantiyem Paneli Workspace
            </span>
            <h2 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-4xl">
              Tüm Şantiye Operasyonunuz{' '}
              <span className="text-blue-600 dark:text-blue-400">Tek Bir Workspace’te</span>
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
              Şantiyem Paneli; teknik ofis, saha şefliği, satın alma ve yönetimi birbirine bağlı 8
              çekirdek modülde buluşturur. Sekmeler arasında kaybolmadan tüm projeleri yönetin.
            </p>
          </div>

          {/* 2×4 Workspace Modül Vitrini */}
          <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {WORKSPACE_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <div
                  key={mod.no}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-white/80 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 shadow-sm backdrop-blur transition hover:-translate-y-1 hover:border-blue-400 hover:shadow-lg"
                >
                  <div className="relative h-36 overflow-hidden bg-zinc-900">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={mod.image}
                      alt={mod.title}
                      className="h-full w-full object-cover opacity-85 transition duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/85 via-zinc-950/25 to-transparent" />
                    <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-full bg-zinc-950/75 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur">
                      <Icon className="h-3 w-3 text-blue-400" />
                      {mod.tag}
                    </div>
                    <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-[10px] font-semibold text-white">
                      <span className="rounded bg-blue-600 px-1.5 py-0.5 font-mono">{mod.no}</span>
                      <span className="rounded bg-white/15 px-2 py-0.5 backdrop-blur">
                        {mod.stat}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <h3 className="text-sm font-bold tracking-tight">{mod.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                      {mod.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 4. PARLAK MAVİ CTA BANNER KARTI (REFERANS GÖRSELDEKİ GİBİ) */}
          <div className="mt-14 overflow-hidden rounded-3xl bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-700 text-white shadow-2xl shadow-blue-700/25">
            <div className="grid grid-cols-1 items-center lg:grid-cols-12">
              <div className="space-y-4 p-8 sm:p-10 lg:col-span-7 lg:p-12">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-blue-100">
                  <Sparkles className="h-3 w-3 text-amber-300" />
                  Hepsi Bir Arada Şantiyem Paneli
                </span>
                <h3 className="text-2xl font-extrabold tracking-tight sm:text-3xl lg:text-4xl">
                  Tüm şantiye araç seti, tek ve şeffaf bir fiyatla.
                </h3>
                <p className="max-w-xl text-xs leading-relaxed text-blue-100 sm:text-sm">
                  İmalat matrisi, şantiye günlüğü, maliyet takibi, sözleşme yönetimi ve satın alma
                  için ayrı yazılımlara ödeme yapmayın. Tüm ekibinizi tek panelde toplayın.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Link
                    href={loggedIn ? '/overview' : '/giris?mode=register'}
                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-5 text-xs font-bold text-blue-700 shadow-md transition hover:bg-blue-50 sm:text-sm"
                  >
                    {loggedIn ? 'Workspace’i Aç' : 'Hemen Ücretsiz Dene'}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/planlar"
                    className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 text-xs font-semibold text-white transition hover:bg-white/20 sm:text-sm"
                  >
                    Planları Karşılaştır
                  </Link>
                </div>
              </div>

              <div className="relative h-64 lg:col-span-5 lg:h-full lg:min-h-[300px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=900&q=80"
                  alt="Şantiye proje yöneticisi mobil uygulamayı inceliyor"
                  className="h-full w-full object-cover object-top"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-blue-700/80 via-transparent to-transparent lg:from-blue-700/60" />
                <div className="absolute bottom-4 right-4 rounded-xl border border-white/20 bg-zinc-950/75 px-3.5 py-2.5 text-xs text-white backdrop-blur-md">
                  <div className="text-[10px] text-blue-200">Ortalama Ekip Tasarrufu</div>
                  <div className="text-base font-extrabold text-amber-300">Haftada 8+ Saat</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. KOYU SİNEMATİK SPOTLIGHT + İNTERAKTİF ÖNCE/SONRA KARŞILAŞTIRMA */}
      <section className="relative overflow-hidden bg-zinc-950 py-20 text-white sm:py-28">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=1600&q=80"
          alt="Mühendislik ofisinde proje analizi"
          className="absolute inset-0 h-full w-full object-cover opacity-20"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-zinc-950 via-zinc-950/90 to-slate-950/85" />

        <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
              <SlidersHorizontal className="h-3 w-3" />
              Canlı İlerleme Karşılaştırma
            </span>
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-4xl">
              Şantiye ilerlemesini saniyeler içinde görselleştirin
            </h2>
            <p className="text-sm leading-relaxed text-zinc-300">
              Kaba inşaattan ince işlere kadar her bloğun sahadaki gerçek durumunu dönemsel olarak
              kıyaslayın. Yatırımcı ve üst yönetime net görsel rapor sunun.
            </p>

            <ul className="space-y-2.5 text-xs text-zinc-200">
              {[
                'Blok × Kat bazında %0 – %100 anlık ilerleme işaretleme',
                'Haftalık otomatik fotoğraf ve snapshot karşılaştırması',
                'Geciken imalat kalemleri için anında görsel uyarı',
                'Tek tıkla yönetici özeti ve Excel dışa aktarımı',
              ].map((line) => (
                <li key={line} className="flex items-center gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600/30 text-blue-300">
                    <Check className="h-3 w-3" />
                  </span>
                  {line}
                </li>
              ))}
            </ul>

            <div className="pt-2">
              <Link
                href={loggedIn ? '/matris' : '/giris?mode=register'}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-blue-600 px-5 text-xs font-bold text-white transition hover:bg-blue-500 sm:text-sm"
              >
                İmalat Matrisini Keşfet
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* İnteraktif Önce / Sonra Slider Kartı */}
          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-2xl border border-white/15 bg-zinc-900 shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-[11px] text-zinc-300">
                <span className="font-semibold">A Blok · Kaba vs Teslim Görsel Kıyas</span>
                <span className="font-mono text-emerald-400">Canlı Kaydırıcı: %{comparePosition}</span>
              </div>
              <div className="relative aspect-[16/10] w-full select-none overflow-hidden">
                {/* Sonra Görseli (Tamamlanan Yapı) */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80"
                  alt="Tamamlanan modern yapı"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                {/* Önce Görseli (Şantiye / Kaba İnşaat) */}
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - comparePosition}% 0 0)` }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&w=1200&q=80"
                    alt="Kaba inşaat safhası"
                    className="h-full w-full object-cover"
                  />
                </div>

                {/* Bölme Çizgisi */}
                <div
                  className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_12px_rgba(255,255,255,0.9)]"
                  style={{ left: `${comparePosition}%` }}
                >
                  <div className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-blue-600 text-white shadow-lg">
                    <SlidersHorizontal className="h-4 w-4" />
                  </div>
                </div>

                <span className="absolute left-3 top-3 rounded-lg bg-zinc-950/75 px-2.5 py-1 text-[10px] font-bold text-amber-300 backdrop-blur">
                  KABA İNŞAAT · %32
                </span>
                <span className="absolute right-3 top-3 rounded-lg bg-zinc-950/75 px-2.5 py-1 text-[10px] font-bold text-emerald-300 backdrop-blur">
                  ANAHTAR TESLİM · %100
                </span>

                <input
                  type="range"
                  min={5}
                  max={95}
                  value={comparePosition}
                  onChange={(e) => setComparePosition(Number(e.target.value))}
                  aria-label="Şantiye ilerleme karşılaştırma kaydırıcısı"
                  className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. BÖLÜNÜM 1: HER PROJEDE TAM GÖRÜNÜRLÜK */}
      <section className="bg-white dark:bg-zinc-950 py-18 sm:py-24">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 dark:bg-blue-950/60 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
              Çoklu Şantiye Konsolu
            </span>
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-4xl">
              Her projede ve her kalemde{' '}
              <span className="text-blue-600 dark:text-blue-400">tam görünürlük</span>
            </h2>
            <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              İster tek bir konut bloğu ister farklı şehirlerde 10 ayrı şantiye yönetin; tüm
              projelerin kaba, ince, mekanik ve elektrik yüzdeleri tek ekranda standartlaşır.
            </p>
            <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
              {[
                { label: 'Kaba İşler Ağırlığı', val: '%30', bar: 'w-[100%] bg-blue-600' },
                { label: 'İnce İşler Ağırlığı', val: '%35', bar: 'w-[68%] bg-emerald-500' },
                { label: 'Mekanik Tesisat', val: '%20', bar: 'w-[54%] bg-amber-500' },
                { label: 'Elektrik Tesisatı', val: '%15', bar: 'w-[49%] bg-indigo-500' },
              ].map((d) => (
                <div
                  key={d.label}
                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-3"
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span className="text-[11px] text-zinc-500">{d.label}</span>
                    <span className="font-mono text-xs">{d.val}</span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                    <div className={`h-full rounded-full ${d.bar}`} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Koyu Dashboard Mockup Kartı */}
          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-zinc-950 p-4 text-white shadow-2xl">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                <div className="relative overflow-hidden rounded-2xl sm:col-span-7">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1000&q=80"
                    alt="Vadi Konutları Şantiye Projesi"
                    className="h-64 w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-transparent to-transparent" />
                  <div className="absolute bottom-3 left-3 right-3">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-300">
                      PRJ-2026-04 · İSTANBUL
                    </div>
                    <div className="text-base font-bold">Vadi Residence — 4 Blok</div>
                  </div>
                </div>
                <div className="flex flex-col justify-between space-y-3 rounded-2xl bg-zinc-900 p-4 sm:col-span-5">
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-zinc-400">
                      Genel Proje İlerlemesi
                    </div>
                    <div className="mt-1 text-3xl font-extrabold text-emerald-400">%71,4</div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                      <div className="h-full w-[71.4%] rounded-full bg-emerald-500" />
                    </div>
                  </div>
                  <div className="space-y-2 text-[11px]">
                    {[
                      ['A Blok (5 Kat)', '%84,2', 'text-emerald-400'],
                      ['B Blok (5 Kat)', '%73,6', 'text-blue-400'],
                      ['C Blok (5 Kat)', '%56,4', 'text-amber-400'],
                    ].map(([b, p, col]) => (
                      <div
                        key={b}
                        className="flex items-center justify-between rounded-lg bg-zinc-800/80 px-2.5 py-1.5"
                      >
                        <span className="text-zinc-300">{b}</span>
                        <span className={`font-mono font-bold ${col}`}>{p}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between border-t border-zinc-800 pt-2.5 text-[10px] text-zinc-400">
                    <span>Aktif Taşeron: 14</span>
                    <span className="text-emerald-400">● Zamanında</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. BÖLÜNÜM 2: SAHADA MOBİL ÖNCELİKLİ ŞANTİYEM PANELİ (3 TELEFON MOCKUP) */}
      <section className="border-t border-zinc-200 dark:border-zinc-800 bg-[#fafafa] dark:bg-zinc-900/30 py-18 sm:py-24">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              Mobil &amp; PWA Saha Deneyimi
            </span>
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-4xl">
              Şantiyeniz cebinizde:{' '}
              <span className="text-blue-600 dark:text-blue-400">anlık saha girişi</span>
            </h2>
            <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Uygulama mağazasına gerek kalmadan telefonun ana ekranına ekleyin (PWA). Şantiye
              şefleri sahadan gezerken fotoğraf, ilerleme ve satın alma talebi girsin.
            </p>
            <ul className="space-y-2.5 text-xs text-zinc-700 dark:text-zinc-300">
              {[
                'Tek dokunuşla PWA “Ana Ekrana Ekle” kurulumu',
                '03:00 otomatik kilitli günlük şantiye ajandası',
                'Satın alma talebi açma ve anlık yönetici onayı',
                'Taşeron irtibat rehberine sahadan tek tıkla arama',
                'Açık ve koyu tema ile güneş ışığında yüksek okunabilirlik',
              ].map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="pt-2">
              <Link href={loggedIn ? '/ajanda' : '/giris?mode=register'}>
                <Button
                  size="md"
                  className="!bg-zinc-900 !text-white dark:!bg-zinc-100 dark:!text-zinc-900"
                >
                  Mobil Paneli Deneyimle
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </div>

          {/* 3 Telefonlu Mobil Vitrin (Referans görseldeki gibi) */}
          <div className="lg:col-span-7">
            <div className="relative flex items-center justify-center rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-10 shadow-sm overflow-hidden">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(37,99,235,0.12),transparent_65%)]" />
              <div className="relative flex items-center justify-center gap-3 sm:gap-5">
                {/* Sol Telefon */}
                <div className="hidden w-40 -rotate-6 rounded-[26px] border-4 border-zinc-900 bg-zinc-950 p-2.5 text-white shadow-xl sm:block">
                  <div className="mb-2 h-1.5 w-10 mx-auto rounded-full bg-zinc-700" />
                  <div className="rounded-xl bg-zinc-900 p-2.5 space-y-2">
                    <div className="text-[9px] font-bold text-amber-400">ŞANTİYE GÜNLÜĞÜ</div>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&w=400&q=75"
                      alt="Günlük saha fotoğrafı"
                      className="h-20 w-full rounded-lg object-cover"
                    />
                    <div className="space-y-1 text-[9px] text-zinc-300">
                      <div className="flex justify-between">
                        <span>Beton Dökümü</span>
                        <span className="font-mono text-white">145 m³</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Ekip Mevcudu</span>
                        <span className="font-mono text-emerald-400">42 Kişi</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Merkez Ana Telefon */}
                <div className="z-10 w-52 rounded-[30px] border-[5px] border-zinc-950 bg-white dark:bg-zinc-950 p-3 text-zinc-900 dark:text-zinc-100 shadow-2xl">
                  <div className="mb-2.5 h-1.5 w-12 mx-auto rounded-full bg-zinc-300 dark:bg-zinc-700" />
                  <div className="rounded-2xl bg-blue-600 p-3 text-white">
                    <div className="text-[9px] uppercase opacity-80">Şantiyem Paneli</div>
                    <div className="text-sm font-bold">Vadi Residence</div>
                    <div className="mt-2 flex items-baseline justify-between">
                      <span className="text-2xl font-extrabold">%74,8</span>
                      <span className="rounded-full bg-white/20 px-2 py-0.5 text-[9px]">
                        +%4,2 hafta
                      </span>
                    </div>
                  </div>
                  <div className="mt-2.5 space-y-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=500&q=75"
                      alt="Aktif şantiye özeti"
                      className="h-24 w-full rounded-xl object-cover"
                    />
                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-2 text-[10px]">
                      <div className="font-bold text-emerald-600 dark:text-emerald-400">
                        ● A BLOK · ASMA TAVAN
                      </div>
                      <div className="text-zinc-500">Sıradaki: Saten Alçı &amp; Boya</div>
                    </div>
                  </div>
                </div>

                {/* Sağ Telefon */}
                <div className="hidden w-40 rotate-6 rounded-[26px] border-4 border-zinc-900 bg-zinc-950 p-2.5 text-white shadow-xl sm:block">
                  <div className="mb-2 h-1.5 w-10 mx-auto rounded-full bg-zinc-700" />
                  <div className="rounded-xl bg-zinc-900 p-2.5 space-y-2">
                    <div className="text-[9px] font-bold text-emerald-400">SATIN ALMA ONAYI</div>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=400&q=75"
                      alt="Malzeme lojistiği"
                      className="h-20 w-full rounded-lg object-cover"
                    />
                    <div className="space-y-1 text-[9px] text-zinc-300">
                      <div className="font-semibold text-white">C30 Hazır Beton</div>
                      <div className="flex justify-between">
                        <span>Durum</span>
                        <span className="text-emerald-400 font-bold">Onaylandı</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8. ŞEFFAF FİYATLANDIRMA / PLANLAR (AYLIK / YILLIK TOGGLE + 4 KART) */}
      <section className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-900 dark:bg-zinc-100 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white dark:text-zinc-950">
              Planlar &amp; Abonelik
            </span>
            <h2 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-4xl">
              Her ölçekte ekip için şeffaf planlar
            </h2>
            <p className="mt-2.5 text-xs text-zinc-500 dark:text-zinc-400 sm:text-sm">
              Gizli ücret yok. İhtiyacınıza göre Bireysel, Takım veya Kurumsal planlardan birini
              seçin.
            </p>

            {/* Aylık / Yıllık Geçiş */}
            <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-1 text-xs">
              <button
                type="button"
                onClick={() => setAnnualBilling(false)}
                className={`rounded-full px-4 py-1.5 font-semibold transition cursor-pointer ${
                  !annualBilling
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'text-zinc-500'
                }`}
              >
                Aylık
              </button>
              <button
                type="button"
                onClick={() => setAnnualBilling(true)}
                className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 font-semibold transition cursor-pointer ${
                  annualBilling
                    ? 'bg-blue-600 text-white'
                    : 'text-zinc-500'
                }`}
              >
                Yıllık
                <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px]">-%20</span>
              </button>
            </div>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
            {LANDING_PLANS.map((plan) => {
              const displayedPrice = annualBilling ? plan.annualPrice : plan.monthlyPrice;
              return (
                <div
                  key={plan.id}
                  className={`flex flex-col rounded-2xl border p-6 transition ${
                    plan.highlight
                      ? 'border-zinc-900 bg-zinc-950 text-white shadow-2xl ring-2 ring-blue-600 lg:-translate-y-2'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        plan.highlight
                          ? 'bg-blue-600 text-white'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {plan.badge}
                    </span>
                  </div>

                  <h3 className="mt-4 text-lg font-bold">{plan.name}</h3>
                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="text-3xl font-extrabold tracking-tight">{displayedPrice}</span>
                    <span
                      className={`text-xs ${plan.highlight ? 'text-zinc-400' : 'text-zinc-500'}`}
                    >
                      {plan.period}
                    </span>
                  </div>
                  <p
                    className={`mt-2 text-xs leading-relaxed ${
                      plan.highlight ? 'text-zinc-300' : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {plan.desc}
                  </p>

                  <ul
                    className={`mt-5 flex-1 space-y-2.5 border-t pt-4 text-xs ${
                      plan.highlight
                        ? 'border-zinc-800 text-zinc-200'
                        : 'border-zinc-100 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {plan.items.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Check
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            plan.highlight ? 'text-emerald-400' : 'text-emerald-600'
                          }`}
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>

                  <Link href={plan.href} className="mt-6 block">
                    <Button
                      variant={plan.highlight ? 'default' : 'outline'}
                      size="md"
                      className={`w-full ${
                        plan.highlight
                          ? '!bg-blue-600 !border-blue-600 !text-white hover:!bg-blue-500'
                          : ''
                      }`}
                    >
                      {plan.cta}
                    </Button>
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 9. SON EYLEM ÇAĞRISI (PRE-FOOTER CTA) */}
      <section className="border-t border-zinc-200 dark:border-zinc-800 bg-zinc-900 py-14 text-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-4 text-center sm:px-6 md:flex-row md:text-left">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-400">
              <ShieldCheck className="h-4 w-4" />
              14 Gün İade Güvencesi · KVKK &amp; Şirket Künyesi Tam Uyumlu
            </div>
            <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              Şantiyem Paneli ile projelerinize bugünden kontrol kazandırın.
            </h2>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <Link
              href={loggedIn ? '/overview' : '/giris?mode=register'}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-amber-400 px-5 text-xs font-bold text-zinc-950 transition hover:bg-amber-300 sm:text-sm"
            >
              {loggedIn ? 'Panele Geç' : 'Hemen Başla'}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/kunye"
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/20 px-5 text-xs font-semibold text-white transition hover:bg-white/10 sm:text-sm"
            >
              Şirket Künyesi &amp; Yasal
            </Link>
          </div>
        </div>
      </section>

      <LandingFooter />
    </div>
  );
}
