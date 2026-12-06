'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Layers,
  Layout,
  Monitor,
  Plus,
  Save,
  Settings,
  ShieldCheck,
  Smartphone,
  Tablet,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  createAboutTemplateBlocks,
  createBlock,
  createLegalTemplateBlocks,
  duplicateBlock,
  getBlockDefinition,
} from '@/lib/cms/blockCatalog';
import {
  deleteBlockFromTree,
  duplicateBlockInTree,
  findBlockById,
  insertBlockAt,
  moveBlockInTree,
  updateBlockInTree,
  type BlockInsertTarget,
} from '@/lib/cms/blockTree';
import { getLegalPageBySlug, isLegalPageSlug, publicPathForCmsPage } from '@/lib/cms/legalCatalog';
import type { CmsPageData, LandingBlockSection, LandingBlockType } from '@/lib/cms/pageEditorTypes';
import { loadCmsPagesRemote, saveCmsPagesRemote } from '@/lib/cms/pagesStore';
import { BlockLibrary } from './BlockLibrary';
import { BlockSettings } from './BlockSettings';
import { LandingPageCanvas } from './LandingPageCanvas';
import { PageEditorList } from './PageEditorList';

export function PageEditor({ onNotify }: { onNotify?: (message: string) => void }) {
  const [pages, setPages] = useState<CmsPageData[]>([]);
  const [currentPage, setCurrentPage] = useState<CmsPageData | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [insertTarget, setInsertTarget] = useState<BlockInsertTarget | null>(null);
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [leftPanel, setLeftPanel] = useState<'blocks' | 'pages' | 'settings'>('blocks');

  // Yeni sayfa modalı
  const [newPageOpen, setNewPageOpen] = useState(false);
  const [newPageTitle, setNewPageTitle] = useState('');
  const [newPageSlug, setNewPageSlug] = useState('');
  const [newPageTemplate, setNewPageTemplate] = useState<'about' | 'legal' | 'blank'>('about');

  const fetchPages = useCallback(async () => {
    setLoading(true);
    const list = await loadCmsPagesRemote();
    setPages(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void fetchPages();
    }, 0);
    return () => clearTimeout(id);
  }, [fetchPages]);

  const persistPages = useCallback(
    async (next: CmsPageData[], notice?: string) => {
      setPages(next);
      await saveCmsPagesRemote(next);
      if (notice) onNotify?.(notice);
    },
    [onNotify]
  );

  const handleOpenEditor = (page: CmsPageData) => {
    setCurrentPage(page);
    setSelectedBlockId(null);
    setInsertTarget(null);
    setIsPreviewMode(false);
    setIsEditing(true);
  };

  const handleCloseEditor = () => {
    setIsEditing(false);
    setSelectedBlockId(null);
    setInsertTarget(null);
    setIsPreviewMode(false);
  };

  const saveCurrentPage = async () => {
    if (!currentPage) return;
    setSaving(true);
    const now = new Date().toISOString();
    const legal = getLegalPageBySlug(currentPage.slug);
    const updated: CmsPageData = {
      ...currentPage,
      path: legal?.path ?? publicPathForCmsPage(currentPage.slug, currentPage.path),
      updated_at: now,
    };
    const next = pages.map((p) => (p.id === updated.id ? updated : p));
    setCurrentPage(updated);
    await persistPages(next, `"${updated.title}" sayfası kaydedildi.`);
    setSaving(false);
  };

  const createPage = async () => {
    const title = newPageTitle.trim();
    const slug = newPageSlug.trim();
    if (!title || !slug) return;
    const now = new Date().toISOString();
    let blocks: LandingBlockSection[] = [];
    if (newPageTemplate === 'about') {
      blocks = createAboutTemplateBlocks();
    } else if (newPageTemplate === 'legal') {
      blocks = createLegalTemplateBlocks(title);
    }
    const created: CmsPageData = {
      id: `page_${crypto.randomUUID().slice(0, 8)}`,
      title,
      slug,
      path: publicPathForCmsPage(slug),
      category: newPageTemplate === 'legal' ? 'legal' : 'custom',
      blocks,
      seo: { title: `${title} | Şantiyem Paneli`, description: '' },
      settings: { headerStyle: 'default', footerStyle: 'default', fullWidth: false },
      is_published: false,
      created_at: now,
      updated_at: now,
    };
    const next = [created, ...pages];
    await persistPages(next, `"${title}" sayfası oluşturuldu.`);
    setNewPageOpen(false);
    setNewPageTitle('');
    setNewPageSlug('');
    handleOpenEditor(created);
  };

  const deletePage = async (pageId: string) => {
    const target = pages.find((p) => p.id === pageId);
    if (!target) return;
    const warning = isLegalPageSlug(target.slug)
      ? `"${target.title}" bir yasal sayfadır. Silerseniz kamu sayfası varsayılan yasal metne döner. Devam edilsin mi?`
      : `"${target.title}" sayfasını silmek istediğinize emin misiniz?`;
    if (typeof window !== 'undefined' && !window.confirm(warning)) return;
    const next = pages.filter((p) => p.id !== pageId);
    await persistPages(next, `"${target.title}" silindi.`);
    if (currentPage?.id === pageId) handleCloseEditor();
  };

  const duplicatePageRecord = async (page: CmsPageData) => {
    const now = new Date().toISOString();
    const suffix = Date.now().toString().slice(-4);
    const slug = `${page.slug}-kopya-${suffix}`;
    const copy: CmsPageData = {
      ...JSON.parse(JSON.stringify(page)),
      id: `page_${crypto.randomUUID().slice(0, 8)}`,
      title: `${page.title} (Kopya)`,
      slug,
      path: `/p/${slug}`,
      category: 'custom',
      is_published: false,
      created_at: now,
      updated_at: now,
    };
    await persistPages([copy, ...pages], `"${page.title}" çoğaltıldı.`);
  };

  const togglePublish = async (target?: CmsPageData) => {
    const item = target ?? currentPage;
    if (!item) return;
    const nextStatus = !item.is_published;
    const updated: CmsPageData = {
      ...item,
      is_published: nextStatus,
      updated_at: new Date().toISOString(),
    };
    if (currentPage?.id === item.id) setCurrentPage(updated);
    const next = pages.map((p) => (p.id === item.id ? updated : p));
    await persistPages(
      next,
      nextStatus ? `"${item.title}" yayına alındı.` : `"${item.title}" taslağa çekildi.`
    );
  };

  const updateBlocks = useCallback(
    (blocks: LandingBlockSection[]) => {
      if (!currentPage) return;
      setCurrentPage({ ...currentPage, blocks });
    },
    [currentPage]
  );

  const addBlock = useCallback(
    (type: LandingBlockType) => {
      if (!currentPage) return;
      const def = getBlockDefinition(type);
      if (!def) return;
      const block = createBlock(type, def);
      updateBlocks(insertBlockAt(currentPage.blocks, block, insertTarget));
      setSelectedBlockId(block.id);
      setInsertTarget(null);
    },
    [currentPage, insertTarget, updateBlocks]
  );

  const applyTemplate = useCallback(() => {
    if (!currentPage) return;
    if (
      currentPage.blocks.length > 0 &&
      typeof window !== 'undefined' &&
      !window.confirm('Mevcut blokların üzerine Kurumsal şablon yüklensin mi?')
    ) {
      return;
    }
    updateBlocks(createAboutTemplateBlocks());
    onNotify?.('Kurumsal şablon blokları yüklendi.');
  }, [currentPage, updateBlocks, onNotify]);

  const deleteBlock = useCallback(
    (blockId: string) => {
      if (!currentPage) return;
      updateBlocks(deleteBlockFromTree(currentPage.blocks, blockId));
      if (selectedBlockId === blockId) setSelectedBlockId(null);
    },
    [currentPage, selectedBlockId, updateBlocks]
  );

  const duplicateBlockById = useCallback(
    (blockId: string) => {
      if (!currentPage) return;
      const { blocks: next, newBlockId } = duplicateBlockInTree(
        currentPage.blocks,
        blockId,
        duplicateBlock
      );
      updateBlocks(next);
      setSelectedBlockId(newBlockId);
    },
    [currentPage, updateBlocks]
  );

  const moveBlock = useCallback(
    (blockId: string, direction: 'up' | 'down') => {
      if (!currentPage) return;
      updateBlocks(moveBlockInTree(currentPage.blocks, blockId, direction));
    },
    [currentPage, updateBlocks]
  );

  const updateBlock = useCallback(
    (blockId: string, updates: Partial<LandingBlockSection>) => {
      if (!currentPage) return;
      updateBlocks(updateBlockInTree(currentPage.blocks, blockId, updates));
    },
    [currentPage, updateBlocks]
  );

  const selectedBlock = currentPage ? findBlockById(currentPage.blocks, selectedBlockId) : null;

  // ── MOD 1: SAYFA YÖNETİCİSİ LİSTE GÖRÜNÜMÜ ──
  if (!isEditing || !currentPage) {
    return (
      <>
        <PageEditorList
          pages={pages}
          loading={loading}
          onRefresh={() => void fetchPages()}
          onCreate={() => setNewPageOpen(true)}
          onEdit={handleOpenEditor}
          onOpen={(page) =>
            window.open(publicPathForCmsPage(page.slug, page.path), '_blank', 'noopener,noreferrer')
          }
          onDuplicate={(page) => void duplicatePageRecord(page)}
          onDelete={(id) => void deletePage(id)}
          onTogglePublish={(page) => void togglePublish(page)}
        />

        {newPageOpen && (
          <div
            onClick={() => setNewPageOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/55 p-4 backdrop-blur-[2px]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-2xl space-y-4 text-xs"
            >
              <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-3">
                <div>
                  <h3 className="text-sm font-semibold">Yeni Sayfa Oluştur</h3>
                  <p className="text-[11px] text-zinc-500">
                    Bauia görsel blok editörü ile yeni kurumsal veya yasal sayfa
                  </p>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setNewPageOpen(false)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block font-medium">Sayfa Başlığı *</label>
                  <input
                    type="text"
                    value={newPageTitle}
                    onChange={(e) => {
                      setNewPageTitle(e.target.value);
                      setNewPageSlug(
                        e.target.value
                          .toLowerCase()
                          .replace(/ğ/g, 'g')
                          .replace(/ü/g, 'u')
                          .replace(/ş/g, 's')
                          .replace(/ı/g, 'i')
                          .replace(/ö/g, 'o')
                          .replace(/ç/g, 'c')
                          .replace(/\s+/g, '-')
                          .replace(/[^a-z0-9-]/g, '')
                      );
                    }}
                    placeholder="Örn: KVKK Başvuru Formu"
                    className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium">URL Slug *</label>
                  <input
                    type="text"
                    value={newPageSlug}
                    onChange={(e) => setNewPageSlug(e.target.value)}
                    placeholder="kvkk-basvuru-formu"
                    className="h-9 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 font-mono"
                  />
                  <p className="mt-1 font-mono text-[10px] text-zinc-500">
                    Canlı yol: {publicPathForCmsPage(newPageSlug || 'slug')}
                  </p>
                </div>

                <div>
                  <label className="mb-1.5 block font-medium">Başlangıç Şablonu</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'about', label: 'Kurumsal', icon: Layout },
                        { id: 'legal', label: 'Yasal Metin', icon: ShieldCheck },
                        { id: 'blank', label: 'Boş Sayfa', icon: FileText },
                      ] as const
                    ).map((tpl) => {
                      const Icon = tpl.icon;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => setNewPageTemplate(tpl.id)}
                          className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-[11px] font-medium transition cursor-pointer ${
                            newPageTemplate === tpl.id
                              ? 'border-blue-600 bg-blue-50/70 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                          {tpl.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-zinc-100 dark:border-zinc-800 pt-3">
                <Button variant="outline" size="sm" onClick={() => setNewPageOpen(false)}>
                  İptal
                </Button>
                <Button
                  size="sm"
                  disabled={!newPageTitle.trim() || !newPageSlug.trim()}
                  onClick={() => void createPage()}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Oluştur & Düzenle
                </Button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  // ── MOD 2: BAUIA TARZI GÖRSEL BLOK SAYFA EDİTÖRÜ ──
  return (
    <div className="flex h-[78vh] min-h-[600px] flex-col overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm">
      {/* Üst Editör Çubuğu */}
      <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 px-3">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={handleCloseEditor}
            className="flex shrink-0 items-center gap-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Sayfalar
          </button>
          <span className="truncate text-xs font-bold">{currentPage.title}</span>
          <button type="button" onClick={() => void togglePublish()} className="cursor-pointer">
            <Badge variant={currentPage.is_published ? 'success' : 'secondary'}>
              {currentPage.is_published ? 'Yayında' : 'Taslak'}
            </Badge>
          </button>
        </div>

        {/* Viewport Değiştirici */}
        <div className="hidden items-center gap-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800 p-0.5 sm:flex">
          {(
            [
              { id: 'desktop', icon: Monitor },
              { id: 'tablet', icon: Tablet },
              { id: 'mobile', icon: Smartphone },
            ] as const
          ).map(({ id, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewport(id)}
              className={`rounded-md p-1.5 cursor-pointer ${
                viewport === id
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          ))}
        </div>

        {/* Sağ Aksiyonlar */}
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            variant={isPreviewMode ? 'default' : 'outline'}
            size="sm"
            className="h-7 px-2.5 text-[11px]"
            onClick={() => setIsPreviewMode((p) => !p)}
          >
            {isPreviewMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {isPreviewMode ? 'Editöre Dön' : 'Önizle'}
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-7 w-7"
            title="Canlı sayfayı yeni sekmede aç"
            onClick={() =>
              window.open(
                publicPathForCmsPage(currentPage.slug, currentPage.path),
                '_blank',
                'noopener,noreferrer'
              )
            }
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-[11px]"
            onClick={() => void togglePublish()}
          >
            <Globe className="h-3.5 w-3.5" />
            {currentPage.is_published ? 'Gizle' : 'Yayınla'}
          </Button>
          <Button
            size="sm"
            className="h-7 px-3 text-[11px]"
            disabled={saving}
            onClick={() => void saveCurrentPage()}
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Kaydediliyor...' : 'Kaydet'}
          </Button>
        </div>
      </header>

      {/* Ana 3 Kolonlu Editör Alanı */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Sol Panel: Bloklar / Sayfalar / SEO */}
        {!isPreviewMode && (
          <aside className="flex w-56 shrink-0 flex-col border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50">
            <div className="flex shrink-0 border-b border-zinc-200 dark:border-zinc-800">
              {(
                [
                  { id: 'blocks', icon: Layout, label: 'Bloklar' },
                  { id: 'pages', icon: Layers, label: 'Sayfalar' },
                  { id: 'settings', icon: Settings, label: 'SEO & Ayar' },
                ] as const
              ).map(({ id, icon: Icon, label }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setLeftPanel(id)}
                  className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-semibold transition-colors cursor-pointer ${
                    leftPanel === id
                      ? 'border-b-2 border-blue-600 bg-blue-50/50 text-blue-600 dark:bg-blue-950/30 dark:text-blue-400'
                      : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>

            <div className="min-h-0 flex-1 overflow-hidden">
              {leftPanel === 'blocks' && (
                <BlockLibrary
                  blocks={currentPage.blocks}
                  insertTarget={insertTarget}
                  onClearInsertTarget={() => setInsertTarget(null)}
                  onAddBlock={addBlock}
                />
              )}

              {leftPanel === 'pages' && (
                <div className="h-full space-y-2 overflow-y-auto p-2 text-xs">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 w-full text-[11px]"
                    onClick={() => setNewPageOpen(true)}
                  >
                    <Plus className="h-3 w-3" /> Yeni Sayfa
                  </Button>
                  <div className="space-y-1">
                    {pages.map((p) => (
                      <div
                        key={p.id}
                        onClick={() => handleOpenEditor(p)}
                        className={`flex items-center justify-between gap-1 rounded-lg border p-2 cursor-pointer ${
                          p.id === currentPage.id
                            ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30'
                            : 'border-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium">{p.title}</div>
                          <div className="truncate font-mono text-[10px] text-zinc-500">
                            {publicPathForCmsPage(p.slug, p.path)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void deletePage(p.id);
                          }}
                          className="p-1 text-zinc-400 hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {leftPanel === 'settings' && (
                <div className="h-full space-y-3 overflow-y-auto p-3 text-xs">
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold uppercase text-zinc-400">
                      Sayfa Başlığı
                    </label>
                    <input
                      value={currentPage.title}
                      onChange={(e) =>
                        setCurrentPage({ ...currentPage, title: e.target.value })
                      }
                      className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold uppercase text-zinc-400">
                      Slug
                    </label>
                    <input
                      value={currentPage.slug}
                      disabled={isLegalPageSlug(currentPage.slug)}
                      onChange={(e) =>
                        setCurrentPage({
                          ...currentPage,
                          slug: e.target.value,
                          path: publicPathForCmsPage(e.target.value),
                        })
                      }
                      className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2.5 font-mono text-xs disabled:opacity-60"
                    />
                  </div>
                  <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3 space-y-2.5">
                    <div className="text-[10px] font-semibold uppercase text-zinc-400">
                      SEO Metadata
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px]">SEO Başlık</label>
                      <input
                        value={currentPage.seo.title || ''}
                        onChange={(e) =>
                          setCurrentPage({
                            ...currentPage,
                            seo: { ...currentPage.seo, title: e.target.value },
                          })
                        }
                        className="h-8 w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px]">Meta Açıklama</label>
                      <textarea
                        rows={3}
                        value={currentPage.seo.description || ''}
                        onChange={(e) =>
                          setCurrentPage({
                            ...currentPage,
                            seo: { ...currentPage.seo, description: e.target.value },
                          })
                        }
                        className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 p-2 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Orta Tuval */}
        <div className="min-w-0 flex-1 overflow-y-auto bg-zinc-100/70 dark:bg-zinc-950">
          <div
            className="mx-auto min-h-full transition-all"
            style={{
              maxWidth: viewport === 'mobile' ? 390 : viewport === 'tablet' ? 768 : '100%',
            }}
          >
            <LandingPageCanvas
              blocks={currentPage.blocks}
              selectedBlockId={selectedBlockId}
              insertTarget={insertTarget}
              onSelectBlock={setSelectedBlockId}
              onSetInsertTarget={setInsertTarget}
              onDeleteBlock={deleteBlock}
              onDuplicateBlock={duplicateBlockById}
              onMoveBlock={moveBlock}
              onApplyTemplate={applyTemplate}
              isPreviewMode={isPreviewMode}
            />
          </div>
        </div>

        {/* Sağ Panel: Seçili Blok Ayarları */}
        {selectedBlock && !isPreviewMode && (
          <aside className="flex w-64 shrink-0 flex-col border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
            <BlockSettings
              block={selectedBlock}
              onUpdate={(updates) => updateBlock(selectedBlock.id, updates)}
              onClose={() => setSelectedBlockId(null)}
            />
          </aside>
        )}
      </div>
    </div>
  );
}
