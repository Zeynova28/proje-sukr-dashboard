'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { Widget } from '@/components/ui/widget';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import {
  SYSTEM_PROJECT_TEMPLATES,
  type RichProjectTemplate,
} from '@/lib/projectTemplatesEngine';
import { UseTemplateWizard } from './UseTemplateWizard';

async function getHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export function ProjectTemplatesLibrary({ compact = false }: { compact?: boolean } = {}) {
  const router = useRouter();
  const [templates, setTemplates] = useState<RichProjectTemplate[]>(SYSTEM_PROJECT_TEMPLATES);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [scope, setScope] = useState<'all' | 'featured' | 'system' | 'company' | 'favorites'>('all');
  const [sortBy, setSortBy] = useState<'featured' | 'popular' | 'recent'>('featured');
  const [loading, setLoading] = useState(false);
  const [wizardTemplate, setWizardTemplate] = useState<RichProjectTemplate | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [failedImgs, setFailedImgs] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);

  // Şirket / Yönetici Özel Şablon Formu
  const [newTpl, setNewTpl] = useState({
    name: '',
    description: '',
    category_slug: 'ozel-proje',
    cover_image: '/images/templates/ozel-proje.png',
    status: 'published' as 'draft' | 'published',
  });

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ search, category, scope, sortBy });
      const res = await fetch(`/api/templates?${qs.toString()}`, { headers: await getHeaders() });
      const json = await res.json();
      if (json.ok && Array.isArray(json.templates)) {
        setTemplates(json.templates);
      }
    } catch {
      // Oturum yoksa sistem şablonları gösterilir
    } finally {
      setLoading(false);
    }
  }, [search, category, scope, sortBy]);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  const handleToggleFavorite = async (slug: string) => {
    const res = await fetch(`/api/templates/${encodeURIComponent(slug)}/favorite`, {
      method: 'POST',
      headers: await getHeaders(),
    });
    const json = await res.json();
    if (json.ok) {
      setTemplates((prev) => prev.map((t) => (t.slug === slug ? { ...t, isFavorite: json.isFavorite } : t)));
    }
  };

  const handleCreateCustomTemplate = async () => {
    if (!newTpl.name.trim()) return;
    const res = await fetch('/api/templates', {
      method: 'POST',
      headers: await getHeaders(),
      body: JSON.stringify({
        ...newTpl,
        is_system: false,
      }),
    });
    const json = await res.json();
    if (json.ok) {
      setCreateOpen(false);
      setNewTpl({ name: '', description: '', category_slug: 'ozel-proje', cover_image: '/images/templates/ozel-proje.png', status: 'published' });
      setNotice(`"${json.template.name}" şirket özel şablonu olarak kaydedildi.`);
      await loadTemplates();
    }
  };

  return (
    <div className="space-y-6">
      {/* Üst Tanıtım (Hero) Alanı — yalnızca tam /sablonlar sayfasında gösterilir */}
      {!compact && (
      <div className="overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="p-6 lg:col-span-7 lg:p-8 flex flex-col justify-center space-y-3">
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="outline">10 İnşaat Kategorisi</Badge>
              <Badge variant="outline">Görsel Katalog</Badge>
              <Badge variant="outline">Düzenlenebilir Yapı</Badge>
              <Badge variant="outline">Otomatik Modelleme</Badge>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white lg:text-3xl">PROJE ŞABLONLARI</h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Her inşaat projesi için hazır yapı modelleri oluşturun, kendi projenize göre düzenleyin ve imalat takip sisteminizi dakikalar içerisinde hazırlayın.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button size="sm" onClick={() => setCreateOpen(true)}>+ Özel Şablon Oluştur</Button>
              <Button size="sm" variant="outline" onClick={() => router.push('/modelleme')}>Yapı Ağacı Editörüne Git</Button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 p-3 lg:col-span-5 bg-zinc-100 dark:bg-zinc-900/40">
            {['/images/templates/konut.png', '/images/templates/villa.png', '/images/templates/ticari.png', '/images/templates/hastane.png'].map((src, i) => (
              <div key={src} className="aspect-[16/10] w-full overflow-hidden rounded-xl bg-zinc-200 dark:bg-zinc-900">
                <img src={src} alt={`Mimari proje örneği ${i + 1}`} className="block h-full w-full object-cover transition-transform duration-300 hover:scale-105" />
              </div>
            ))}
          </div>
        </div>
      </div>
      )}

      {notice && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-300">
          {notice}
        </div>
      )}

      {/* Arama ve Filtreleme */}
      <Widget>
        <div className="p-4 space-y-3">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <input
              placeholder="Şablon adı, kategori veya alt şablon ara (örn. Hastane, Rezidans, Otoyol)..."
              className="w-full md:max-w-md rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className="flex flex-wrap items-center gap-2">
              <select className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="all">Tüm Kategoriler (10)</option>
                {SYSTEM_PROJECT_TEMPLATES.map((t) => <option key={t.slug} value={t.categorySlug}>{t.categoryName}</option>)}
              </select>
              <select className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs" value={sortBy} onChange={(e) => setSortBy(e.target.value as 'featured' | 'popular' | 'recent')}>
                <option value="featured">Öne Çıkanlar</option>
                <option value="popular">En Çok Kullanılanlar</option>
                <option value="recent">Son Eklenenler</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {([
              ['all', 'Tümü'],
              ['featured', 'Öne Çıkanlar'],
              ['system', 'Sistem Şablonları'],
              ['company', 'Şirket Şablonları'],
              ['favorites', 'Favorilerim'],
            ] as Array<[typeof scope, string]>).map(([s, lbl]) => (
              <Button key={s} size="sm" variant={scope === s ? 'default' : 'outline'} onClick={() => setScope(s)}>
                {lbl}
              </Button>
            ))}
          </div>
        </div>
      </Widget>

      {loading && <div className="text-xs text-zinc-500">Şablonlar yükleniyor…</div>}

      {/* 3 Kolonlu Büyük Görsel Şablon Kartları */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3 items-stretch">
        {templates.map((tpl) => (
          <div
            key={tpl.slug}
            className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-sm transition-colors hover:border-zinc-300 dark:hover:border-zinc-700"
          >
            {/* Büyük Mimari Kapak Fotoğrafı */}
            <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden bg-gradient-to-br from-zinc-200 to-zinc-300 dark:from-zinc-800 dark:to-zinc-950">
              {!failedImgs[tpl.slug] ? (
                <img
                  src={tpl.coverImage}
                  alt={tpl.coverAlt || tpl.name}
                  loading="lazy"
                  onError={() => setFailedImgs((p) => ({ ...p, [tpl.slug]: true }))}
                  className="block h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xs text-zinc-500">
                  {tpl.categoryName}
                </div>
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
              <div className="absolute left-3 top-3 z-10 flex items-center gap-1.5">
                <span className="rounded-full bg-zinc-950/80 px-2.5 py-1 text-[11px] font-medium text-zinc-100 backdrop-blur">
                  {tpl.categoryName}
                </span>
                {!tpl.isSystem && (
                  <span className="rounded-full bg-blue-600/90 px-2 py-0.5 text-[10px] font-medium text-white">Özel</span>
                )}
              </div>
              <button
                type="button"
                aria-label="Favorilere ekle"
                onClick={() => handleToggleFavorite(tpl.slug)}
                className={`absolute right-3 top-3 z-10 rounded-full bg-zinc-950/75 px-2.5 py-1 text-xs backdrop-blur ${tpl.isFavorite ? 'text-amber-400' : 'text-zinc-300 hover:text-white'}`}
              >
                {tpl.isFavorite ? '★' : '☆'}
              </button>
            </div>

            {/* Kart İçeriği */}
            <div className="relative z-10 flex flex-1 flex-col justify-between bg-white dark:bg-zinc-950 p-5 space-y-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base font-semibold text-zinc-900 dark:text-white">{tpl.name}</h2>
                  <span className="shrink-0 text-[11px] text-zinc-500">v{tpl.templateVersion}</span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2">{tpl.description}</p>
                <div className="rounded-lg bg-zinc-100 dark:bg-zinc-900/80 px-3 py-2 text-[11px] text-zinc-700 dark:text-zinc-300 font-mono">
                  {tpl.structureSummary}
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <Badge variant="outline">{tpl.workCategories.length} İmalat Kategorisi</Badge>
                  <Badge variant="outline">{tpl.hierarchyLevels.length} Yapı Seviyesi</Badge>
                  <Badge variant="outline">{tpl.roomTypes.length} Mahal Türü</Badge>
                </div>
              </div>

              <div className="flex gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800/80">
                <Button size="sm" variant="outline" className="flex-1" onClick={() => router.push(`/sablonlar/${tpl.slug}`)}>
                  Şablonu İncele
                </Button>
                <Button size="sm" className="flex-1" onClick={() => setWizardTemplate(tpl)}>
                  Şablonu Kullan
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* 7 Adımlı Şablonu Kullan Sihirbazı */}
      {wizardTemplate && (
        <UseTemplateWizard
          template={wizardTemplate}
          open={Boolean(wizardTemplate)}
          onClose={() => setWizardTemplate(null)}
          onCreated={(proj) => router.push(`/${proj.code}/modelleme`)}
        />
      )}

      {/* Yeni Özel Şablon Oluşturma Modalı */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        panelClassName="max-w-lg w-full rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 p-6 shadow-2xl"
      >
        <div className="space-y-3 text-xs">
          <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Yeni Şirket Proje Şablonu Oluştur</h3>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              aria-label="Kapat"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white text-base"
            >
              ×
            </button>
          </div>
          <label className="block space-y-1">
            <span>Şablon Adı *</span>
            <input className="w-full rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1.5" value={newTpl.name} onChange={(e) => setNewTpl({ ...newTpl, name: e.target.value })} placeholder="Örn. 3+1 Standart Konut Şablonumuz" />
          </label>
          <label className="block space-y-1">
            <span>Kategori</span>
            <select className="w-full rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1.5" value={newTpl.category_slug} onChange={(e) => setNewTpl({ ...newTpl, category_slug: e.target.value })}>
              {SYSTEM_PROJECT_TEMPLATES.map((t) => <option key={t.slug} value={t.categorySlug}>{t.categoryName}</option>)}
            </select>
          </label>
          <label className="block space-y-1">
            <span>Açıklama</span>
            <textarea rows={3} className="w-full rounded border border-zinc-700 bg-zinc-900 p-2" value={newTpl.description} onChange={(e) => setNewTpl({ ...newTpl, description: e.target.value })} />
          </label>
          <label className="block space-y-1">
            <span>Kapak Görseli</span>
            <select className="w-full rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1.5" value={newTpl.cover_image} onChange={(e) => setNewTpl({ ...newTpl, cover_image: e.target.value })}>
              {SYSTEM_PROJECT_TEMPLATES.map((t) => <option key={t.slug} value={t.coverImage}>{t.categoryName} Görseli</option>)}
            </select>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button size="sm" variant="outline" onClick={() => setCreateOpen(false)}>İptal</Button>
            <Button size="sm" onClick={handleCreateCustomTemplate}>Şablonu Kaydet</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
