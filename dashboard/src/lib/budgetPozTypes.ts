// RAUMOPS - Poz Merkezli Bütçe ve Maliyet Yönetimi Tipleri

export type BudgetSubTab =
  | 'genel'
  | 'projeler'
  | 'poz-butce'
  | 'poz-yonetimi'
  | 'poz-analiz'
  | 'malzeme'
  | 'iscilik'
  | 'taseron'
  | 'makine'
  | 'genel-gider'
  | 'revizyon'
  | 'tahmin'
  | 'karlilik'
  | 'raporlar';

export interface BudgetMenuDef {
  id: BudgetSubTab;
  label: string;
  shortLabel: string;
  description: string;
}

export const BUDGET_MENU_ITEMS: BudgetMenuDef[] = [
  { id: 'genel', label: 'Genel Bakış', shortLabel: 'Genel Bakış', description: 'Bütün projelerin bütçe ve maliyet durumu' },
  { id: 'projeler', label: 'Proje Bütçeleri', shortLabel: 'Proje Bütçesi', description: 'Proje bütçesi oluşturma ve versiyon yönetimi' },
  { id: 'poz-butce', label: 'Poz Bazlı Bütçe', shortLabel: 'Poz Bütçesi', description: 'Pozların bütçe ve miktar tanımları' },
  { id: 'poz-yonetimi', label: 'Poz Yönetimi & Kütüphane', shortLabel: 'Poz Yönetimi', description: 'Akıllı poz kütüphanesi, otomatik çekme, Poz Dedektifi ve güncelleme merkezi' },
  { id: 'poz-analiz', label: 'Poz Maliyet Analizi', shortLabel: 'Poz Analizi', description: 'Her pozun gerçek maliyet hesaplaması' },
  { id: 'malzeme', label: 'Malzeme Maliyetleri', shortLabel: 'Malzeme', description: 'Satın alma taahhütleri ve stok tüketimi' },
  { id: 'iscilik', label: 'İşçilik Maliyetleri', shortLabel: 'İşçilik', description: 'Puantaj ve personel giderleri' },
  { id: 'taseron', label: 'Taşeron Maliyetleri', shortLabel: 'Taşeron', description: 'Taşeron sözleşmeleri ve hakedişler' },
  { id: 'makine', label: 'Makine ve Ekipman', shortLabel: 'Makine', description: 'Makine çalışma ve kira maliyetleri' },
  { id: 'genel-gider', label: 'Genel Giderler', shortLabel: 'Genel Gider', description: 'Şantiye ve ortak gider maliyet merkezleri' },
  { id: 'revizyon', label: 'Bütçe Revizyonları', shortLabel: 'Revizyonlar', description: 'Yeni keşif, miktar ve fiyat değişiklikleri' },
  { id: 'tahmin', label: 'Maliyet Tahmini', shortLabel: 'Tahmin (EAC)', description: 'Kalan iş ve tamamlanma maliyeti' },
  { id: 'karlilik', label: 'Kârlılık Analizi', shortLabel: 'Kârlılık', description: 'Poz ve proje bazında gerçek kârlılık' },
  { id: 'raporlar', label: 'Raporlar', shortLabel: 'Raporlar', description: 'Detaylı maliyet, sapma ve denetim raporları' },
];

export type SourceModule =
  | 'satinalma'
  | 'depo'
  | 'ik_puantaj'
  | 'hakedis_taseron'
  | 'hakedis_isveren'
  | 'makine'
  | 'genel_gider'
  | 'finans'
  | 'teknik_ofis'
  | 'saha';

export type FinancialStage =
  | 'taahhut'
  | 'mal_kabul'
  | 'stok'
  | 'tuketim'
  | 'gerceklesen'
  | 'fatura'
  | 'odeme'
  | 'gelir'
  | 'tahsilat';

