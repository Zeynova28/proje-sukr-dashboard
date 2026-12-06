import type { SupabaseClient } from '@supabase/supabase-js';
import type { WorkItem, WorkSection } from './supabase';

export interface WorkItemTemplate {
  code: string;
  name: string;
  unit: string;
  weight: number;
}

export const SECTION_TABS: { id: WorkSection; label: string; shortLabel: string }[] = [
  { id: 'hafriyat', label: 'Hafriyat', shortLabel: 'Hafriyat' },
  { id: 'temel', label: 'Temel', shortLabel: 'Temel' },
  { id: 'kaba', label: 'Kaba İnşaat', shortLabel: 'Kaba İnşaat' },
  { id: 'duvar', label: 'Duvar', shortLabel: 'Duvar' },
  { id: 'cati', label: 'Çatı', shortLabel: 'Çatı' },
  { id: 'mekanik', label: 'Mekanik', shortLabel: 'Mekanik' },
  { id: 'ince', label: 'İnce İşler', shortLabel: 'İnce İşler' },
  { id: 'elektrik', label: 'Elektrik', shortLabel: 'Elektrik' },
];

/**
 * Kat bazlı yerine tekil "TAMAMLANMA" sütunu kullanan bölümler.
 */
export const SINGLE_FLOOR_SECTIONS: WorkSection[] = ['hafriyat', 'temel', 'cati'];

export function isSingleFloorSection(section: WorkSection): boolean {
  return SINGLE_FLOOR_SECTIONS.includes(section);
}

export const UNIT_OPTIONS = ['Götürü', 'm²', 'm³', 'ton', 'mt', 'Adet', 'Takım'];

export const HAFRIYAT_ITEMS: WorkItemTemplate[] = [];
export const TEMEL_ITEMS: WorkItemTemplate[] = [];
export const KABA_ITEMS: WorkItemTemplate[] = [];
export const DUVAR_ITEMS: WorkItemTemplate[] = [];
export const CATI_ITEMS: WorkItemTemplate[] = [];
export const MEKANIK_ITEMS: WorkItemTemplate[] = [];
export const ELEKTRIK_ITEMS: WorkItemTemplate[] = [];

export const STANDARD_SECTION_ITEMS: Record<Exclude<WorkSection, 'ince'>, WorkItemTemplate[]> = {
  hafriyat: HAFRIYAT_ITEMS,
  temel: TEMEL_ITEMS,
  kaba: KABA_ITEMS,
  duvar: DUVAR_ITEMS,
  cati: CATI_ITEMS,
  mekanik: MEKANIK_ITEMS,
  elektrik: ELEKTRIK_ITEMS,
};

/**
 * Varsayılan standart imalat şablonları boş bırakılmıştır;
 * kullanıcı her bölüm altındaki imalat kalemlerini sıfırdan kendisi ekler.
 */
export async function ensureStandardWorkItems(
  _supabase: SupabaseClient,
  _projectId: string,
  _existing: WorkItem[] = []
): Promise<WorkItem[]> {
  return [];
}
