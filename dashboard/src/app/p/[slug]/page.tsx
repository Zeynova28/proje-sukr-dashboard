'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, FileText } from 'lucide-react';
import { LandingFooter, LandingHeader } from '@/components/landing/LandingShell';
import { LandingBlockRenderer } from '@/components/page-editor/LandingBlockRenderer';
import { Button } from '@/components/ui/button';
import type { CmsPageData } from '@/lib/cms/pageEditorTypes';
import { CMS_PAGES_UPDATED_EVENT, loadCmsPages } from '@/lib/cms/pagesStore';

function CustomCmsPageContent() {
  const params = useParams<{ slug: string }>();
  const slug = typeof params?.slug === 'string' ? params.slug : '';
  const [page, setPage] = useState<CmsPageData | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sync = () => {
      const list = loadCmsPages();
      const found = list.find((p) => p.slug === slug && p.is_published) ?? null;
      setPage(found);
      setReady(true);
    };
    const id = setTimeout(sync, 0);
    window.addEventListener(CMS_PAGES_UPDATED_EVENT, sync);
    return () => {
      clearTimeout(id);
      window.removeEventListener(CMS_PAGES_UPDATED_EVENT, sync);
    };
  }, [slug]);

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-zinc-950 text-zinc-950 dark:text-zinc-50 flex flex-col">
      <LandingHeader />

      <main className="flex-1 py-10 sm:py-14">
        {!ready ? (
          <div className="mx-auto max-w-4xl px-4 py-20 text-center text-xs text-zinc-500">
            Sayfa yükleniyor...
          </div>
        ) : !page ? (
          <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-zinc-900 text-zinc-400">
              <FileText className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold">Sayfa bulunamadı</h1>
            <p className="text-xs text-zinc-500">
              Aradığınız sayfa henüz yayınlanmamış veya kaldırılmış olabilir. Admin Paneli → Sayfa
              Yöneticisi üzerinden yeni sayfalar oluşturup yayınlayabilirsiniz.
            </p>
            <Link href="/">
              <Button variant="outline" size="sm">
                <ArrowLeft className="h-3.5 w-3.5" />
                Ana Sayfaya Dön
              </Button>
            </Link>
          </div>
        ) : (
          <div>
            {page.blocks.map((block) => (
              <LandingBlockRenderer key={block.id} block={block} />
            ))}
          </div>
        )}
      </main>

      <LandingFooter />
    </div>
  );
}

export default function CustomCmsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#fafafa] dark:bg-zinc-950 text-xs text-zinc-500">
          Sayfa yükleniyor...
        </div>
      }
    >
      <CustomCmsPageContent />
    </Suspense>
  );
}
