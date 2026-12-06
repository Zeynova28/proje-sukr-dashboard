export interface HakedisReport {
  id?: string;
  project_id: string;
  report_no: string;
  period_index: number;
  employer_name: string;
  contractor_name: string;
  site_location: string;
  work_name: string;
  start_date: string;
  end_date: string;
  contract_amount: number;
  prepared_by: string;
  issue_date: string;
  contract_no: string;
  manufacturing_period: string;
  kdv_rate: number;
  tevkifat_rate: number;
  advance_given: number;
  advance_rate: number;
  collateral_rate: number;
  barter_given: number;
  barter_rate: number;
  stopaj_rate: number;
  cash_rate: number;
  check_rate: number;
  check_maturity: string;
  approvals: Record<string, string>;
}

export interface HakedisIcmalItem {
  id: string;
  project_id: string;
  row_no: number;
  section: string;
  contract_code: string;
  description: string;
  discovery_qty: number;
  unit: string;
  unit_price: number;
  metraj_sheet: string;
}

export interface HakedisMetrajRow {
  id: string;
  project_id: string;
  sheet_no: string;
  period_index: number;
  row_no: number;
  record_date: string | null;
  protocol_no: string;
  description: string;
  adet: number;
  benzer: number;
  width: number;
  length: number;
  height: number;
  unit: string;
  manual_qty: number | null;
}

export interface HakedisDeduction {
  id: string;
  project_id: string;
  row_no: number;
  group_name: string;
  description: string;
  period_amounts: Record<string, number>;
}

export const METRAJ_SHEETS = [
  '01',
  '02',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '09',
  '10',
  '11',
] as const;

export const isProtocolMetraj = (sheetNo: string) => sheetNo === '05' || sheetNo === '11';

export const DEFAULT_DEDUCTIONS: { row_no: number; group_name: string; description: string }[] = [
  { row_no: 1, group_name: 'Ortak Alan', description: 'Ortak Alan Kesintisi (Çöp Kesintisi)' },
  { row_no: 2, group_name: 'Ceza Kesintileri', description: 'İş Güvenliği Ceza Kesintisi' },
  { row_no: 3, group_name: 'Ceza Kesintileri', description: 'Teknik Personel Bulundurmama Kesintisi' },
  { row_no: 4, group_name: 'Ceza Kesintileri', description: 'Ara Termin Gecikme Cezası' },
  { row_no: 5, group_name: 'Ceza Kesintileri', description: 'Nefaset Kesintisi' },
  { row_no: 6, group_name: 'İmalata Yönelik Kesintiler', description: 'İşçilik (Tadilat Genel) Kesintisi' },
  { row_no: 7, group_name: 'İmalata Yönelik Kesintiler', description: 'İş Makinası Çalışma Kesintisi' },
  { row_no: 8, group_name: 'İmalata Yönelik Kesintiler', description: 'İmalata Zarar Verme Kesintisi' },
  { row_no: 9, group_name: 'Sözleşme ve Diğer Kesintiler', description: 'Şantiye Temizlik Atık Kesintisi' },
  { row_no: 10, group_name: 'Sözleşme ve Diğer Kesintiler', description: 'OSGB Hizmet Kesintisi (İş Güvenliği Kesintisi)' },
  { row_no: 11, group_name: 'Sözleşme ve Diğer Kesintiler', description: 'OSGB Hizmet Kesintisi (C Sınıfı Kesintisi)' },
  { row_no: 12, group_name: 'Sözleşme ve Diğer Kesintiler', description: 'Sağlık Tarama Kesintisi' },
  { row_no: 13, group_name: 'Sözleşme ve Diğer Kesintiler', description: 'Eğitim Kesintisi' },
  { row_no: 14, group_name: 'Sözleşme ve Diğer Kesintiler', description: 'OSGB Periyodik Bakım Kesintisi' },
  { row_no: 15, group_name: 'Yapılan Ödeme Kesintisi', description: 'SGK Prim Kesintisi' },
  { row_no: 16, group_name: 'Yapılan Ödeme Kesintisi', description: 'Şantiyeden Verilen Avans Kesintisi' },
];

export function calcMetrajRowQty(row: HakedisMetrajRow): number {
  if (isProtocolMetraj(row.sheet_no)) {
    return Number(row.manual_qty ?? 0);
  }
  return (
    Number(row.adet || 0) *
    Number(row.benzer || 0) *
    Number(row.width || 0) *
    Number(row.length || 0) *
    Number(row.height || 0)
  );
}

