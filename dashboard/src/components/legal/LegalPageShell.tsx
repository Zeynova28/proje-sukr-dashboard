'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  Calendar,
  Cookie,
  Eye,
  FileText,
  Lock,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { LandingFooter, LandingHeader } from '@/components/landing/LandingShell';
import { LandingBlockRenderer } from '@/components/page-editor/LandingBlockRenderer';
import {
  DEFAULT_IMPRINT,
  loadSiteConfig,
  SITE_CONFIG_UPDATED_EVENT,
  type CompanyImprintConfig,
} from '@/lib/siteConfig';
import { getLegalPage, LEGAL_PAGES, type LegalPageKey } from '@/lib/cms/legalCatalog';
import {
  CMS_PAGES_UPDATED_EVENT,
  findCmsPageBySlug,
} from '@/lib/cms/pagesStore';
import type { CmsPageData } from '@/lib/cms/pageEditorTypes';

const LEGAL_ICONS: Record<LegalPageKey, React.ComponentType<{ className?: string }>> = {
  kunye: Building2,
  'gizlilik-politikasi': Lock,
  'kullanim-kosullari': FileText,
  'cerez-politikasi': Cookie,
  'iade-ve-iptal': RotateCcw,
  'veri-seffafligi': Eye,
};

export function LegalPageShell({ pageKey }: { pageKey: LegalPageKey }) {
  const def = getLegalPage(pageKey);
  const [imprint, setImprint] = useState<CompanyImprintConfig>(DEFAULT_IMPRINT);
  const [cmsPage, setCmsPage] = useState<CmsPageData | null>(null);

  useEffect(() => {
    const sync = () => {
      setImprint(loadSiteConfig().imprint);
      const found = findCmsPageBySlug(pageKey);
      setCmsPage(found && found.is_published ? found : null);
    };
    const id = setTimeout(sync, 0);
    window.addEventListener(SITE_CONFIG_UPDATED_EVENT, sync);
    window.addEventListener(CMS_PAGES_UPDATED_EVENT, sync);
    return () => {
      clearTimeout(id);
      window.removeEventListener(SITE_CONFIG_UPDATED_EVENT, sync);
      window.removeEventListener(CMS_PAGES_UPDATED_EVENT, sync);
    };
  }, [pageKey]);

  const sections = def.buildSections(imprint);
  const useCustomBlocks = Boolean(cmsPage && cmsPage.blocks.length > 0 && cmsPage.updated_at !== cmsPage.created_at);

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 flex flex-col">
      <LandingHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        {/* Üst Başlık */}
        <div className="mb-8 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              {def.eyebrow}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1 text-[11px] text-zinc-500">
              <Calendar className="h-3 w-3" />
              {def.lastUpdated}
            </span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{def.title}</h1>
          <p className="max-w-3xl text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            {def.subtitle}
          </p>
        </div>

        {/* Yasal Sayfalar Alt Navigasyon Hapları */}
        <div className="mb-8 flex items-center gap-1.5 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800 pb-3">
          {LEGAL_PAGES.map((item) => {
            const Icon = LEGAL_ICONS[item.key];
            const active = item.key === pageKey;
            return (
              <Link
                key={item.key}
                href={item.path}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-xs'
                    : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-zinc-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.navLabel}
              </Link>
            );
          })}
        </div>

        {/* Şirket Künyesi Özet Kartı (yalnızca /kunye) */}
        {pageKey === 'kunye' && (
          <div className="mb-8 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-xs">
            <div className="mb-4 flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold">{imprint.companyName}</h2>
                <p className="text-xs text-zinc-500">
                  {imprint.brandName} · {imprint.legalForm}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 border-t border-zinc-100 dark:border-zinc-800 pt-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/60 p-3">
                <div className="text-[10px] font-semibold uppercase text-zinc-400">MERSİS No</div>
                <div className="mt-1 font-mono font-semibold">{imprint.mersisNo}</div>
              </div>
              <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/60 p-3">
                <div className="text-[10px] font-semibold uppercase text-zinc-400">Vergi Dairesi & VKN</div>
                <div className="mt-1 font-medium">
                  {imprint.taxOffice} · <span className="font-mono">{imprint.taxNumber}</span>
                </div>
              </div>
              <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/60 p-3">
                <div className="text-[10px] font-semibold uppercase text-zinc-400">Ticaret Sicil</div>
                <div className="mt-1 font-medium">{imprint.tradeRegistryNo}</div>
              </div>
              <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/60 p-3">
                <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-zinc-400">
                  <MapPin className="h-3 w-3" /> Merkez Adres
                </div>
                <div className="mt-1">{imprint.address}</div>
                <div className="text-zinc-500">{imprint.cityCountry}</div>
              </div>
              <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/60 p-3">
                <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-zinc-400">
                  <Mail className="h-3 w-3" /> E-posta & KEP
                </div>
                <div className="mt-1 font-medium">{imprint.email}</div>
                <div className="font-mono text-[11px] text-zinc-500">{imprint.kepAddress}</div>
              </div>
              <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/60 p-3">
                <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-zinc-400">
                  <Phone className="h-3 w-3" /> Telefon & Çalışma Saatleri
                </div>
                <div className="mt-1 font-medium">{imprint.phone}</div>
                <div className="text-zinc-500">{imprint.workingHours}</div>
              </div>
            </div>
          </div>
        )}

        {/* Sayfa Yöneticisinde özelleştirilmişse blokları, aksi halde varsayılan yasal maddeleri göster */}
        {useCustomBlocks && cmsPage ? (
          <div className="-mx-4 sm:-mx-6">
            {cmsPage.blocks.map((block) => (
              <LandingBlockRenderer key={block.id} block={block} />
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            {sections.map((section) => (
              <article
                key={section.title}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-xs"
              >
                <h2 className="mb-3 text-base font-bold tracking-tight sm:text-lg">
                  {section.title}
                </h2>
                <div className="whitespace-pre-line text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                  {section.content}
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      <LandingFooter />
    </div>
  );
}
