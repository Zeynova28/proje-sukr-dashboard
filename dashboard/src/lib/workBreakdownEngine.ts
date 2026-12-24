// ============================================================================
// RAUMOPS ERP — MOTOR 2: WORK BREAKDOWN ENGINE (İMALAT KATALOĞU & İŞ PAKETLERİ)
// - Fiziksel yapı ağacından tamamen bağımsız 30 varsayılan kategori + özel kategori
// - 12 ölçü birimi + müşteri özel birimi
// - Global katalog değişikliği mevcut proje iş paketlerini otomatik DEĞİŞTİRMEZ
// ============================================================================

export type TrackingMethod = 'quantity' | 'percentage' | 'checklist' | 'milestone';
export type WeightMethod = 'quantity' | 'budget' | 'manual';

export interface WorkCategoryDef {
  code: string;
  name: string;
  sortOrder: number;
}

export interface WorkCatalogItem {
  id: string;
  code: string;
  name: string;
  categoryCode: string;
  subCategory?: string;
  unit: string;
  description?: string;
  defaultTrackingMethod: TrackingMethod;
  photoRequired: boolean;
  inspectionRequired: boolean;
  prerequisites: string[];
  defaultResponsibleRole: string;
  defaultWeight: number;
  isActive: boolean;
}

export interface WorkPackage {
  id: string;
  company_id: string;
  project_id: string;
  work_item_id: string | null;
  category_code: string;
  code: string;
  name: string;
  unit: string;
  tracking_method: TrackingMethod;
  approval_required: boolean;
  photo_required: boolean;
  weight_method: WeightMethod;
  manual_weight: number;
  budget_amount: number;
  assigned_subcontractor_id?: string | null;
  planned_start?: string | null;
  planned_end?: string | null;
  status:
    | 'baslamadi'
    | 'hazir'
    | 'devam_ediyor'
    | 'kontrol_bekliyor'
    | 'revizyon_gerekli'
    | 'onaylandi'
    | 'tamamlandi'
    | 'iptal_edildi';
}

/** 30 Ana İmalat Kategorisi */
export const DEFAULT_WORK_CATEGORIES: WorkCategoryDef[] = [
  { code: 'hafriyat', name: 'Hafriyat', sortOrder: 1 },
  { code: 'temel', name: 'Temel', sortOrder: 2 },
  { code: 'betonarme', name: 'Betonarme', sortOrder: 3 },
  { code: 'celik', name: 'Çelik Konstrüksiyon', sortOrder: 4 },
  { code: 'duvar', name: 'Duvar', sortOrder: 5 },
  { code: 'siva', name: 'Sıva', sortOrder: 6 },
  { code: 'sap', name: 'Şap', sortOrder: 7 },
  { code: 'su_yalitimi', name: 'Su Yalıtımı', sortOrder: 8 },
  { code: 'isi_yalitimi', name: 'Isı Yalıtımı', sortOrder: 9 },
  { code: 'cephe', name: 'Cephe', sortOrder: 10 },
  { code: 'dograma', name: 'Doğrama', sortOrder: 11 },
  { code: 'seramik', name: 'Seramik', sortOrder: 12 },
  { code: 'parke', name: 'Parke', sortOrder: 13 },
  { code: 'boya', name: 'Boya', sortOrder: 14 },
  { code: 'alcipan', name: 'Alçıpan', sortOrder: 15 },
  { code: 'asma_tavan', name: 'Asma Tavan', sortOrder: 16 },
  { code: 'elektrik', name: 'Elektrik', sortOrder: 17 },
  { code: 'mekanik', name: 'Mekanik', sortOrder: 18 },
  { code: 'temiz_su', name: 'Temiz Su', sortOrder: 19 },
  { code: 'pis_su', name: 'Pis Su', sortOrder: 20 },
  { code: 'hvac', name: 'HVAC', sortOrder: 21 },
  { code: 'yangin', name: 'Yangın Tesisatı', sortOrder: 22 },
  { code: 'asansor', name: 'Asansör', sortOrder: 23 },
  { code: 'peyzaj', name: 'Peyzaj', sortOrder: 24 },
  { code: 'cevre_duzenleme', name: 'Çevre Düzenleme', sortOrder: 25 },
  { code: 'yol', name: 'Yol', sortOrder: 26 },
  { code: 'altyapi', name: 'Altyapı', sortOrder: 27 },
  { code: 'makine_montaji', name: 'Makine Montajı', sortOrder: 28 },
  { code: 'otomasyon', name: 'Otomasyon', sortOrder: 29 },
  { code: 'test_devreye_alma', name: 'Test ve Devreye Alma', sortOrder: 30 },
];

