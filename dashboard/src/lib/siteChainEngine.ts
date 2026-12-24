// ============================================================================
// RAUMOPS ERP — TAM ZİNCİR MOTORU:
//   A) Import Doğrulama (BOQ_IMPORT | OPENING_IMPORT | ACCOUNTING_STATEMENT)
//   B) İmalat Günlüğü Özet Tutarlılığı & OVERRUN_HOLD Geçiş Motoru
//   C) İrsaliye Eşleştirme (MATCHED | PARTIAL | DISPUTED — parametrik tolerans)
//   D) Çevrimdışı (Offline) Ataçman Kuyruğu (client_uuid idempotency)
// Sabit sihirli sayı yoktur; tüm eşikler parametre olarak verilir.
// ============================================================================

import { roundDecimal } from './greenBookEngine';

export type ImportScope = 'BOQ_IMPORT' | 'OPENING_IMPORT' | 'ACCOUNTING_STATEMENT';

export type WorkItemGreenBookStatus =
  | 'DRAFT'
  | 'PENDING'
  | 'OVERRUN_HOLD'
  | 'REJECTED'
  | 'TRANSFERRED'
  | 'LOCKED';

export type OverrunCheckLevel = 'OK' | 'WARN' | 'OVERRUN_BLOCK';

export type WaybillMatchStatus = 'MATCHED' | 'PARTIAL' | 'DISPUTED';

export interface ImportStagingInputRow {
  row_no: number;
  boq_item_code: string;
  description?: string;
  unit: string;
  qty: number;
  unit_price: number;
  period_no?: number | null;
}

export interface ImportValidatedRow extends ImportStagingInputRow {
  validation_status: 'VALID' | 'ERROR';
  error_codes: string[];
  error_message: string;
}

export interface ImportDryRunResult {
  ok: boolean;
  can_commit: boolean;
  total_rows: number;
  valid_rows: number;
  error_rows: number;
  rows: ImportValidatedRow[];
  blocking_errors: string[];
}

export function validateImportBatch(params: {
  scope: ImportScope;
  rows: ImportStagingInputRow[];
  knownPositions: Map<string, { unit: string }>;
  lockedPeriodNos: Set<number>;
  targetPeriodNo?: number | null;
}): ImportDryRunResult {
  const { scope, rows, knownPositions, lockedPeriodNos, targetPeriodNo } = params;
  const blockingErrors: string[] = [];

  if (targetPeriodNo != null && lockedPeriodNos.has(targetPeriodNo)) {
    blockingErrors.push(`Onaylı/kilitli döneme (Dönem #${targetPeriodNo}) dışarıdan import yapılamaz.`);
  }

  const seenKeys = new Set<string>();
  const validated: ImportValidatedRow[] = [];

  for (const r of rows) {
    const codes: string[] = [];
    const msgs: string[] = [];
    const codeNorm = (r.boq_item_code || '').trim().toUpperCase();
    const unitNorm = (r.unit || '').trim().toLowerCase();

    if (!codeNorm) {
      codes.push('EKSIK_POZ_KODU');
      msgs.push('Poz kodu zorunludur.');
    }

    if (r.period_no != null && lockedPeriodNos.has(r.period_no)) {
      codes.push('KAPALI_DONEME_IMPORT_YASAK');
      msgs.push(`Dönem #${r.period_no} onaylı/kilitli olduğu için import yapılamaz.`);
    }

    if (scope !== 'BOQ_IMPORT' && codeNorm && !knownPositions.has(codeNorm)) {
      codes.push('BILINMEYEN_POZ');
      msgs.push(`"${codeNorm}" sözleşme poz listesinde bulunamadı.`);
    }

    const existing = knownPositions.get(codeNorm);
    if (existing && unitNorm && existing.unit.trim().toLowerCase() !== unitNorm) {
      codes.push('BIRIM_UYUSMAZLIGI');
      msgs.push(`Birim uyuşmazlığı: beklenen "${existing.unit}", gelen "${r.unit}".`);
    }

    if (!unitNorm) {
      codes.push('EKSIK_BIRIM');
      msgs.push('Birim zorunludur.');
    }

    if (!Number.isFinite(r.qty) || r.qty <= 0) {
      codes.push('GECERSIZ_MIKTAR');
      msgs.push('Miktar sıfırdan büyük geçerli sayı olmalıdır.');
    }

    if (!Number.isFinite(r.unit_price) || r.unit_price < 0) {
      codes.push('GECERSIZ_FIYAT');
      msgs.push('Birim fiyat negatif olamaz.');
    }

    const dedupKey = `${codeNorm}::${r.period_no ?? targetPeriodNo ?? 0}`;
    if (codeNorm && seenKeys.has(dedupKey)) {
      codes.push('MUKERRER_SATIR');
      msgs.push(`Dosya içi mükerrer satır: ${codeNorm}`);
    } else if (codeNorm) {
      seenKeys.add(dedupKey);
    }

    validated.push({
      ...r,
      validation_status: codes.length === 0 ? 'VALID' : 'ERROR',
      error_codes: codes,
      error_message: msgs.join(' '),
    });
  }

  const errorRows = validated.filter((v) => v.validation_status === 'ERROR').length;
  const validRows = validated.length - errorRows;
  const canCommit = blockingErrors.length === 0 && errorRows === 0 && validated.length > 0;

  return {
    ok: canCommit,
    can_commit: canCommit,
    total_rows: validated.length,
    valid_rows: validRows,
    error_rows: errorRows,
    rows: validated,
    blocking_errors: blockingErrors,
  };
}

