// RAUMOPS ERP — Akıllı Poz Kütüphanesi ve Otomatik Poz Aktarım Sistemi Tipleri

export type PozSubMenu =
  | 'ana-kutuphane'
  | 'otomatik-cekme'
  | 'kaynak-kurumlar'
  | 'yeni-poz'
  | 'ozel-pozlarim'
  | 'poz-analizleri'
  | 'poz-eslestirme'
  | 'guncelleme-merkezi'
  | 'excel-pdf-aktarma'
  | 'degisiklik-gecmisi'
  | 'poz-arsivi';

export interface PozSubMenuDef {
  id: PozSubMenu;
  label: string;
  shortLabel: string;
  description: string;
}

export const POZ_SUBMENUS: PozSubMenuDef[] = [
  { id: 'ana-kutuphane', label: 'Ana Poz Kütüphanesi', shortLabel: 'Kütüphane', description: 'Resmî ve şirket pozları, Poz Dedektifi arama' },
  { id: 'otomatik-cekme', label: 'Otomatik Poz Çekme', shortLabel: 'Otomatik Çekme', description: 'Kaynak adaptörleri ile yayın kontrolü ve çekme' },
  { id: 'kaynak-kurumlar', label: 'Kaynak Kurum Yönetimi', shortLabel: 'Kaynaklar', description: 'ÇŞİDB, KGM, DSİ, TEDAŞ ve özel kaynak tanımları' },
  { id: 'yeni-poz', label: 'Yeni Poz Ekle', shortLabel: 'Yeni Poz', description: '5 aşamalı manuel poz oluşturma sihirbazı' },
  { id: 'ozel-pozlarim', label: 'Özel Pozlarım', shortLabel: 'Özel Pozlar', description: 'Şirkete özel pozlar, teklif ve kopya fiyatlar' },
  { id: 'poz-analizleri', label: 'Poz Analizleri', shortLabel: 'Analizler', description: 'Malzeme, işçilik, makine, nakliye analizleri' },
  { id: 'poz-eslestirme', label: 'Poz Eşleştirme', shortLabel: 'Eşleştirme', description: 'Özel poz ↔ resmî poz ilişkisi ve onay akışı' },
  { id: 'guncelleme-merkezi', label: 'Poz Güncelleme Merkezi', shortLabel: 'Güncelleme', description: 'Eski/yeni fiyat karşılaştırma ve seçici onay' },
  { id: 'excel-pdf-aktarma', label: 'Excel / PDF İçe Aktarma', shortLabel: 'Excel / PDF', description: 'Şablon, sütun eşleştirme, XML/CSV/PDF aktarım' },
  { id: 'degisiklik-gecmisi', label: 'Poz Değişiklik Geçmişi', shortLabel: 'Geçmiş', description: 'Denetim kayıtları ve kullanım geçmişi' },
  { id: 'poz-arsivi', label: 'Poz Arşivi', shortLabel: 'Arşiv', description: 'Arşivlenmiş ve kullanımdan kaldırılmış pozlar' },
];

export type SourceConnectionStatus =
  | 'bagli'
  | 'son_kontrol_basarili'
  | 'yeni_yayin_bulundu'
  | 'ice_aktarma_bekliyor'
  | 'lisans_gerekiyor'
  | 'baglanti_hatasi'
  | 'veri_formati_degismis'
  | 'bagli_degil';

export const SOURCE_STATUS_LABELS: Record<SourceConnectionStatus, string> = {
  bagli: 'Bağlı',
  son_kontrol_basarili: 'Son kontrol başarılı',
  yeni_yayin_bulundu: 'Yeni yayın bulundu',
  ice_aktarma_bekliyor: 'İçe aktarma bekliyor',
  lisans_gerekiyor: 'Lisans gerekiyor',
  baglanti_hatasi: 'Bağlantı hatası',
  veri_formati_degismis: 'Veri formatı değişmiş',
  bagli_degil: 'Bağlı değil',
};

export type AdapterType = 'api' | 'excel' | 'csv' | 'xml' | 'pdf' | 'web_check' | 'file_upload';

export interface PositionSource {
  id: string;
  code: string;
  name: string;
  short_name: string;
  source_type: 'resmi' | 'ozel' | 'tedarikci' | 'kurum_ici';
  official_url: string;
  feed_url: string;
  adapter_type: AdapterType;
  requires_license: boolean;
  license_note: string;
  is_active: boolean;
  check_interval_hours: number;
  connection_status: SourceConnectionStatus;
  last_checked_at: string | null;
  last_success_at: string | null;
  last_publication_label: string;
  last_content_hash: string;
  last_error: string;
}

