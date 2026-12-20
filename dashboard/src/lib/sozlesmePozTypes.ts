// ============================================================================
// ŞANTİYE ERP - SÖZLEŞME VE POZ YÖNETİMİ TİP TANIMLARI
// ============================================================================

export type HakedisSubModule =
  | 'genel-bakis'
  | 'gelir-hakedisi'
  | 'gider-hakedisi'
  | 'karlilik-analizi'
  | 'sozlesmeler'
  | 'poz-kutuphanesi'
  | 'sozlesme-pozlari'
  | 'poz-analizleri'
  | 'kesif-metraj'
  | 'iscilik-puantaj'
  | 'malzeme-mahsup'
  | 'fatura-tahsilat'
  | 'zeyilname-revizyon'
  | 'fiyat-farki'
  | 'avans-teminat'
  | 'kesin-hesap'
  | 'hakedis-hesaplama'
  | 'hakedis-onay'
  | 'hakedis-gecmisi'
  | 'hakedis-raporlari';

export const HAKEDIS_SUBMENUS: { id: HakedisSubModule; label: string; shortLabel: string }[] = [
  { id: 'genel-bakis', label: 'Hakediş Genel Bakış', shortLabel: 'Genel Bakış' },
  { id: 'gelir-hakedisi', label: 'Gelir Hakedişi (İşveren)', shortLabel: 'Gelir Hakedişi' },
  { id: 'gider-hakedisi', label: 'Gider Hakedişi (Taşeron)', shortLabel: 'Gider Hakedişi' },
  { id: 'karlilik-analizi', label: 'Gelir-Gider & Kârlılık Analizi', shortLabel: 'Kârlılık Analizi' },
  { id: 'sozlesmeler', label: 'Sözleşmeler', shortLabel: 'Sözleşmeler' },
  { id: 'poz-kutuphanesi', label: 'Poz Kütüphanesi', shortLabel: 'Poz Kütüphanesi' },
  { id: 'sozlesme-pozlari', label: 'Sözleşme Pozları', shortLabel: 'Sözleşme Pozları' },
  { id: 'poz-analizleri', label: 'Poz Analizleri', shortLabel: 'Poz Analizleri' },
  { id: 'kesif-metraj', label: 'Keşif ve Metraj', shortLabel: 'Keşif & Metraj' },
  { id: 'iscilik-puantaj', label: 'İşçilik ve Puantaj', shortLabel: 'Puantaj' },
  { id: 'malzeme-mahsup', label: 'Depo & Malzeme Mahsubu', shortLabel: 'Malzeme Mahsup' },
  { id: 'fatura-tahsilat', label: 'Fatura, Tahsilat & Ödeme', shortLabel: 'Fatura & Tahsilat' },
  { id: 'zeyilname-revizyon', label: 'Zeyilname ve Revizyonlar', shortLabel: 'Zeyilnameler' },
  { id: 'fiyat-farki', label: 'Fiyat Farkı Yönetimi', shortLabel: 'Fiyat Farkı' },
  { id: 'avans-teminat', label: 'Avans ve Teminat Yönetimi', shortLabel: 'Avans & Teminat' },
  { id: 'kesin-hesap', label: 'Kesin Hesap ve Kabul', shortLabel: 'Kesin Hesap' },
  { id: 'hakedis-hesaplama', label: 'Hakediş Hesaplama', shortLabel: 'Hakediş Hesapla' },
  { id: 'hakedis-onay', label: 'Hakediş Onay Süreci', shortLabel: 'Onay Süreci' },
  { id: 'hakedis-gecmisi', label: 'Hakediş Geçmişi', shortLabel: 'Hakediş Geçmişi' },
  { id: 'hakedis-raporlari', label: 'Hakediş Raporları', shortLabel: 'Raporlar' },
];

export type ContractType =
  | 'birim_fiyat'
  | 'goturu_bedel'
  | 'karma'
  | 'saat_gun'
  | 'malzeme_tedarik';

export const CONTRACT_TYPE_LABELS: Record<ContractType, string> = {
  birim_fiyat: 'Birim Fiyatlı Sözleşme',
  goturu_bedel: 'Götürü Bedel Sözleşme',
  karma: 'Karma Sözleşme',
  saat_gun: 'Saat / Gün Esaslı Hizmet',
  malzeme_tedarik: 'Malzeme Tedarik Sözleşmesi',
};

export type ContractStatus =
  | 'taslak'
  | 'onay_bekliyor'
  | 'onaylandi'
  | 'aktif'
  | 'askida'
  | 'suresi_uzatildi'
  | 'tamamlandi'
  | 'feshedildi'
  | 'iptal';

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  taslak: 'Taslak',
  onay_bekliyor: 'Onay Bekliyor',
  onaylandi: 'Onaylandı',
  aktif: 'Aktif',
  askida: 'Askıda',
  suresi_uzatildi: 'Süresi Uzatıldı',
  tamamlandi: 'Tamamlandı',
  feshedildi: 'Feshedildi',
  iptal: 'İptal Edildi',
};