// ============================================================================
// B) İMALAT GÜNLÜĞÜ ÖZET TUTARLILIĞI & YEŞİL DEFTER OVERRUN_HOLD MOTORU
// ============================================================================
export function computeDailyLogSummary(params: {
  hseIncidentCount: number;
  labor: Array<{ worker_count: number; hours_worked: number }>;
  equipment: Array<{ hours_active: number; fuel_liters: number; equipment_status: string }>;
  materials: Array<{ quantity: number }>;
  workItems: Array<{ green_book_status: WorkItemGreenBookStatus }>;
}) {
  const totalWorkers = params.labor.reduce((s, l) => s + l.worker_count, 0);
  const totalManHours = roundDecimal(
    params.labor.reduce((s, l) => s + l.worker_count * l.hours_worked, 0),
    2
  );
  const activeEquipmentCount = params.equipment.filter((e) => e.equipment_status === 'ACTIVE').length;
  const totalEquipmentHours = roundDecimal(params.equipment.reduce((s, e) => s + e.hours_active, 0), 2);
  const totalFuelLiters = roundDecimal(params.equipment.reduce((s, e) => s + e.fuel_liters, 0), 2);
  const materialDeliveries = params.materials.length;
  const overrunHoldCount = params.workItems.filter((w) => w.green_book_status === 'OVERRUN_HOLD').length;
  const transferredCount = params.workItems.filter(
    (w) => w.green_book_status === 'TRANSFERRED' || w.green_book_status === 'LOCKED'
  ).length;

  return {
    hse_incident_count: params.hseIncidentCount,
    total_workers: totalWorkers,
    total_man_hours: totalManHours,
    active_equipment_count: activeEquipmentCount,
    total_equipment_hours: totalEquipmentHours,
    total_fuel_liters: totalFuelLiters,
    material_deliveries: materialDeliveries,
    overrun_hold_count: overrunHoldCount,
    transferred_count: transferredCount,
  };
}

export function evaluateDailyWorkItemTransfer(params: {
  contractQty: number;
  previousCumulativeQty: number;
  thisItemQty: number;
  hasAtasman: boolean;
  hasRevisionRef: boolean;
  /** Yapılandırılabilir uyarı eşiği yüzdesi (örn. 90 => %90 ve üstünde WARN) */
  warnThresholdPct: number;
}): {
  can_transfer: boolean;
  next_status: WorkItemGreenBookStatus;
  overrun_level: OverrunCheckLevel;
  new_cumulative_qty: number;
  overrun_qty: number;
  reason: string;
} {
  const { contractQty, previousCumulativeQty, thisItemQty, hasAtasman, hasRevisionRef, warnThresholdPct } = params;
  const newCum = roundDecimal(previousCumulativeQty + thisItemQty, 4);
  const overrunQty = contractQty > 0 && newCum > contractQty ? roundDecimal(newCum - contractQty, 4) : 0;

  if (!hasAtasman) {
    return {
      can_transfer: false,
      next_status: 'PENDING',
      overrun_level: overrunQty > 0 ? 'OVERRUN_BLOCK' : 'OK',
      new_cumulative_qty: newCum,
      overrun_qty: overrunQty,
      reason: 'Ataçmansız imalat satırı Yeşil Defter\'e aktarılamaz.',
    };
  }

  if (overrunQty > 0 && !hasRevisionRef) {
    return {
      can_transfer: false,
      next_status: 'OVERRUN_HOLD',
      overrun_level: 'OVERRUN_BLOCK',
      new_cumulative_qty: newCum,
      overrun_qty: overrunQty,
      reason: `Keşif aşımı (+${overrunQty}): zeyil/revizyon bağlanmadan aktarılamaz (OVERRUN_HOLD).`,
    };
  }

  const pct = contractQty > 0 ? (newCum / contractQty) * 100 : 0;
  const level: OverrunCheckLevel = overrunQty > 0 ? 'WARN' : pct >= warnThresholdPct ? 'WARN' : 'OK';

  return {
    can_transfer: true,
    next_status: 'TRANSFERRED',
    overrun_level: level,
    new_cumulative_qty: newCum,
    overrun_qty: overrunQty,
    reason: overrunQty > 0 ? 'Zeyil/revizyon referansıyla onaylı aktarım.' : 'Yeşil Defter aktarımına uygun.',
  };
}