export type AnalysisComponentType =
  | 'malzeme'
  | 'nakliye'
  | 'pompa'
  | 'iscilik'
  | 'makine'
  | 'taseron'
  | 'genel_gider'
  | 'diger';

export type OverheadAllocationMethod =
  | 'imalat_tutari'
  | 'iscilik_saati'
  | 'metraj_miktari'
  | 'makine_saati'
  | 'sabit_oran'
  | 'manuel';

export type BudgetVersionStatus = 'taslak' | 'onay_bekliyor' | 'onaylandi' | 'arsiv';
export type RevisionStatus = 'taslak' | 'onay_bekliyor' | 'onaylandi' | 'reddedildi';
export type ApprovalStatus = 'taslak' | 'onay_bekliyor' | 'onaylandi' | 'reddedildi';

export const SOURCE_MODULE_LABELS: Record<SourceModule, string> = {
  satinalma: 'Satın Alma',
  depo: 'Depo ve Stok',
  ik_puantaj: 'İK ve Puantaj',
  hakedis_taseron: 'Taşeron Hakediş',
  hakedis_isveren: 'İşveren Hakediş',
  makine: 'Makine ve Ekipman',
  genel_gider: 'Genel Gider',
  finans: 'Finans ve Muhasebe',
  teknik_ofis: 'Teknik Ofis',
  saha: 'Şantiye ve Saha',
};

export const FINANCIAL_STAGE_LABELS: Record<FinancialStage, string> = {
  taahhut: 'Taahhüt (Sipariş)',
  mal_kabul: 'Mal Kabul',
  stok: 'Stokta (Tüketilmedi)',
  tuketim: 'Depo Tüketimi',
  gerceklesen: 'Gerçekleşen Maliyet',
  fatura: 'Fatura (Cari Borç)',
  odeme: 'Ödeme (Nakit Çıkışı)',
  gelir: 'İşveren Geliri',
  tahsilat: 'Tahsilat (Nakit Girişi)',
};

export const COMPONENT_TYPE_LABELS: Record<AnalysisComponentType, string> = {
  malzeme: 'Malzeme',
  nakliye: 'Nakliye',
  pompa: 'Pompa',
  iscilik: 'İşçilik',
  makine: 'Makine / Ekipman',
  taseron: 'Taşeron',
  genel_gider: 'Genel Gider',
  diger: 'Diğer',
};

export const OVERHEAD_METHOD_LABELS: Record<OverheadAllocationMethod, string> = {
  imalat_tutari: 'İmalat Tutarına Göre',
  iscilik_saati: 'İşçilik Saatine Göre',
  metraj_miktari: 'Metraj Miktarına Göre',
  makine_saati: 'Makine Çalışma Saatine Göre',
  sabit_oran: 'Sabit Oran (%)',
  manuel: 'Manuel Dağıtım',
};

export const WORK_GROUPS = [
  'Kaba İnşaat',
  'İnce İşler',
  'Mekanik',
  'Elektrik',
  'Cephe',
  'Peyzaj',
  'Altyapı',
  'Genel Gider',
] as const;

export const OVERHEAD_DEFAULT_CODES = [
  { code: 'GG.001', name: 'Şantiye Elektrik Gideri', unit: 'ay' },
  { code: 'GG.002', name: 'Şantiye Su Gideri', unit: 'ay' },
  { code: 'GG.003', name: 'Şantiye Güvenlik Hizmeti', unit: 'ay' },
  { code: 'GG.004', name: 'Şantiye Yönetim Personeli', unit: 'ay' },
  { code: 'GG.005', name: 'Temizlik ve Ortak Alan Giderleri', unit: 'ay' },
];

