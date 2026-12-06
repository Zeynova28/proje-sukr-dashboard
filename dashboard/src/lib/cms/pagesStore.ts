import { supabase } from '@/lib/supabase';
import { loadSiteConfig } from '@/lib/siteConfig';
import { createAboutTemplateBlocks, createLegalTemplateBlocks } from './blockCatalog';
import { LEGAL_PAGES } from './legalCatalog';
import {
  isLandingBlockSection,
  type CmsPageData,
  type LandingBlockSection,
} from './pageEditorTypes';

export const CMS_PAGES_STORAGE_KEY = 'proje_sukr_cms_pages_v1';
export const CMS_PAGES_UPDATED_EVENT = 'proje-sukr-cms-pages-updated';

export function normalizePageBlocks(raw: unknown): LandingBlockSection[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  return raw.filter(isLandingBlockSection).map((section) => {
    if (section.blockType === 'container' && Array.isArray(section.content.children)) {
      return {
        ...section,
        content: {
          ...section.content,
          children: normalizePageBlocks(section.content.children),
        },
      };
    }
    return section;
  });
}

export function buildDefaultCmsPages(): CmsPageData[] {
  const now = new Date().toISOString();
  const imprint = loadSiteConfig().imprint;

  const legalPages: CmsPageData[] = LEGAL_PAGES.map((def) => ({
    id: `legal_${def.slug}`,
    title: def.title,
    slug: def.slug,
    path: def.path,
    category: 'legal',
    blocks: createLegalTemplateBlocks(def.title, def.subtitle, def.buildSections(imprint)),
    seo: {
      title: `${def.title} | ${imprint.brandName}`,
      description: def.subtitle,
      keywords: `${def.navLabel}, ${imprint.brandName}, yasal politika`,
    },
    settings: {
      headerStyle: 'default',
      footerStyle: 'default',
      fullWidth: false,
    },
    is_published: true,
    created_at: now,
    updated_at: now,
  }));

  const aboutPage: CmsPageData = {
    id: 'corp_hakkimizda',
    title: 'Hakkımızda',
    slug: 'hakkimizda',
    path: '/p/hakkimizda',
    category: 'corporate',
    blocks: createAboutTemplateBlocks(),
    seo: {
      title: `Hakkımızda | ${imprint.brandName}`,
      description: 'Şantiyem Paneli ekibi, mühendislik yaklaşımımız ve vizyonumuz.',
      keywords: 'şantiyem paneli, hakkımızda, inşaat yazılımı',
    },
    settings: {
      headerStyle: 'default',
      footerStyle: 'default',
      fullWidth: false,
    },
    is_published: true,
    created_at: now,
    updated_at: now,
  };

  return [...legalPages, aboutPage];
}

export function ensureDefaultPages(existing: CmsPageData[]): CmsPageData[] {
  const defaults = buildDefaultCmsPages();
  const bySlug = new Map(existing.map((p) => [p.slug, p]));
  const merged = [...existing];
  for (const def of defaults) {
    if (!bySlug.has(def.slug)) {
      merged.push(def);
    }
  }
  return merged;
}

export function loadCmsPages(): CmsPageData[] {
  if (typeof window === 'undefined') return buildDefaultCmsPages();
  try {
    const raw = window.localStorage.getItem(CMS_PAGES_STORAGE_KEY);
    if (!raw) {
      const seeded = buildDefaultCmsPages();
      window.localStorage.setItem(CMS_PAGES_STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as CmsPageData[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const seeded = buildDefaultCmsPages();
      window.localStorage.setItem(CMS_PAGES_STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const normalized = parsed.map((p) => ({
      ...p,
      blocks: normalizePageBlocks(p.blocks),
    }));
    return normalized;
  } catch {
    return buildDefaultCmsPages();
  }
}

export function saveCmsPages(pages: CmsPageData[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CMS_PAGES_STORAGE_KEY, JSON.stringify(pages));
    window.dispatchEvent(new CustomEvent(CMS_PAGES_UPDATED_EVENT, { detail: pages }));
  } catch {
    // ignore storage errors
  }
}

export async function loadCmsPagesRemote(): Promise<CmsPageData[]> {
  const local = loadCmsPages();
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'cms_pages')
      .maybeSingle();
    if (!error && Array.isArray(data?.value) && data.value.length > 0) {
      const remote = (data.value as CmsPageData[]).map((p) => ({
        ...p,
        blocks: normalizePageBlocks(p.blocks),
      }));
      const ensured = ensureDefaultPages(remote);
      saveCmsPages(ensured);
      return ensured;
    }
  } catch {
    // fallback to local
  }
  return ensureDefaultPages(local);
}

export async function saveCmsPagesRemote(pages: CmsPageData[]): Promise<void> {
  saveCmsPages(pages);
  try {
    await supabase
      .from('site_settings')
      .upsert(
        { key: 'cms_pages', value: pages, updated_at: new Date().toISOString() },
        { onConflict: 'key' }
      );
  } catch {
    // localStorage already saved
  }
}

export function findCmsPageBySlug(slug: string): CmsPageData | null {
  const pages = loadCmsPages();
  return pages.find((p) => p.slug === slug) ?? null;
}
