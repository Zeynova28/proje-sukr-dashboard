// ============================================================================
// RAUMOPS ERP — ADIM 6: SÖZLEŞME YÖNETİMİ İŞ KURALLARI MOTORU
// - Durum makinesi: taslak > onayda > yururlukte > askida | tamamlandi | feshedildi
// - Yürürlükteki sözleşme doğrudan düzenlenemez (değişiklik yalnızca ek protokolle)
// - Güncel bedel = ilk bedel + onaylı ek protokol bedelleri
// - Güncel bitiş = ilk bitiş + onaylı süre uzatımları
// - 32 sayılı Karar, YİGŞ 30.07.2025 sürüm ayrımı, eşzamanlı düzenleme (row_version)
// ============================================================================

import { roundMoney } from './sozlesmePozCalc';
import { evaluateDocumentReminder } from './masterCards';
import type { UnifiedRole } from './rbac';

export type ContractStatus =
  | 'taslak'
  | 'onayda'
  | 'yururlukte'
  | 'askida'
  | 'tamamlandi'
  | 'feshedildi'
  | 'iptal';

export type ContractDirection = 'gelir' | 'gider';
export type ContractSector = 'kamu' | 'ozel';
export type ContractPriceType = 'birim_fiyat' | 'goturu_bedel' | 'maliyet_arti_kar' | 'karma';
export type CurrencyCode = 'TRY' | 'USD' | 'EUR';

export interface ContractCore {
  id: string;
  company_id: string;
  project_id: string;
  party_id: string;
  contract_no: string;
  name: string;
  contract_direction: ContractDirection;
  sector_type: ContractSector;
  contract_type: ContractPriceType;
  rule_profile_version_id?: string | null;
  cost_plus_fee_rate?: number | null;
  subcontracted_from_contract_id?: string | null;
  tender_announcement_date?: string | null;
  currency: CurrencyCode;
  fx_exemption_reason?: string;
  fx_rate_source?: string;
  fx_rate_type?: string;
  fx_rate_date_rule?: string;
  initial_amount: number;
  contract_date?: string | null;
  site_delivery_date?: string | null;
  duration_days: number;
  planned_end_date?: string | null;
  delay_penalty_daily_rate?: number;
  delay_penalty_cap_rate?: number;
  work_increase_limit?: number;
  status: ContractStatus;
  row_version: number;
}

export interface ApprovedAmendmentSummary {
  id: string;
  amendment_no: string;
  status: 'taslak' | 'onayda' | 'onaylandi' | 'reddedildi' | 'iptal';
  amount_diff: number;
  extra_days: number;
}

export interface ContractGuardItem {
  id: string;
  kind: 'teminat' | 'sigorta';
  label: string;
  issuer: string;
  amount: number;
  expiry_date: string | null;
  remind_before_days: number;
  status: string;
}

const CONTRACT_TRANSITIONS: Record<ContractStatus, ContractStatus[]> = {
  taslak: ['onayda', 'iptal'],
  onayda: ['yururlukte', 'taslak', 'iptal'],
  yururlukte: ['askida', 'tamamlandi', 'feshedildi'],
  askida: ['yururlukte', 'feshedildi'],
  tamamlandi: [],
  feshedildi: [],
  iptal: [],
};

const CRITICAL_STATUS_ROLES = new Set<UnifiedRole>(['patron', 'sistem_yoneticisi']);

/** Yürürlükte veya kapalı sözleşme doğrudan düzenlenemez */
export function isContractDirectlyEditable(status: ContractStatus): boolean {
  return status === 'taslak';
}

/** YİGŞ 30.07.2025 / 32971 RG yürürlük ayrımı (01.09.2025 ve sonrası ilan edilen kamu ihaleleri) */
export function resolveYigsRuleVersion(
  sector: ContractSector,
  tenderAnnouncementDate?: string | null
): 'pre_2025_09' | 'rg_32971_2025_09' | null {
  if (sector !== 'kamu') return null;
  if (!tenderAnnouncementDate) return 'rg_32971_2025_09';
  return tenderAnnouncementDate >= '2025-09-01' ? 'rg_32971_2025_09' : 'pre_2025_09';
}