export interface BudgetVersion {
  id: string;
  project_id: string;
  version_no: number;
  version_label: string;
  employer_name: string;
  project_manager: string;
  start_date: string | null;
  end_date: string | null;
  contract_amount: number;
  currency: string;
  status: BudgetVersionStatus;
  is_current: boolean;
  notes: string;
  approved_by: string | null;
  approved_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export type BudgetCostType =
  | 'dogrudan'
  | 'malzeme'
  | 'iscilik'
  | 'taseron'
  | 'makine'
  | 'nakliye'
  | 'genel_gider'
  | 'diger';

export const BUDGET_COST_TYPE_LABELS: Record<BudgetCostType, string> = {
  dogrudan: 'Doğrudan Maliyet',
  malzeme: 'Malzeme',
  iscilik: 'İşçilik',
  taseron: 'Taşeron',
  makine: 'Makine / Ekipman',
  nakliye: 'Nakliye',
  genel_gider: 'Genel Gider',
  diger: 'Diğer',
};

export interface BudgetPosition {
  id: string;
  project_id: string;
  budget_version_id: string | null;
  position_library_id: string | null;
  contract_id?: string | null;
  poz_code: string;
  poz_name: string;
  work_group: string;
  unit: string;
  is_overhead: boolean;
  overhead_method: OverheadAllocationMethod;
  discovery_qty: number;
  contract_qty: number;
  initial_qty: number;
  revised_qty: number;
  completed_qty: number;
  initial_unit_cost: number;
  revised_unit_cost: number;
  remaining_unit_estimate: number | null;
  revenue_unit_price: number;
  contract_revenue: number;
  is_active: boolean;
  notes: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface BudgetPositionAnalysis {
  id: string;
  project_id: string;
  budget_position_id: string;
  version_no: number;
  component_type: AnalysisComponentType;
  component_name: string;
  unit: string;
  budget_unit_cost: number;
  actual_unit_cost: number;
  supplier_name: string;
  notes: string;
  is_current: boolean;
  sort_order: number;
  created_at: string;
}

export interface BudgetCostEntry {
  id: string;
  project_id: string;
  budget_position_id: string;
  company_name?: string;
  contract_id?: string | null;
  block_id?: string | null;
  cost_type?: BudgetCostType;
  source_record_id?: string | null;
  source_module: SourceModule;
  financial_stage: FinancialStage;
  is_cost_recognized: boolean;
  document_no: string;
  party_name: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
  amount: number;
  over_budget_rate: number;
  block_name: string;
  floor_name: string;
  area_name: string;
  entry_date: string;
  approval_status: ApprovalStatus;
  source_ref_key: string | null;
  notes: string;
  created_by: string;
  created_at: string;
}

export interface BudgetRevision {
  id: string;
  project_id: string;
  budget_position_id: string;
  revision_no: number;
  revision_type: 'miktar' | 'fiyat' | 'miktar_ve_fiyat' | 'yeni_poz' | 'kapsam_disi';
  old_qty: number;
  new_qty: number;
  old_unit_cost: number;
  new_unit_cost: number;
  delta_amount: number;
  reason: string;
  status: RevisionStatus;
  requested_by: string;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
}

export interface BudgetOverheadAllocation {
  id: string;
  project_id: string;
  overhead_position_id: string;
  target_position_id: string;
  allocation_method: OverheadAllocationMethod;
  share_percent: number;
  allocated_amount: number;
  notes: string;
  created_at: string;
}

export interface BudgetAuditLog {
  id: string;
  project_id: string;
  entity_type: string;
  entity_id: string | null;
  action: string;
  actor_name: string;
  actor_role: string;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ComputedPozMetrics {
  position: BudgetPosition;
  initialBudget: number;
  revisedBudget: number;
  completedQty: number;
  remainingQty: number;
  actualCost: number;
  actualUnitCost: number;
  budgetUnitCost: number;
  unitCostDiff: number;
  // Ayrı finansal durumlar (çift sayım yok)
  committedAmount: number; // taahhut
  receivedAmount: number;  // mal_kabul
  stockAmount: number;     // stok
  consumedAmount: number;  // tuketim
  invoicedAmount: number;  // fatura
  paidAmount: number;      // odeme
  collectedAmount: number; // tahsilat
  // Kaynak bazlı gerçekleşen maliyet dağılımı
  materialCost: number;
  laborCost: number;
  subcontractorCost: number;
  machineCost: number;
  overheadCost: number;
  allocatedOverheadCost: number;
  // Kalan & EAC
  remainingBudget: number;
  remainingWorkEstimate: number;
  estimateAtCompletion: number;
  budgetVariance: number;
  budgetVariancePct: number;
  realizationPct: number;
  // Gelir & Kârlılık
  expectedRevenue: number;
  actualRevenue: number;
  estimatedProfit: number | null;
  profitMarginPct: number | null;
  // Uyarı bayrakları
  status: 'altinda' | 'risk' | 'ustunde';
  qtyOverrun: boolean;
}

export interface WorkGroupSummary {
  workGroup: string;
  pozCount: number;
  budget: number;
  actual: number;
  remaining: number;
  realizationPct: number;
  eac: number;
  variance: number;
  status: 'altinda' | 'ustunde';
}

export interface SubcontractorSummary {
  partyName: string;
  pozCount: number;
  contracted: number;
  actualHakedis: number;
  invoiced: number;
  paid: number;
  remaining: number;
}

export interface ProjectBudgetSummary {
  contractAmount: number;
  initialBudget: number;
  totalBudget: number;
  actualCost: number;
  remainingBudget: number;
  realizationPct: number;
  estimateAtCompletion: number;
  budgetVariance: number;
  budgetVariancePct: number;
  expectedRevenue: number;
  actualRevenue: number;
  estimatedProfit: number;
  profitMarginPct: number;
  // Ayrı finansal durum toplamları
  committedTotal: number;
  stockTotal: number;
  invoicedTotal: number;
  paidTotal: number;
  collectedTotal: number;
  // Maliyet kırılımı
  materialTotal: number;
  subcontractorTotal: number;
  laborTotal: number;
  machineTotal: number;
  overheadTotal: number;
  otherTotal: number;
}

export const POZ_CHECKLIST_ITEMS: { key: string; label: string }[] = [
  { key: 'proj_budget', label: 'Proje bazında bütçe oluşturma' },
  { key: 'poz_lib', label: 'Poz kütüphanesi entegrasyonu' },
  { key: 'poz_qty_price', label: 'Poz bazında hedef miktar ve birim fiyat' },
  { key: 'poz_analysis', label: 'Poz bazında detaylı fiyat analizi' },
  { key: 'init_rev_sep', label: 'İlk bütçe ve revize bütçe ayrımı' },
  { key: 'satinalma_link', label: 'Satın alma – poz bağlantısı' },
  { key: 'depo_link', label: 'Depo – poz bağlantısı' },
  { key: 'ik_link', label: 'İK ve puantaj – poz bağlantısı' },
  { key: 'taseron_link', label: 'Taşeron hakedişi – poz bağlantısı' },
  { key: 'saha_link', label: 'Saha metrajı – poz bağlantısı' },
  { key: 'makine_cost', label: 'Makine ve ekipman maliyetleri' },
  { key: 'genel_gider', label: 'Genel gider maliyet merkezleri' },
  { key: 'fatura_odeme', label: 'Fatura ve ödeme bağlantısı' },
  { key: 'taahhut_sep', label: 'Taahhüt ve gerçekleşen maliyet ayrımı' },
  { key: 'poz_variance', label: 'Poz bazlı bütçe sapması' },
  { key: 'eac', label: 'Tahmini tamamlanma maliyeti' },
  { key: 'poz_profit', label: 'Poz bazlı kârlılık analizi' },
  { key: 'rev_history', label: 'Revizyon ve onay geçmişi' },
  { key: 'proj_reports', label: 'Proje maliyet raporları' },
  { key: 'excel_pdf', label: 'Excel ve PDF raporlama' },
  { key: 'audit_logs', label: 'Yetki ve denetim kayıtları' },
];