export interface SmartPosition {
  id: string;
  poz_no: string;
  name: string;
  short_name?: string;
  main_group: string;
  sub_group: string;
  unit: string;
  poz_type: 'standart' | 'ozel';
  classification?: 'resmi' | 'ozel' | 'sirket_ortak';
  status?: 'aktif' | 'guncelleme_bekliyor' | 'arsiv' | 'kullanimdan_kaldirildi';
  source_id?: string | null;
  source_poz_id?: string;
  source_institution: string;
  source_book?: string;
  source_year: number;
  publication_period?: string;
  source_document?: string;
  unit_price: number;
  unit_cost: number;
  overhead_rate: number;
  profit_rate: number;
  currency: string;
  kdv_rate: number;
  price_method?: 'analiz' | 'manuel' | 'teklif' | 'kopya' | 'resmi_kaynak';
  is_vat_included?: boolean;
  is_shared_company?: boolean;
  price_date?: string | null;
  valid_from?: string | null;
  valid_until?: string | null;
  technical_spec: string;
  materials_info: string;
  labor_info: string;
  machinery_info: string;
  transport_info: string;
  is_active: boolean;
  is_archived: boolean;
  created_by?: string;
  created_at?: string;
  updated_at?: string;
}

export type ImportChangeType =
  | 'yeni'
  | 'fiyat_degisti'
  | 'aciklama_degisti'
  | 'birim_degisti'
  | 'analiz_degisti'
  | 'silindi'
  | 'degismedi'
  | 'mukerrer';

export const CHANGE_TYPE_LABELS: Record<ImportChangeType, string> = {
  yeni: 'Yeni Poz',
  fiyat_degisti: 'Fiyat Değişti',
  aciklama_degisti: 'Açıklama Değişti',
  birim_degisti: 'Birim Değişti',
  analiz_degisti: 'Analiz Değişti',
  silindi: 'Kaldırıldı',
  degismedi: 'Değişmedi',
  mukerrer: 'Mükerrer',
};

export interface ImportJobRecord {
  id: string;
  source_id: string | null;
  job_type: string;
  file_name: string;
  file_format: string;
  content_hash: string;
  status: string;
  total_rows: number;
  new_count: number;
  price_changed_count: number;
  desc_changed_count: number;
  unit_changed_count: number;
  removed_count: number;
  error_count: number;
  started_at: string;
  completed_at: string | null;
  summary_note: string;
}

export interface ImportStagingRow {
  id: string;
  import_job_id: string;
  source_id: string | null;
  publication_year: number;
  publication_period: string;
  poz_no: string;
  old_name: string;
  new_name: string;
  old_unit: string;
  new_unit: string;
  old_price: number | null;
  new_price: number | null;
  price_diff: number | null;
  work_group: string;
  technical_spec: string;
  change_type: ImportChangeType;
  confidence_score: number;
  review_status: 'bekliyor' | 'onaylandi' | 'reddedildi' | 'uygulandi';
  existing_position_id: string | null;
}

export interface PositionMappingRecord {
  id: string;
  custom_position_id: string;
  official_position_id: string;
  match_type: 'otomatik_oneri' | 'manuel';
  similarity_score: number;
  scope_mismatch_note: string;
  workflow_status: 'oneri' | 'teknik_kontrol' | 'onaylandi' | 'reddedildi';
  has_source_change_alert: boolean;
  source_change_note: string;
  checked_by: string;
  approved_by: string;
  approved_at: string | null;
  created_at: string;
}

export interface PositionChangeLogRecord {
  id: string;
  position_id: string | null;
  source_id: string | null;
  poz_no: string;
  action: string;
  change_summary: string;
  changed_by: string;
  created_at: string;
}

export interface NormalizedImportRow {
  poz_no: string;
  name: string;
  unit: string;
  unit_price: number;
  work_group?: string;
  technical_spec?: string;
  source_year?: number;
  publication_period?: string;
  confidence_score?: number;
  raw?: Record<string, unknown>;
}

export interface DetectiveMatchResult {
  position: SmartPosition;
  totalScore: number; // 0..100
  breakdown: {
    descriptionScore: number;
    unitScore: number;
    specScore: number;
    materialScore: number;
    qualityClassScore: number;
    scopeScore: number;
  };
  scopeMismatches: string[];
  requiresManualReview: boolean;
}
