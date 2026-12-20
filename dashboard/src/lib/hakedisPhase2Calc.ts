// ============================================================================
// RAUMOPS HAKEDİŞ MODÜLÜ - İKİNCİ AŞAMA TİPLER VE HESAPLAMA MOTORU
// İki yönlü hakediş (Gelir = İşveren, Gider = Taşeron), tahakkuk/fatura/nakit
// ayrımı, KDV hariç faaliyet kârlılığı ve kesin hesap yardımcıları.
// ============================================================================

import { roundMoney, roundQty } from './sozlesmePozCalc';

export type HakedisDirection = 'gelir' | 'gider';

export interface BidirectionalHakedisRecord {
  id: string;
  project_id: string;
  contract_id?: string | null;
  report_no: string;
  period_index: number;
  hakedis_direction: HakedisDirection;
  employer_name: string;
  contractor_name: string;
  work_name: string;
  work_group: string;
  contract_no: string;
  contract_amount: number;
  manufacturing_period: string;
  issue_date: string | null;
  due_date: string | null;
  prev_amount: number; // KDV hariç önceki kümülatif
  curr_amount: number; // KDV hariç bu dönem imalat
  price_diff_amount: number;
  extra_work_amount: number;
  deduction_work_amount: number;
  kdv_rate: number;
  tevkifat_rate: number;
  advance_rate: number;
  advance_given: number;
  collateral_rate: number;
  material_offset_amount: number;
  labor_offset_amount: number;
  penalty_amount: number;
  other_tax_amount: number;
  stopaj_rate: number;
  barter_rate: number;
  invoice_no: string;
  invoice_date: string | null;
  invoice_amount: number;
  collected_or_paid_amount: number;
  last_payment_date: string | null;
  accounting_ref: string;
  bank_account_ref: string;
  approval_status: string;
  status_note: string;
}

export interface BidirectionalTotals {
  prevAmount: number;
  currWorkAmount: number;
  cumulativeWorkAmount: number;
  grossAmount: number; // İmalat + Fiyat Farkı + İlave İş - Eksiltme (KDV hariç)
  kdvAmount: number;
  tevkifatAmount: number;
  advanceDeduction: number;
  collateralDeduction: number;
  stopajDeduction: number;
  barterDeduction: number;
  otherDeductions: number; // Malzeme + İşçilik + Ceza + Diğer Vergi
  totalDeductions: number;
  grossWithTax: number; // KDV dahil - Tevkifat
  netAmount: number; // Net tahsil edilecek / ödenecek
  invoiceDiff: number; // Fatura - (Brüt + KDV - Tevkifat) veya Net fark
  remainingBalance: number; // Net - Tahsil/Ödenen
  isOverdue: boolean;
  overdueDays: number;
  maturityStatus: 'kapandi' | 'gecikti' | 'vadesinde' | 'beklemede';
}

/**
 * Hem Gelir (İşveren) hem Gider (Taşeron) hakedişleri için tek ortak hesaplama motoru.
 * Tahakkuk (grossAmount / netAmount), Fatura (invoice_amount) ve Nakit (collected_or_paid_amount)
 * birbirinden ayrı döner.
 */