export function calcSheetPeriodQty(
  rows: HakedisMetrajRow[],
  sheetNo: string,
  periodIndex: number
) {
  let prev = 0;
  let curr = 0;
  rows.forEach((r) => {
    if (r.sheet_no !== sheetNo) return;
    const q = calcMetrajRowQty(r);
    if (r.period_index < periodIndex) prev += q;
    else if (r.period_index === periodIndex) curr += q;
  });
  return { prev, curr, total: prev + curr };
}

export function calcDeductionTotals(deductions: HakedisDeduction[], periodIndex: number) {
  let prev = 0;
  let curr = 0;
  deductions.forEach((d) => {
    const map = d.period_amounts ?? {};
    for (let p = 1; p <= 15; p++) {
      const val = Number(map[String(p)] ?? 0);
      if (p < periodIndex) prev += val;
      else if (p === periodIndex) curr += val;
    }
  });
  return { prev, curr, total: prev + curr };
}

export function calcKapakSummary(
  report: HakedisReport,
  icmalItems: HakedisIcmalItem[],
  metrajRows: HakedisMetrajRow[],
  deductions: HakedisDeduction[]
) {
  let prevAmount = 0;
  let currAmount = 0;

  icmalItems.forEach((item) => {
    const qty = calcSheetPeriodQty(metrajRows, item.metraj_sheet, report.period_index);
    const price = Number(item.unit_price || 0);
    prevAmount += qty.prev * price;
    currAmount += qty.curr * price;
  });

  const totalAmount = prevAmount + currAmount;
  const kdvAmount = currAmount * (Number(report.kdv_rate || 0) / 100);
  const tevkifatAmount = kdvAmount * (Number(report.tevkifat_rate || 0) / 100);
  const currGrandTotal = currAmount + kdvAmount - tevkifatAmount;

  const advanceCurr = currAmount * (Number(report.advance_rate || 0) / 100);
  const advancePrev = prevAmount * (Number(report.advance_rate || 0) / 100);
  const advanceTotal = advancePrev + advanceCurr;
  const advanceRemaining = Math.max(0, Number(report.advance_given || 0) - advanceTotal);

  const collateralCurr = currAmount * (Number(report.collateral_rate || 0) / 100);
  const collateralPrev = prevAmount * (Number(report.collateral_rate || 0) / 100);
  const collateralTotal = collateralPrev + collateralCurr;

  const barterCurr = currAmount * (Number(report.barter_rate || 0) / 100);
  const barterPrev = prevAmount * (Number(report.barter_rate || 0) / 100);
  const barterTotal = barterPrev + barterCurr;
  const barterRemaining = Math.max(0, Number(report.barter_given || 0) - barterTotal);

  const stopajCurr = currAmount * (Number(report.stopaj_rate || 0) / 100);
  const stopajPrev = prevAmount * (Number(report.stopaj_rate || 0) / 100);
  const stopajTotal = stopajPrev + stopajCurr;

  const otherDed = calcDeductionTotals(deductions, report.period_index);

  const currDeductionsTotal =
    advanceCurr + collateralCurr + barterCurr + stopajCurr + otherDed.curr;
  const allDeductionsTotal =
    advanceTotal + collateralTotal + barterTotal + stopajTotal + otherDed.total;

  const netPayable = Math.max(0, currGrandTotal - currDeductionsTotal);
  const cashPayable = netPayable * (Number(report.cash_rate || 0) / 100);
  const checkPayable = netPayable * (Number(report.check_rate || 0) / 100);

  const contractProgress =
    Number(report.contract_amount || 0) > 0
      ? (totalAmount / Number(report.contract_amount)) * 100
      : 0;

  return {
    prevAmount,
    currAmount,
    totalAmount,
    kdvAmount,
    tevkifatAmount,
    currGrandTotal,
    advancePrev,
    advanceCurr,
    advanceTotal,
    advanceRemaining,
    collateralPrev,
    collateralCurr,
    collateralTotal,
    barterPrev,
    barterCurr,
    barterTotal,
    barterRemaining,
    stopajPrev,
    stopajCurr,
    stopajTotal,
    otherDed,
    currDeductionsTotal,
    allDeductionsTotal,
    netPayable,
    cashPayable,
    checkPayable,
    contractProgress,
  };
}