export type ApprovalStatus =
  | 'taslak'
  | 'teknik_onay'
  | 'pm_onay'
  | 'finans_onay'
  | 'yonetici_onay'
  | 'onaylandi'
  | 'reddedildi';

export const APPROVAL_STATUS_LABELS: Record<ApprovalStatus, string> = {
  taslak: 'Taslak',
  teknik_onay: 'Teknik Kontrol',
  pm_onay: 'Proje Müdürü Onayı',
  finans_onay: 'Finans Onayı',
  yonetici_onay: 'Yönetici Onayı',
  onaylandi: 'Onaylandı',
  reddedildi: 'Reddedildi',
};

export const POSITION_GROUPS = [
  'İnşaat',
  'Betonarme',
  'Mimari',
  'Elektrik',
  'Mekanik',
  'Altyapı',
  'Peyzaj',
  'Yol',
  'İşçilik',
  'Malzeme',
  'Nakliye',
  'Makine',
] as const;

export const POSITION_SOURCES = [
  'Çevre, Şehircilik ve İklim Değişikliği Bakanlığı',
  'Karayolları Genel Müdürlüğü',
  'DSİ',
  'Diğer Kamu Kurumları',
  'Firma Özel',
  'Taşeron Özel',
  'Serbest Piyasa',
] as const;

export const POSITION_UNITS = [
  'm³',
  'm²',
  'mt',
  'kg',
  'ton',
  'adet',
  'takım',
  'saat',
  'gün',
  'ay',
  'pay',
  'götürü',
] as const;

export const AMENDMENT_TYPES: Record<string, string> = {
  yeni_poz: 'Yeni Poz Ekleme',
  miktar_artis: 'Poz Miktarı Artırma',
  miktar_azalis: 'Poz Miktarı Azaltma',
  fiyat_degisiklik: 'Birim Fiyat Değiştirme',
  yeni_is_grubu: 'Yeni İş Grubu Ekleme',
  bedel_artis: 'Sözleşme Bedeli Artırma',
  bedel_azalis: 'Sözleşme Bedeli Azaltma',
  sure_uzatimi: 'Süre Uzatma',
  kapsam_degisiklik: 'İş Kapsamı Değiştirme',
};

export const RESOURCE_TYPE_LABELS: Record<string, string> = {
  malzeme: 'Malzeme',
  iscilik: 'İşçilik',
  makine: 'Makine',
  nakliye: 'Nakliye',
  alt_analiz: 'Alt Analiz',
  diger: 'Diğer',
};