/** Sözleşme giriş doğrulaması (32 sayılı Karar + zorunlu alanlar + taşeron bağı) */
export function validateContractCore(c: Partial<ContractCore>): Record<string, { error: string; hint?: string }> {
  const errs: Record<string, { error: string; hint?: string }> = {};
  if (!c.contract_no?.trim()) errs.contract_no = { error: 'Sözleşme no zorunludur.', hint: 'Örn: SZL-2026-001' };
  if (!c.name?.trim() || c.name.trim().length < 3) errs.name = { error: 'Sözleşme adı en az 3 karakter olmalıdır.' };
  if (!c.party_id?.trim()) errs.party_id = { error: 'Taraf cari kartı seçilmelidir.', hint: 'Cari Kartlar ekranından ekleyebilirsiniz.' };
  if (!Number.isFinite(Number(c.initial_amount)) || Number(c.initial_amount) <= 0) {
    errs.initial_amount = { error: 'Sözleşme bedeli 0’dan büyük olmalıdır.' };
  }
  if (c.currency && c.currency !== 'TRY') {
    if (!c.fx_exemption_reason?.trim() || c.fx_exemption_reason.trim().length < 5) {
      errs.fx_exemption_reason = {
        error: 'Dövizli sözleşmede 32 sayılı Karar istisna gerekçesi zorunludur.',
        hint: 'İlgili mevzuat istisna maddesini/gerekçesini yazın.',
      };
    }
    if (!c.fx_rate_type?.trim() || !c.fx_rate_date_rule?.trim()) {
      errs.fx_rate_type = { error: 'Dövizli sözleşmede kur türü ve kur tarihi kuralı seçilmelidir.' };
    }
  }
  if (c.contract_direction === 'gider' && c.sector_type === 'kamu' && !c.subcontracted_from_contract_id) {
    // Uyarı seviyesi değil, opsiyonel ama bağlı işveren sözleşmesi varsa önerilir
  }
  return errs;
}

/** İlk hal + onaylı ek protokollerden güncel bedel, bitiş tarihi ve kalan gün hesabı */
export function computeContractCurrentState(
  contract: Pick<ContractCore, 'initial_amount' | 'site_delivery_date' | 'contract_date' | 'duration_days' | 'planned_end_date'>,
  amendments: ApprovedAmendmentSummary[],
  todayIso?: string
): {
  initialAmount: number;
  approvedAmountDiff: number;
  currentAmount: number;
  approvedExtraDays: number;
  initialEndDate: string | null;
  currentEndDate: string | null;
  remainingDays: number | null;
} {
  const approved = amendments.filter((a) => a.status === 'onaylandi');
  const approvedAmountDiff = roundMoney(approved.reduce((s, a) => s + Number(a.amount_diff || 0), 0));
  const approvedExtraDays = approved.reduce((s, a) => s + Number(a.extra_days || 0), 0);
  const initialAmount = roundMoney(Number(contract.initial_amount || 0));
  const currentAmount = roundMoney(initialAmount + approvedAmountDiff);

  let initialEndDate: string | null = contract.planned_end_date || null;
  if (!initialEndDate && (contract.site_delivery_date || contract.contract_date) && contract.duration_days > 0) {
    const base = new Date((contract.site_delivery_date || contract.contract_date) as string);
    if (!Number.isNaN(base.getTime())) {
      base.setUTCDate(base.getUTCDate() + Number(contract.duration_days));
      initialEndDate = base.toISOString().slice(0, 10);
    }
  }

  let currentEndDate = initialEndDate;
  if (initialEndDate && approvedExtraDays !== 0) {
    const d = new Date(initialEndDate);
    if (!Number.isNaN(d.getTime())) {
      d.setUTCDate(d.getUTCDate() + approvedExtraDays);
      currentEndDate = d.toISOString().slice(0, 10);
    }
  }

  let remainingDays: number | null = null;
  if (currentEndDate) {
    const today = todayIso ? new Date(todayIso) : new Date();
    const end = new Date(currentEndDate);
    remainingDays = Math.ceil((end.setHours(0, 0, 0, 0) - today.setHours(0, 0, 0, 0)) / (24 * 60 * 60 * 1000));
  }

  return {
    initialAmount,
    approvedAmountDiff,
    currentAmount,
    approvedExtraDays,
    initialEndDate,
    currentEndDate,
    remainingDays,
  };
}

