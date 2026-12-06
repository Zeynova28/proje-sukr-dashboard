import type { SupabaseClient } from '@supabase/supabase-js';
import type { WorkItem, WorkSection } from './supabase';

export interface WorkItemTemplate {
  code: string;
  name: string;
  unit: string;
  weight: number;
}

export const SECTION_TABS: { id: WorkSection; label: string; shortLabel: string }[] = [
  { id: 'hafriyat', label: 'Hafriyat ve Tekil İşler', shortLabel: 'Hafriyat ve Tekil İşler' },
  { id: 'kaba', label: 'Kaba İnşaat', shortLabel: 'Kaba İnşaat' },
  { id: 'ince', label: 'İnce İnşaat', shortLabel: 'İnce İnşaat' },
  { id: 'mekanik', label: 'Mekanik', shortLabel: 'Mekanik' },
  { id: 'elektrik', label: 'Elektrik', shortLabel: 'Elektrik' },
];

export const UNIT_OPTIONS = ['Götürü', 'm²', 'm³', 'ton', 'mt', 'Adet', 'Takım'];

export const HAFRIYAT_ITEMS: WorkItemTemplate[] = [];
export const KABA_ITEMS: WorkItemTemplate[] = [];
export const MEKANIK_ITEMS: WorkItemTemplate[] = [];
export const ELEKTRIK_ITEMS: WorkItemTemplate[] = [];

export const STANDARD_SECTION_ITEMS: Record<Exclude<WorkSection, 'ince'>, WorkItemTemplate[]> = {
  hafriyat: HAFRIYAT_ITEMS,
  kaba: KABA_ITEMS,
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