export interface PositionLibraryItem {
  id: string;
  project_id: string | null;
  poz_no: string;
  name: string;
  short_name: string;
  main_group: string;
  sub_group: string;
  unit: string;
  poz_type: 'standart' | 'ozel';
  source_institution: string;
  source_year: number;
  source_document: string;
  unit_price: number;
  unit_cost: number;
  overhead_rate: number;
  profit_rate: number;
  waste_rate: number;
  currency: string;
  kdv_rate: number;
  technical_spec: string;
  execution_terms: string;
  included_works: string;
  excluded_works: string;
  materials_info: string;
  labor_info: string;
  machinery_info: string;
  transport_info: string;
  valid_from: string | null;
  is_active: boolean;
  is_archived: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface PositionPriceVersion {
  id: string;
  position_id: string;
  price_year: number;
  effective_date: string;
  unit_price: number;
  currency: string;
  source_note: string;
  created_by: string;
  created_at: string;
}

export interface PositionAnalysis {
  id: string;
  position_id: string;
  version_no: number;
  title: string;
  direct_cost: number;
  overhead_rate: number;
  overhead_amount: number;
  profit_rate: number;
  profit_basis: 'direct' | 'direct_plus_overhead';
  profit_amount: number;
  calculated_unit_price: number;
  notes: string;
  is_current: boolean;
  created_by: string;
  created_at: string;
}

export interface PositionAnalysisResource {
  id: string;
  analysis_id: string;
  resource_type: 'malzeme' | 'iscilik' | 'makine' | 'nakliye' | 'alt_analiz' | 'diger';
  resource_code: string;
  resource_name: string;
  unit: string;
  quantity: number;
  waste_rate: number;
  unit_price: number;
  total_amount: number;
  sub_position_id: string | null;
  sort_order: number;
}

export interface ErpContract {
  id: string;
  project_id: string;
  contract_no: string;
  name: string;
  site_name: string;
  employer_name: string;
  contractor_name: string;
  subcontractor_name: string;
  tax_no: string;
  tax_office: string;
  authorized_person: string;
  phone: string;
  email: string;
  contract_type: ContractType;
  contract_direction?: 'gelir' | 'gider';
  sector_type: 'kamu' | 'ozel';
  retention_release_date?: string | null;
  warranty_months?: number;
  currency: string;
  initial_amount: number;
  current_amount: number;
  kdv_included: boolean;
  kdv_rate: number;
  hakedis_period: string;
  payment_term_days: number;
  payment_method: string;
  hakedis_day: number;
  approval_days: number;
  payment_days: number;
  work_increase_limit: number;
  work_decrease_limit: number;
  price_adjustment_enabled: boolean;
  price_adjustment_method: string;
  contract_date: string | null;
  site_delivery_date: string | null;
  start_date: string | null;
  planned_end_date: string | null;
  actual_end_date: string | null;
  subject: string;
  scope: string;
  contract_manager: string;
  technical_office_manager: string;
  project_manager: string;
  description: string;
  status: ContractStatus;
  approval_status: ApprovalStatus;
  current_version: number;
  advance_enabled: boolean;
  advance_amount: number;
  advance_rate: number;
  advance_payment_date: string | null;
  advance_deduction_method: string;
  advance_deduction_rate: number;
  advance_remaining: number;
  cash_bond_rate: number;
  performance_bond_rate: number;
  bond_amount: number;
  bond_type: string;
  bond_letter_no: string;
  bond_bank_name: string;
  bond_start_date: string | null;
  bond_end_date: string | null;
  bond_return_terms: string;
  bond_return_date: string | null;
  price_diff_config: Record<string, unknown>;
  work_schedule: Array<{
    work_group: string;
    planned_qty: number;
    monthly_target: number;
    progress_pct: number;
    delay_days: number;
  }>;
  approvals: Record<string, { user?: string; date?: string; note?: string; status?: string }>;
  created_by: string;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ContractDeductionRule {
  id?: string;
  contract_id?: string;
  deduction_type: string;
  name: string;
  calc_method: 'oran' | 'sabit';
  rate: number;
  fixed_amount: number;
  basis: 'hakedis_tutari' | 'kdv_tutari' | 'kdv_dahil_tutar';
  calc_order: number;
  valid_from: string | null;
  valid_to: string | null;
  is_active: boolean;
}

export interface ContractDocument {
  id: string;
  contract_id: string;
  doc_type: string;
  title: string;
  file_name: string;
  file_url: string;
  file_size: number;
  uploaded_by: string;
  created_at: string;
}

export interface ContractPosition {
  id: string;
  contract_id: string;
  project_id: string;
  position_id: string | null;
  row_no: number;
  poz_no: string;
  name: string;
  work_group: string;
  unit: string;
  contract_qty: number;
  unit_price: number;
  total_amount: number;
  prev_approved_qty: number;
  curr_period_qty: number;
  curr_approved_qty: number;
  draft_qty: number;
  rejected_qty: number;
  revision_status: 'orijinal' | 'revize' | 'yeni_poz';
  block_name: string;
  floor_name: string;
  apartment_no: string;
  mahal_name: string;
  section_name: string;
  site_area: string;
  schedule_item: string;
  location_breakdown: Array<{ block: string; floor?: string; mahal?: string; qty: number }>;
  technical_spec: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface ContractPursantajItem {
  id: string;
  contract_id: string;
  work_group: string;
  description: string;
  pursantaj_rate: number;
  prev_progress_rate: number;
  curr_progress_rate: number;
  sort_order: number;
}

export interface ContractAmendment {
  id: string;
  contract_id: string;
  project_id: string;
  amendment_no: string;
  amendment_date: string;
  amendment_type: string;
  description: string;
  old_contract_amount: number;
  amount_diff: number;
  new_contract_amount: number;
  extra_days: number;
  attachment_url: string;
  status: 'taslak' | 'onay_bekliyor' | 'onaylandi' | 'reddedildi';
  prepared_by: string;
  approved_by: string;
  approved_at: string | null;
  created_version_no: number | null;
  items: Array<{
    poz_no: string;
    name: string;
    old_qty: number;
    new_qty: number;
    old_price: number;
    new_price: number;
    diff_amount: number;
  }>;
  created_at: string;
}

export interface ContractPriceAdjustment {
  id: string;
  contract_id: string;
  project_id: string;
  period_label: string;
  base_date: string | null;
  current_date_val: string | null;
  index_source: string;
  base_index: number;
  current_index: number;
  weight_material: number;
  weight_labor: number;
  weight_machinery: number;
  weight_other: number;
  period_work_amount: number;
  formula_type: 'kamu_pn' | 'ozel_oran';
  pn_coefficient: number;
  adjustment_amount: number;
  notes: string;
  created_by: string;
  created_at: string;
}

export interface ContractFinancialMovement {
  id: string;
  contract_id: string;
  project_id: string;
  movement_category: 'avans' | 'teminat';
  movement_type: 'odeme' | 'mahsup' | 'kesinti' | 'iade';
  movement_date: string;
  amount: number;
  hakedis_no: string;
  description: string;
  created_by: string;
  created_at: string;
}

export interface ContractAuditLog {
  id: string;
  project_id: string | null;
  entity_type: string;
  entity_id: string;
  action: string;
  changed_by: string;
  old_value: Record<string, unknown> | null;
  new_value: Record<string, unknown> | null;
  description: string;
  created_at: string;
}

export type ErpRoleKey =
  | 'ADMIN'
  | 'PROJE_MUDURU'
  | 'TEKNIK_OFIS'
  | 'SATIN_ALMA'
  | 'FINANS'
  | 'SANTIYE_SEFI'
  | 'MUHASEBE';

export interface RolePermissions {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
  canExport: boolean;
  canViewFinancials: boolean;
  canOverrideQtyLimit: boolean;
}