export function calcBidirectionalHakedis(rec: {
  hakedis_direction: HakedisDirection;
  prev_amount?: number;
  curr_amount?: number;
  price_diff_amount?: number;
  extra_work_amount?: number;
  deduction_work_amount?: number;
  kdv_rate?: number;
  tevkifat_rate?: number;
  advance_rate?: number;
  collateral_rate?: number;
  stopaj_rate?: number;
  barter_rate?: number;
  material_offset_amount?: number;
  labor_offset_amount?: number;
  penalty_amount?: number;
  other_tax_amount?: number;
  invoice_amount?: number;
  collected_or_paid_amount?: number;
  due_date?: string | null;
}): BidirectionalTotals {
  const prevAmount = roundMoney(Number(rec.prev_amount || 0));
  const currWorkAmount = roundMoney(Number(rec.curr_amount || 0));
  const cumulativeWorkAmount = roundMoney(prevAmount + currWorkAmount);

  const priceDiff = roundMoney(Number(rec.price_diff_amount || 0));
  const extraWork = roundMoney(Number(rec.extra_work_amount || 0));
  const deductionWork = roundMoney(Number(rec.deduction_work_amount || 0));

  const grossAmount = roundMoney(currWorkAmount + priceDiff + extraWork - deductionWork);
  const kdvAmount = roundMoney(Math.max(0, grossAmount) * (Number(rec.kdv_rate || 0) / 100));
  const tevkifatAmount = roundMoney(kdvAmount * (Number(rec.tevkifat_rate || 0) / 100));
  const grossWithTax = roundMoney(grossAmount + kdvAmount - tevkifatAmount);

  const advanceDeduction = roundMoney(Math.max(0, grossAmount) * (Number(rec.advance_rate || 0) / 100));
  const collateralDeduction = roundMoney(Math.max(0, grossAmount) * (Number(rec.collateral_rate || 0) / 100));
  const stopajDeduction = roundMoney(Math.max(0, grossAmount) * (Number(rec.stopaj_rate || 0) / 100));
  const barterDeduction = roundMoney(Math.max(0, grossAmount) * (Number(rec.barter_rate || 0) / 100));

  const otherDeductions = roundMoney(
    Number(rec.material_offset_amount || 0) +
      Number(rec.labor_offset_amount || 0) +
      Number(rec.penalty_amount || 0) +
      Number(rec.other_tax_amount || 0)
  );

  const totalDeductions = roundMoney(
    advanceDeduction + collateralDeduction + stopajDeduction + barterDeduction + otherDeductions
  );

  const netAmount = roundMoney(Math.max(0, grossWithTax - totalDeductions));
  const paid = roundMoney(Number(rec.collected_or_paid_amount || 0));
  const remainingBalance = roundMoney(Math.max(0, netAmount - paid));
  const invoiceAmt = roundMoney(Number(rec.invoice_amount || 0));
  const invoiceDiff = invoiceAmt > 0 ? roundMoney(invoiceAmt - grossWithTax) : 0;

  let isOverdue = false;
  let overdueDays = 0;
  let maturityStatus: BidirectionalTotals['maturityStatus'] = 'beklemede';

  if (netAmount > 0 && remainingBalance <= 0.01) {
    maturityStatus = 'kapandi';
  } else if (rec.due_date) {
    const due = new Date(rec.due_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    due.setHours(0, 0, 0, 0);
    const diffDays = Math.floor((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays > 0 && remainingBalance > 0.01) {
      isOverdue = true;
      overdueDays = diffDays;
      maturityStatus = 'gecikti';
    } else {
      maturityStatus = 'vadesinde';
    }
  }

  return {
    prevAmount,
    currWorkAmount,
    cumulativeWorkAmount,
    grossAmount,
    kdvAmount,
    tevkifatAmount,
    advanceDeduction,
    collateralDeduction,
    stopajDeduction,
    barterDeduction,
    otherDeductions,
    totalDeductions,
    grossWithTax,
    netAmount,
    invoiceDiff,
    remainingBalance,
    isOverdue,
    overdueDays,
    maturityStatus,
  };
}

export interface HakedisPaymentRow {
  id: string;
  project_id: string;
  hakedis_report_id: string | null;
  contract_id: string | null;
  direction: HakedisDirection;
  party_name: string;
  invoice_no: string;
  invoice_date: string | null;
  payment_type: 'tahsilat' | 'odeme' | 'kismi' | 'avans' | 'mahsup' | 'iade';
  payment_method: string;
  payment_date: string;
  due_date: string | null;
  amount: number;
  bank_ref: string;
  accounting_voucher_no: string;
  notes: string;
  created_by: string;
  created_at: string;
}

export type CostCategory =
  | 'malzeme_satin_alma'
  | 'malzeme_depo'
  | 'iscilik'
  | 'makine'
  | 'nakliye'
  | 'pompa_ekipman'
  | 'santiye_genel'
  | 'taseron'
  | 'diger';

export const COST_CATEGORY_LABELS: Record<CostCategory, string> = {
  malzeme_satin_alma: 'Satın Alınan Malzemeler',
  malzeme_depo: 'Depodan Kullanılan Malzemeler',
  iscilik: 'İşçilik Maliyetleri',
  makine: 'Makine Maliyetleri',
  nakliye: 'Nakliye Giderleri',
  pompa_ekipman: 'Pompa ve Ekipman',
  santiye_genel: 'Şantiye Genel Giderleri',
  taseron: 'Taşeron Hakedişleri',
  diger: 'Diğer Proje Giderleri',
};

export interface ProjectCostEntry {
  id: string;
  project_id: string;
  contract_id: string | null;
  cost_category: CostCategory;
  work_group: string;
  poz_no: string;
  description: string;
  quantity: number;
  unit: string;
  unit_cost_excl_vat: number;
  amount_excl_vat: number;
  vat_rate: number;
  vat_amount: number;
  is_vat_deductible: boolean;
  budget_amount: number;
  entry_date: string;
  party_name: string;
  document_no: string;
  source_module: string;
  notes: string;
}

export interface SubcontractorMaterialIssue {
  id: string;
  project_id: string;
  contract_id: string | null;
  warehouse_id: string | null;
  material_id: string | null;
  material_name: string;
  unit: string;
  issued_qty: number;
  returned_qty: number;
  unit_cost: number;
  issue_date: string;
  received_by: string;
  subcontractor_name: string;
  work_group: string;
  poz_no: string;
  offset_status: 'bekliyor' | 'oneri' | 'onaylandi' | 'mahsup_edildi' | 'reddedildi' | 'iade';
  applied_hakedis_id: string | null;
  contract_clause_verified: boolean;
  approved_by: string;
  approved_at: string | null;
  notes: string;
}

export function calcMaterialIssueMetrics(issue: Pick<SubcontractorMaterialIssue, 'issued_qty' | 'returned_qty' | 'unit_cost'>) {
  const usedQty = roundQty(Math.max(0, Number(issue.issued_qty || 0) - Number(issue.returned_qty || 0)));
  const totalCost = roundMoney(usedQty * Number(issue.unit_cost || 0));
  return { usedQty, totalCost };
}

export type FinalAccountStage =
  | 'hazirlik'
  | 'gecici_kabul'
  | 'eksik_kusurlu'
  | 'is_tamamlama'
  | 'kesin_hesap'
  | 'son_hakedis'
  | 'kesin_kabul'
  | 'garanti_suresi'
  | 'teminat_iadesi'
  | 'kapatildi';

export const FINAL_ACCOUNT_STAGE_LABELS: Record<FinalAccountStage, string> = {
  hazirlik: 'Hazırlık',
  gecici_kabul: 'Geçici Kabul',
  eksik_kusurlu: 'Eksik & Kusurlu İşler',
  is_tamamlama: 'İş Tamamlama',
  kesin_hesap: 'Kesin Hesap',
  son_hakedis: 'Son Hakediş',
  kesin_kabul: 'Kesin Kabul',
  garanti_suresi: 'Garanti Süresi',
  teminat_iadesi: 'Teminat İadesi',
  kapatildi: 'Sözleşme Kapatıldı',
};

export interface DefectItem {
  id: string;
  title: string;
  block: string;
  severity: 'dusuk' | 'orta' | 'yuksek';
  status: 'acik' | 'giderildi';
  cost_estimate: number;
  resolved_at?: string;
}

export interface ContractFinalAccount {
  id: string;
  project_id: string;
  contract_id: string;
  direction: HakedisDirection;
  stage: FinalAccountStage;
  provisional_acceptance_date: string | null;
  defects_deadline: string | null;
  defects_list: DefectItem[];
  completion_date: string | null;
  final_account_amount: number;
  final_hakedis_no: string;
  final_hakedis_amount: number;
  remaining_receivable: number;
  remaining_payable: number;
  final_acceptance_date: string | null;
  warranty_start_date: string | null;
  warranty_end_date: string | null;
  collateral_held_amount: number;
  collateral_refunded_amount: number;
  collateral_refund_date: string | null;
  closed_at: string | null;
  closed_by: string;
  notes: string;
}

export interface HakedisLaborLog {
  id: string;
  project_id: string;
  contract_id: string | null;
  log_date: string;
  work_group: string;
  poz_no: string;
  worker_type: 'kendi' | 'taseron';
  subcontractor_name: string;
  worker_count: number;
  regular_hours: number;
  overtime_hours: number;
  daily_cost_excl_vat: number;
  planned_worker_count: number;
  notes: string;
}

export const MEASUREMENT_TYPE_LABELS = {
  adet: 'Adet',
  uzunluk: 'Uzunluk (m)',
  alan: 'Alan (m²)',
  hacim: 'Hacim (m³)',
  agirlik: 'Ağırlık (kg/ton)',
  iscilik: 'İşçilik (Adam-Gün)',
  yuzde: 'Yüzdesel İlerleme (%)',
  tutanak: 'Tutanak Esaslı',
} as const;

export function calcEnhancedMetrajQty(row: {
  measurement_type?: string;
  sheet_no?: string;
  adet?: number;
  benzer?: number;
  width?: number;
  length?: number;
  height?: number;
  manual_qty?: number | null;
  deduction_qty?: number;
  is_deduction?: boolean;
}): number {
  const mType = row.measurement_type || (row.sheet_no === '05' || row.sheet_no === '11' ? 'tutanak' : 'alan');
  let base = 0;

  if (mType === 'tutanak' || mType === 'yuzde' || mType === 'iscilik' || mType === 'agirlik') {
    base = row.manual_qty != null ? Number(row.manual_qty) : Number(row.adet || 0) * Number(row.benzer || 1);
  } else if (mType === 'adet') {
    base = Number(row.adet || 0) * Number(row.benzer || 1);
  } else if (mType === 'uzunluk') {
    base = Number(row.adet || 0) * Number(row.benzer || 1) * Number(row.length || 0);
  } else if (mType === 'alan') {
    base = Number(row.adet || 0) * Number(row.benzer || 1) * Number(row.width || 0) * Number(row.length || 0);
  } else {
    // hacim veya varsayılan
    base =
      Number(row.adet || 0) *
      Number(row.benzer || 1) *
      Number(row.width || 0) *
      Number(row.length || 0) *
      Number(row.height || 0);
  }

  const ded = Math.abs(Number(row.deduction_qty || 0));
  const net = row.is_deduction ? -Math.abs(base) : base - ded;
  return roundQty(net);
}
