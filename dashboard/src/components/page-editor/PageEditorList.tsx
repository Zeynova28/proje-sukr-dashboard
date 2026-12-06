'use client';

import { useMemo, useState } from 'react';
import { Copy, ExternalLink, FileText, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { isLegalPageSlug, publicPathForCmsPage } from '@/lib/cms/legalCatalog';
import type { CmsPageData } from '@/lib/cms/pageEditorTypes';

type PageView = 'all' | 'live' | 'draft' | 'legal' | 'custom';

export function PageEditorList({
  pages,
  loading,
  onRefresh,
  onCreate,
  onEdit,
  onOpen,
  onDuplicate,
  onDelete,
  onTogglePublish,
}: {
  pages: CmsPageData[];
  loading?: boolean;
  onRefresh?: () => void;
  onCreate: () => void;
  onEdit: (page: CmsPageData) => void;
  onOpen: (page: CmsPageData) => void;
  onDuplicate: (page: CmsPageData) => void;
  onDelete: (pageId: string) => void;
  onTogglePublish: (page: CmsPageData) => void;
}) {
  const [search, setSearch] = useState('');
  const [view, setView] = useState<PageView>('all');

  const stats = useMemo(() => {
    const live = pages.filter((p) => p.is_published).length;
    const legal = pages.filter((p) => isLegalPageSlug(p.slug)).length;
    return {
      total: pages.length,
      live,
      draft: pages.length - live,
      legal,
      custom: pages.length - legal,
    };
  }, [pages]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pages.filter((p) => {
      if (view === 'live' && !p.is_published) return false;
      if (view === 'draft' && p.is_published) return false;
      if (view === 'legal' && !isLegalPageSlug(p.slug)) return false;
      if (view === 'custom' && isLegalPageSlug(p.slug)) return false;
      if (!q) return true;
      return `${p.title} ${p.slug} ${p.path}`.toLowerCase().includes(q);
    });
  }, [pages, search, view]);

  const tabs: { id: PageView; label: string }[] = [
    { id: 'all', label: 'Tümü' },
    { id: 'live', label: 'Yayında' },
    { id: 'draft', label: 'Taslak' },
    { id: 'legal', label: 'Yasal & Künye' },
    { id: 'custom', label: 'Özel Sayfalar' },
  ];

  return (
    <div className="space-y-4">
      {/* Metrik Şeridi */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: 'Toplam Sayfa', value: stats.total },
          { label: 'Yayında', value: stats.live },
          { label: 'Taslak', value: stats.draft },
          { label: 'Yasal & Künye', value: stats.legal },
          { label: 'Özel & Kurumsal', value: stats.custom },
        ].map((item) => (
          <Card key={item.label} className="p-3.5">
            <div className="text-[11px] text-zinc-500">{item.label}</div>
            <div className="mt-1 text-xl font-bold tracking-tight">{item.value}</div>
          </Card>
        ))}
      </div>

      {/* Araç Çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                view === tab.id
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Başlık veya slug ara..."
              className="h-8 w-44 sm:w-56 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 pl-8 pr-3 text-xs"
            />
          </div>
          {onRefresh && (
            <Button variant="outline" size="icon" onClick={onRefresh} title="Yenile">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          )}
          <Button size="sm" onClick={onCreate}>
            <Plus className="h-3.5 w-3.5" />
            Yeni Sayfa
          </Button>
        </div>
      </div>

      {/* Sayfa Tablosu */}
      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center text-xs text-zinc-500">
            <FileText className="mb-2 h-6 w-6 opacity-50" />
            <p className="font-medium text-zinc-700 dark:text-zinc-300">
              {pages.length === 0 ? 'Henüz sayfa bulunmuyor' : 'Filtreye uygun sayfa bulunamadı'}
            </p>
            <p className="mt-1">Yeni bir özel sayfa oluşturun veya yasal sayfaları düzenleyin.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-[11px] uppercase text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">Sayfa Başlığı</th>
                  <th className="hidden px-4 py-2.5 md:table-cell">URL Yolu</th>
                  <th className="hidden px-4 py-2.5 text-right lg:table-cell">Bloklar</th>
                  <th className="hidden px-4 py-2.5 xl:table-cell">Güncelleme</th>
                  <th className="px-4 py-2.5">Durum</th>
                  <th className="px-4 py-2.5 text-right">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {filtered.map((page) => {
                  const legal = isLegalPageSlug(page.slug);
                  const livePath = publicPathForCmsPage(page.slug, page.path);
                  return (
                    <tr
                      key={page.id}
                      onClick={() => onEdit(page)}
                      className="cursor-pointer hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40"
                    >
                      <td className="px-4 py-3 font-medium">
                        <div className="flex items-center gap-2">
                          <span className="truncate">{page.title}</span>
                          {legal ? (
                            <Badge variant="default" className="!bg-sky-600 !border-sky-600 !text-[10px]">
                              Yasal
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="!text-[10px]">
                              Özel
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="hidden px-4 py-3 font-mono text-[11px] text-zinc-500 md:table-cell">
                        {livePath}
                      </td>
                      <td className="hidden px-4 py-3 text-right font-mono text-zinc-500 lg:table-cell">
                        {page.blocks?.length ?? 0}
                      </td>
                      <td className="hidden px-4 py-3 text-zinc-500 xl:table-cell">
                        {page.updated_at ? new Date(page.updated_at).toLocaleDateString('tr-TR') : '—'}
                      </td>
                      <td
                        className="px-4 py-3"
                        onClick={(e) => {
                          e.stopPropagation();
                          onTogglePublish(page);
                        }}
                      >
                        <button type="button" className="cursor-pointer">
                          <Badge variant={page.is_published ? 'success' : 'secondary'}>
                            {page.is_published ? 'Yayında' : 'Taslak'}
                          </Badge>
                        </button>
                      </td>
                      <td
                        className="px-4 py-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            title="Canlı sayfayı aç"
                            onClick={() => onOpen(page)}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            title="Çoğalt"
                            onClick={() => onDuplicate(page)}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-rose-500"
                            title="Sil"
                            onClick={() => onDelete(page.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