// ============================================================================
// C) İRSALİYE EŞLEŞTİRME (PARAMETRİK TOLERANS — SABİT SİHİRLİ SAYI YOK)
// ============================================================================
export function evaluateWaybillMatch(params: {
  deliveredQty: number;
  usedQty: number;
  /** Yapılandırılabilir tolerans yüzdesi (örn. 2 => ±%2) */
  tolerancePct: number;
}): { match_status: WaybillMatchStatus; diff_qty: number; diff_pct: number } {
  const { deliveredQty, usedQty, tolerancePct } = params;
  const diffQty = roundDecimal(usedQty - deliveredQty, 4);
  const diffPct = deliveredQty > 0 ? roundDecimal((Math.abs(diffQty) / deliveredQty) * 100, 2) : 100;

  if (usedQty > deliveredQty * (1 + tolerancePct / 100)) {
    return { match_status: 'DISPUTED', diff_qty: diffQty, diff_pct: diffPct };
  }
  if (diffPct <= tolerancePct) {
    return { match_status: 'MATCHED', diff_qty: diffQty, diff_pct: diffPct };
  }
  return { match_status: 'PARTIAL', diff_qty: diffQty, diff_pct: diffPct };
}

// ============================================================================
// D) ÇEVRİMDIŞI (OFFLINE) ATAŞMAN KUYRUĞU (IDEMPOTENT client_uuid)
// ============================================================================
export interface OfflineAttachmentItem {
  client_uuid: string;
  work_item_id: string | null;
  atasman_id: string;
  attachment_type: 'PHOTO' | 'TUTANAK' | 'OLCUM_FISI' | 'IRSALIYE' | 'DWG' | 'PDF' | 'XLSX';
  file_name: string;
  sha256_hash: string;
  gps_lat: number | null;
  gps_lng: number | null;
  captured_at: string;
  sync_state: 'QUEUED' | 'SYNCED' | 'FAILED';
  retry_count: number;
  last_error?: string;
}

export class OfflineAttachmentQueue {
  private items = new Map<string, OfflineAttachmentItem>();

  enqueue(item: Omit<OfflineAttachmentItem, 'sync_state' | 'retry_count'>): { added: boolean; item: OfflineAttachmentItem } {
    const existing = this.items.get(item.client_uuid);
    if (existing) {
      return { added: false, item: existing };
    }
    const created: OfflineAttachmentItem = {
      ...item,
      sync_state: 'QUEUED',
      retry_count: 0,
    };
    this.items.set(item.client_uuid, created);
    return { added: true, item: created };
  }

  async flush(
    isOnline: boolean,
    uploader: (item: OfflineAttachmentItem) => Promise<{ ok: boolean; error?: string }>
  ): Promise<{ synced: number; failed: number; pending: number }> {
    if (!isOnline) {
      return { synced: 0, failed: 0, pending: this.getPending().length };
    }
    let synced = 0;
    let failed = 0;
    for (const item of this.items.values()) {
      if (item.sync_state === 'SYNCED') continue;
      const res = await uploader(item);
      if (res.ok) {
        item.sync_state = 'SYNCED';
        item.last_error = undefined;
        synced++;
      } else {
        item.sync_state = 'FAILED';
        item.retry_count++;
        item.last_error = res.error || 'Yükleme hatası';
        failed++;
      }
    }
    return { synced, failed, pending: this.getPending().length };
  }

  getPending(): OfflineAttachmentItem[] {
    return Array.from(this.items.values()).filter((i) => i.sync_state !== 'SYNCED');
  }

  getAll(): OfflineAttachmentItem[] {
    return Array.from(this.items.values());
  }
}