/** 12 Standart Ölçü Birimi (müşteri kendi birimini de ekleyebilir) */
export const DEFAULT_WORK_UNITS: string[] = [
  'm²',
  'm³',
  'metre',
  'adet',
  'kg',
  'ton',
  'set',
  'paket',
  'saat',
  'gün',
  'kontrol',
  'yüzde',
];

export const DEFAULT_WORK_CATALOG_ITEMS: WorkCatalogItem[] = [
  { id: 'cat-beton', code: 'IML-BET-01', name: 'C30/37 Betonarme Betonu', categoryCode: 'betonarme', unit: 'm³', defaultTrackingMethod: 'quantity', photoRequired: true, inspectionRequired: true, prerequisites: ['IML-KAL-01'], defaultResponsibleRole: 'saha_muhendisi', defaultWeight: 15, isActive: true },
  { id: 'cat-duvar', code: 'IML-DUV-01', name: 'Tuğla / Gazbeton Duvar Örülmesi', categoryCode: 'duvar', unit: 'm²', defaultTrackingMethod: 'quantity', photoRequired: false, inspectionRequired: true, prerequisites: ['IML-BET-01'], defaultResponsibleRole: 'saha_muhendisi', defaultWeight: 8, isActive: true },
  { id: 'cat-siva', code: 'IML-SIV-01', name: 'Alçı / Çimento Esaslı Sıva', categoryCode: 'siva', unit: 'm²', defaultTrackingMethod: 'quantity', photoRequired: false, inspectionRequired: true, prerequisites: ['IML-DUV-01'], defaultResponsibleRole: 'saha_muhendisi', defaultWeight: 7, isActive: true },
  { id: 'cat-seramik', code: 'IML-SER-01', name: 'Islak Hacim Seramik Kaplama', categoryCode: 'seramik', unit: 'm²', defaultTrackingMethod: 'quantity', photoRequired: true, inspectionRequired: true, prerequisites: ['IML-SIV-01'], defaultResponsibleRole: 'saha_muhendisi', defaultWeight: 6, isActive: true },
  { id: 'cat-boya', code: 'IML-BOY-01', name: 'İç Cephe Astar + 2 Kat Boya', categoryCode: 'boya', unit: 'm²', defaultTrackingMethod: 'percentage', photoRequired: false, inspectionRequired: true, prerequisites: ['IML-SIV-01'], defaultResponsibleRole: 'saha_muhendisi', defaultWeight: 5, isActive: true },
  { id: 'cat-cephe', code: 'IML-CEP-01', name: 'Dış Cephe Mantolama & Kaplama', categoryCode: 'cephe', unit: 'm²', defaultTrackingMethod: 'quantity', photoRequired: true, inspectionRequired: true, prerequisites: ['IML-DUV-01'], defaultResponsibleRole: 'proje_muduru', defaultWeight: 10, isActive: true },
  { id: 'cat-elektrik', code: 'IML-ELK-01', name: 'Kuvvetli / Zayıf Akım Tesisatı', categoryCode: 'elektrik', unit: 'kontrol', defaultTrackingMethod: 'checklist', photoRequired: true, inspectionRequired: true, prerequisites: ['IML-DUV-01'], defaultResponsibleRole: 'saha_muhendisi', defaultWeight: 8, isActive: true },
  { id: 'cat-asansor', code: 'IML-ASN-01', name: 'Asansör Ray, Kabin & Devreye Alma', categoryCode: 'asansor', unit: 'set', defaultTrackingMethod: 'milestone', photoRequired: true, inspectionRequired: true, prerequisites: ['IML-BET-01'], defaultResponsibleRole: 'proje_muduru', defaultWeight: 6, isActive: true },
];

/**
 * Global katalog öğesinden proje iş paketi örneği üretir (Snapshot).
 * Sonradan global katalog değiştirilse bile bu iş paketi etkilenmez.
 */
export function instantiateWorkPackageFromCatalog(input: {
  companyId: string;
  projectId: string;
  catalogItem: WorkCatalogItem;
  weightMethod?: WeightMethod;
  budgetAmount?: number;
  plannedStart?: string | null;
  plannedEnd?: string | null;
}): WorkPackage {
  return {
    id: `wp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    company_id: input.companyId,
    project_id: input.projectId,
    work_item_id: input.catalogItem.id,
    category_code: input.catalogItem.categoryCode,
    code: input.catalogItem.code,
    name: input.catalogItem.name,
    unit: input.catalogItem.unit,
    tracking_method: input.catalogItem.defaultTrackingMethod,
    approval_required: input.catalogItem.inspectionRequired,
    photo_required: input.catalogItem.photoRequired,
    weight_method: input.weightMethod ?? 'quantity',
    manual_weight: input.catalogItem.defaultWeight,
    budget_amount: Number(input.budgetAmount ?? 0),
    planned_start: input.plannedStart ?? null,
    planned_end: input.plannedEnd ?? null,
    status: 'baslamadi',
  };
}
