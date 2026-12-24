// ============================================================================
// RAUMOPS ERP — ADIM 9: METRAJ VE ATAŞMAN MOTORU
// - Deterministik miktar + minha (eksiltme) hesabı
// - Poz + Mahal + Ölçü Satırı mükerrerlik kilidi (Kabul #2)
// - Onaysız metraj yeşil deftere/hakedişe giremez (Kabul #1)
// ============================================================================

import { roundQty } from './sozlesmePozCalc';
import type { UnifiedRole } from './rbac';

export type MeasurementType =
  | 'adet'
  | 'uzunluk'
  | 'alan'
  | 'hacim'
  | 'agirlik'
  | 'iscilik'
  | 'yuzde'
  | 'tutanak';

export type MetrajApprovalStatus = 'taslak' | 'kontrol_edildi' | 'onaylandi' | 'reddedildi' | 'iptal';
export type AtasmanStatus = 'taslak' | 'kontrol' | 'onaylandi' | 'reddedildi' | 'iptal';

export interface MetrajLineInput {
  id: string;
  contract_id: string;
  contract_position_id: string;
  space_id: string;
  atasman_id?: string | null;
  measurement_line_key: string;
  measurement_type: MeasurementType;
  description: string;
  adet: number;
  benzer: number;
  width: number;
  length: number;
  height: number;
  manual_qty?: number | null;
  is_deduction: boolean; // Minha (eksiltme) satırı
  approval_status: MetrajApprovalStatus;
  green_book_entry_id?: string | null;
  is_billed?: boolean;
  is_cancelled?: boolean;
}

/** Deterministik metraj miktarı (minha ise negatif, 4 ondalık) */
export function computeMetrajLineQty(row: Pick<
  MetrajLineInput,
  'measurement_type' | 'adet' | 'benzer' | 'width' | 'length' | 'height' | 'manual_qty' | 'is_deduction'
>): number {
  let raw = 0;
  const adet = Number(row.adet || 0);
  const benzer = Number(row.benzer || 1);
  const w = Number(row.width || 0);
  const l = Number(row.length || 0);
  const h = Number(row.height || 0);

  if (row.measurement_type === 'tutanak' || row.measurement_type === 'yuzde' || row.measurement_type === 'iscilik') {
    raw = Number(row.manual_qty ?? 0);
  } else if (row.measurement_type === 'adet') {
    raw = adet * benzer;
  } else if (row.measurement_type === 'uzunluk') {
    raw = adet * benzer * l;
  } else if (row.measurement_type === 'alan') {
    raw = adet * benzer * w * l;
  } else {
    // hacim veya agirlik
    raw = adet * benzer * w * l * h;
  }

  const signed = row.is_deduction ? -Math.abs(raw) : Math.abs(raw);
  return roundQty(signed);
}

/** Poz + Mahal + Ölçü Satırı düzeyinde benzersiz anahtar üretir */
export function buildMeasurementCompositeKey(
  contractId: string,
  contractPositionId: string,
  spaceId: string,
  lineKey: string
): string {
  return [
    contractId.trim(),
    contractPositionId.trim(),
    spaceId.trim(),
    lineKey.trim().toLocaleUpperCase('tr-TR'),
  ].join('::');
}

/** Kabul #2: Mükerrer metraj kontrolü (poz + mahal + ölçü satırı) */
export function detectDuplicateMetraj(
  candidate: Pick<MetrajLineInput, 'contract_id' | 'contract_position_id' | 'space_id' | 'measurement_line_key'>,
  existing: MetrajLineInput[]
): { duplicate: boolean; existingId?: string; key: string } {
  const key = buildMeasurementCompositeKey(
    candidate.contract_id,
    candidate.contract_position_id,
    candidate.space_id,
    candidate.measurement_line_key
  );
  for (const row of existing) {
    if (row.is_cancelled) continue;
    const rk = buildMeasurementCompositeKey(
      row.contract_id,
      row.contract_position_id,
      row.space_id,
      row.measurement_line_key
    );
    if (rk === key) {
      return { duplicate: true, existingId: row.id, key };
    }
  }
  return { duplicate: false, key };
}

/** Kabul #1 & #2: Yeşil deftere/hakedişe yalnızca onaylı ve henüz kilitlenmemiş metraj girebilir */
export function validateMetrajForGreenBook(row: MetrajLineInput): { ok: true } | { ok: false; error: string } {
  if (row.is_cancelled) {
    return { ok: false, error: 'İptal edilmiş metraj satırı yeşil deftere alınamaz.' };
  }
  if (row.approval_status !== 'onaylandi') {
    return {
      ok: false,
      error: `Onaysız metraj satırı (${row.approval_status}) yeşil deftere/hakedişe giremez.`,
    };
  }
  if (row.is_billed || row.green_book_entry_id) {
    return {
      ok: false,
      error: 'Bu metraj satırı daha önce hakedişe/yeşil deftere kilitlenmiş; ikinci kez alınamaz.',
    };
  }
  return { ok: true };
}

export function canEditMetrajRow(row: Pick<MetrajLineInput, 'approval_status' | 'is_billed' | 'green_book_entry_id' | 'is_cancelled'>): boolean {
  if (row.is_cancelled || row.is_billed || row.green_book_entry_id) return false;
  return row.approval_status === 'taslak' || row.approval_status === 'reddedildi';
}

const ATASMAN_TRANSITIONS: Record<AtasmanStatus, AtasmanStatus[]> = {
  taslak: ['kontrol', 'iptal'],
  kontrol: ['onaylandi', 'reddedildi', 'iptal'],
  reddedildi: ['kontrol', 'iptal'],
  onaylandi: [],
  iptal: [],
};

const ATASMAN_APPROVERS = new Set<UnifiedRole>(['proje_muduru', 'patron', 'sistem_yoneticisi']);

export function transitionAtasmanStatus(input: {
  currentStatus: AtasmanStatus;
  toStatus: AtasmanStatus;
  createdBy: string;
  actorId: string;
  actorRole: UnifiedRole;
  reason?: string;
  allowSelfApproval?: boolean;
}): { ok: true; nextStatus: AtasmanStatus } | { ok: false; error: string } {
  if (!(ATASMAN_TRANSITIONS[input.currentStatus] || []).includes(input.toStatus)) {
    return { ok: false, error: `Geçersiz ataşman geçişi: ${input.currentStatus} → ${input.toStatus}` };
  }
  if (input.toStatus === 'onaylandi') {
    if (!ATASMAN_APPROVERS.has(input.actorRole)) {
      return { ok: false, error: `Ataşman onay yetkisi yok (${input.actorRole}).` };
    }
    if (input.createdBy === input.actorId && !input.allowSelfApproval) {
      return { ok: false, error: 'Kişi kendi hazırladığı ataşmanı onaylayamaz.' };
    }
  }
  if ((input.toStatus === 'reddedildi' || input.toStatus === 'iptal') && (input.reason || '').trim().length < 3) {
    return { ok: false, error: 'Red veya iptal için en az 3 karakterli gerekçe zorunludur.' };
  }
  return { ok: true, nextStatus: input.toStatus };
}