/** İlk sözleşme hali ile güncel hal arasında sürüm karşılaştırma tablosu üretir */
export function buildContractVersionDiff(
  initial: { amount: number; endDate: string | null; durationDays: number },
  current: { amount: number; endDate: string | null; extraDays: number }
): Array<{ field: string; initialValue: string; currentValue: string; changed: boolean }> {
  return [
    {
      field: 'Sözleşme Bedeli',
      initialValue: initial.amount.toFixed(2),
      currentValue: current.amount.toFixed(2),
      changed: initial.amount !== current.amount,
    },
    {
      field: 'Toplam Süre (Gün)',
      initialValue: String(initial.durationDays),
      currentValue: String(initial.durationDays + current.extraDays),
      changed: current.extraDays !== 0,
    },
    {
      field: 'Bitiş Tarihi',
      initialValue: initial.endDate || '—',
      currentValue: current.endDate || '—',
      changed: initial.endDate !== current.endDate,
    },
  ];
}

/** Sözleşme durum geçişi + rol & gerekçe kontrolü */
export function transitionContractStatus(input: {
  currentStatus: ContractStatus;
  toStatus: ContractStatus;
  actorRole: UnifiedRole;
  reason?: string;
}): { ok: true; nextStatus: ContractStatus } | { ok: false; error: string } {
  const allowed = CONTRACT_TRANSITIONS[input.currentStatus] || [];
  if (!allowed.includes(input.toStatus)) {
    return {
      ok: false,
      error: `Geçersiz sözleşme durum geçişi: "${input.currentStatus}" → "${input.toStatus}".`,
    };
  }
  if (
    (input.toStatus === 'askida' || input.toStatus === 'feshedildi') &&
    !CRITICAL_STATUS_ROLES.has(input.actorRole)
  ) {
    return {
      ok: false,
      error: `Sözleşmeyi "${input.toStatus}" durumuna yalnızca Patron veya Sistem Yöneticisi alabilir.`,
    };
  }
  if (
    (input.toStatus === 'askida' || input.toStatus === 'feshedildi' || input.toStatus === 'iptal') &&
    (input.reason || '').trim().length < 3
  ) {
    return { ok: false, error: `"${input.toStatus}" işlemi için en az 3 karakterli gerekçe zorunludur.` };
  }
  return { ok: true, nextStatus: input.toStatus };
}

/** Eşzamanlı düzenleme kontrolü (Optimistic Lock: 409 Conflict) */
export function checkOptimisticVersion(
  expectedVersion: number,
  currentDbVersion: number
): { ok: true; nextVersion: number } | { ok: false; status: 409; error: string } {
  if (Number(expectedVersion) !== Number(currentDbVersion)) {
    return {
      ok: false,
      status: 409,
      error: `Eşzamanlı düzenleme çakışması (beklenen sürüm v${expectedVersion}, güncel sürüm v${currentDbVersion}). Lütfen sayfayı yenileyin.`,
    };
  }
  return { ok: true, nextVersion: currentDbVersion + 1 };
}

/** Benzer sözleşmeden yeni taslak kopyalama */
export function cloneContractAsDraft(
  source: ContractCore,
  newContractNo: string
): Omit<ContractCore, 'id'> {
  return {
    ...source,
    contract_no: newContractNo,
    name: `${source.name} (Kopya)`,
    status: 'taslak',
    row_version: 1,
    contract_date: null,
    site_delivery_date: null,
  };
}

/** Teminat ve sigorta vade uyarılarını kullanıcı ayarlı remind_before_days ile değerlendirir */
export function collectContractExpiryAlerts(items: ContractGuardItem[], todayIso?: string) {
  return items
    .filter((it) => it.status === 'aktif')
    .map((it) => ({
      ...it,
      reminder: evaluateDocumentReminder(it.expiry_date, it.remind_before_days, todayIso),
    }))
    .filter((x) => x.reminder.shouldNotify)
    .sort((a, b) => (a.reminder.daysLeft ?? 0) - (b.reminder.daysLeft ?? 0));
}
