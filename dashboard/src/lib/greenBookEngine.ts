// ============================================================================
// RAUMOPS ERP — ADIM 10B: YEŞİL DEFTER KAYIT MOTORU
// Kaynak yalnızca onaylı metraj; elle imalat girişi yok.
// İcmal hareketlerden hesaplanır; kapalı dönem değişmez; düzeltme açık döneme
// +/- hareketle yapılır. Adım 11 (Hakediş) için kapalı dönem tek veri arayüzü.
// ============================================================================

import type { UnifiedRole } from './rbac';

export type GreenBookPeriodStatus =
  | 'acik'
  | 'kontrolde'
  | 'onayli'
  | 'hakediste'
  | 'kilitli';

export type LedgerDirection = 'isveren' | 'taseron';

export type GreenBookMovementKind =
  | 'imalat'
  | 'ihzarat_gelen'
  | 'ihzarat_odenen'
  | 'ihzarat_ise_giren'
  | 'duzeltme';

export interface GreenBookPeriod {
  id: string;
  company_id: string;
  project_id: string;
  contract_id: string;
  period_no: number;
  period_label: string;
  ledger_direction: LedgerDirection;
  status: GreenBookPeriodStatus;
  hakedis_report_id: string | null;
  reopen_reason?: string;
}

export interface GreenBookContractPositionRef {
  id: string;
  poz_code: string;
  description: string;
  unit: string;
  contract_qty: number;
  work_group?: string;
  is_lump_sum?: boolean;
}

export interface GreenBookMovement {
  id: string;
  company_id: string;
  project_id: string;
  contract_id: string;
  period_id: string;
  period_no?: number;
  contract_position_id: string;
  space_id: string | null;
  space_name?: string;
  metraj_row_id: string | null;
  atasman_id: string | null;
  movement_kind: GreenBookMovementKind;
  quantity: number;
  pursantaj_pct?: number | null;
  unit: string;
  effective_date: string;
  approved_by: string;
  reason?: string;
  is_reversed?: boolean;
}

export interface GreenBookIhzaratRow {
  contract_position_id: string;
  poz_code: string;
  description: string;
  unit: string;
  gelen: number;
  odenen: number;
  ise_giren: number;
  kalan: number;
  odenebilir_kalan: number;
  warnings: string[];
}

export interface GreenBookSummaryRow {
  contract_position_id: string;
  poz_code: string;
  description: string;
  work_group: string;
  unit: string;
  decimals: number;
  contract_qty: number;
  prev_qty: number;
  current_qty: number;
  cumulative_qty: number;
  remaining_qty: number;
  completion_pct: number;
  pursantaj_prev_pct: number;
  pursantaj_current_pct: number;
  pursantaj_cumulative_pct: number;
  ihzarat: {
    gelen: number;
    odenen: number;
    ise_giren: number;
    kalan: number;
  };
  source_movement_count: number;
  warnings: string[];
}

export interface GreenBookSpaceSummaryRow {
  space_id: string;
  space_name: string;
  contract_position_id: string;
  poz_code: string;
  unit: string;
  prev_qty: number;
  current_qty: number;
  cumulative_qty: number;
  movement_count: number;
}

export interface GreenBookSummaryResult {
  period_id: string;
  period_no: number;
  ledger_direction: LedgerDirection;
  rows: GreenBookSummaryRow[];
  space_rows: GreenBookSpaceSummaryRow[];
  ihzarat_rows: GreenBookIhzaratRow[];
  totals: {
    position_count: number;
    overrun_count: number;
    total_movements: number;
  };
}

export interface ClosedGreenBookHakedisSnapshot {
  period_id: string;
  contract_id: string;
  period_no: number;
  ledger_direction: LedgerDirection;
  status: GreenBookPeriodStatus;
  rows: Array<{
    contract_position_id: string;
    poz_code: string;
    description: string;
    unit: string;
    contract_qty: number;
    prev_qty: number;
    current_qty: number;
    cumulative_qty: number;
    remaining_qty: number;
    completion_pct: number;
    pursantaj_cumulative_pct: number;
    ihzarat: {
      gelen: number;
      odenen: number;
      ise_giren: number;
      kalan: number;
    };
  }>;
}

// ============================================================================
// 1. BİRİM BAZLI ONDALIK YUVARLAMA (DETERMİNİSTİK ROUND_HALF_UP)
// ============================================================================
const ZERO_DECIMAL_UNITS = new Set([
  'adet',
  'ad',
  'ad.',
  'set',
  'takım',
  'takim',
  'paket',
  'pk',
  'kutu',
  'ekip',
]);

export function getUnitDecimals(unit: string): number {
  const norm = (unit || '').trim().toLowerCase();
  if (ZERO_DECIMAL_UNITS.has(norm)) return 0;
  return 3;
}

/**
 * Deterministic decimal rounding (ROUND_HALF_UP) avoiding IEEE-754 half drift.
 */
export function roundDecimal(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  const sign = value < 0 ? -1 : 1;
  const scaled = Math.abs(value) * factor;
  const rounded = Math.floor(scaled + 0.5 + 1e-11) / factor;
  const result = sign * rounded;
  return Object.is(result, -0) ? 0 : result;
}

export function roundByUnit(value: number, unit: string): number {
  return roundDecimal(value, getUnitDecimals(unit));
}

// ============================================================================
// 2. DÖNEM DURUM GEÇİŞLERİ VE YETKİ KONTROLÜ
// ============================================================================
export function isPeriodClosed(status: GreenBookPeriodStatus): boolean {
  return status === 'onayli' || status === 'hakediste' || status === 'kilitli';
}

const REOPEN_ROLES = new Set<UnifiedRole>([
  'sistem_yoneticisi',
  'patron',
  'proje_muduru',
]);

const APPROVE_ROLES = new Set<UnifiedRole>([
  'sistem_yoneticisi',
  'patron',
  'proje_muduru',
]);

export function validatePeriodTransition(params: {
  currentStatus: GreenBookPeriodStatus;
  targetStatus: GreenBookPeriodStatus;
  role: UnifiedRole;
  reason?: string;
}): { ok: true } | { ok: false; error: string } {
  const { currentStatus, targetStatus, role, reason } = params;
  if (currentStatus === targetStatus) {
    return { ok: false, error: 'Dönem zaten bu durumda.' };
  }

  if (currentStatus === 'kilitli') {
    return {
      ok: false,
      error: 'Kilitli dönem değiştirilemez; düzeltme yeni açık döneme +/- hareketle yapılır.',
    };
  }

  const allowed: Record<GreenBookPeriodStatus, GreenBookPeriodStatus[]> = {
    acik: ['kontrolde'],
    kontrolde: ['acik', 'onayli'],
    onayli: ['hakediste'],
    hakediste: ['kilitli', 'onayli'],
    kilitli: [],
  };

  if (!allowed[currentStatus].includes(targetStatus)) {
    return {
      ok: false,
      error: `Geçersiz durum geçişi: ${currentStatus} → ${targetStatus}.`,
    };
  }

  if (targetStatus === 'onayli' && currentStatus === 'kontrolde' && !APPROVE_ROLES.has(role)) {
    return {
      ok: false,
      error: 'Yeşil defter dönemini onaylama yetkiniz yok.',
    };
  }

  if (currentStatus === 'kontrolde' && targetStatus === 'acik') {
    if (!reason || reason.trim().length < 5) {
      return { ok: false, error: 'İade işlemi için en az 5 karakter gerekçe zorunludur.' };
    }
  }

  if (currentStatus === 'hakediste' && targetStatus === 'onayli') {
    if (!REOPEN_ROLES.has(role)) {
      return {
        ok: false,
        error: 'Hakediş iptalinde dönemi geri açma yetkiniz yok (Proje Müdürü/Patron/Sistem Yöneticisi).',
      };
    }
    if (!reason || reason.trim().length < 5) {
      return {
        ok: false,
        error: 'Hakediş iptalinde geri dönüş için en az 5 karakter gerekçe zorunludur.',
      };
    }
  }

  return { ok: true };
}

export function canRoleAccessLedger(
  role: UnifiedRole,
  ledgerDirection: LedgerDirection
): boolean {
  if (role === 'taseron' && ledgerDirection === 'isveren') {
    return false;
  }
  return true;
}

// ============================================================================
// 3. HAREKET DOĞRULAMA (ONAYSIZ METRAJ, ÇİFT AKTARIM, KAPALI DÖNEM)
// ============================================================================
export function validateNewMovement(params: {
  period: GreenBookPeriod;
  movementKind: GreenBookMovementKind;
  quantity: number;
  metrajRow?: {
    id: string;
    approval_status: string;
    is_cancelled: boolean;
  } | null;
  existingMetrajRowIds: Set<string>;
  reason?: string;
}): { ok: true } | { ok: false; error: string; code: string } {
  const { period, movementKind, quantity, metrajRow, existingMetrajRowIds, reason } = params;

  if (isPeriodClosed(period.status)) {
    return {
      ok: false,
      code: 'KAPALI_DONEM_DEGISMEZ',
      error: `Kapalı döneme (${period.status}) hareket eklenemez. Düzeltme için açık döneme +/- hareket girin.`,
    };
  }

  if (!Number.isFinite(quantity) || quantity === 0) {
    return {
      ok: false,
      code: 'GECERSIZ_MIKTAR',
      error: 'Hareket miktarı sıfırdan farklı geçerli bir sayı olmalıdır.',
    };
  }

  if (movementKind === 'imalat') {
    if (!metrajRow) {
      return {
        ok: false,
        code: 'ELLE_GIRIS_YASAK',
        error: 'İmalat satırı elle girilemez; yalnızca onaylı metraj satırından aktarılabilir.',
      };
    }
    if (metrajRow.is_cancelled || metrajRow.approval_status !== 'onaylandi') {
      return {
        ok: false,
        code: 'ONAYSIZ_METRAJ_AKTARILAMAZ',
        error: `Onaysız veya iptal edilmiş metraj aktarılamaz (durum: ${metrajRow.approval_status}).`,
      };
    }
    if (existingMetrajRowIds.has(metrajRow.id)) {
      return {
        ok: false,
        code: 'CIFT_AKTARIM_ENGELI',
        error: 'Bu onaylı metraj satırı daha önce yeşil deftere aktarılmış.',
      };
    }
  }

  if (movementKind === 'duzeltme') {
    if (!reason || reason.trim().length < 5) {
      return {
        ok: false,
        code: 'GEREKCE_ZORUNLU',
        error: 'Düzeltme (+/-) hareketi için en az 5 karakter gerekçe zorunludur.',
      };
    }
  }

  return { ok: true };
}

// ============================================================================
// 4. HAREKETLERDEN İCMAL, MAHAL VE İHZARAT HESAPLAMA (5.000+ SATIRDA O(N))
// ============================================================================
const SCALE = 10000; // NUMERIC(18,4) integer micro-unit arithmetic

function toMicro(v: number): number {
  return Math.round((Number.isFinite(v) ? v : 0) * SCALE);
}

function fromMicro(m: number): number {
  return m / SCALE;
}

export function buildGreenBookSummary(params: {
  period: GreenBookPeriod;
  positions: GreenBookContractPositionRef[];
  movements: GreenBookMovement[];
  periodNoById: Map<string, number>;
}): GreenBookSummaryResult {
  const { period, positions, movements, periodNoById } = params;

  interface PosAcc {
    prevMicro: number;
    currMicro: number;
    pursPrevMicro: number;
    pursCurrMicro: number;
    ihzGelenMicro: number;
    ihzOdenenMicro: number;
    ihzIseGirenMicro: number;
    count: number;
  }

  const posMap = new Map<string, PosAcc>();
  for (const p of positions) {
    posMap.set(p.id, {
      prevMicro: 0,
      currMicro: 0,
      pursPrevMicro: 0,
      pursCurrMicro: 0,
      ihzGelenMicro: 0,
      ihzOdenenMicro: 0,
      ihzIseGirenMicro: 0,
      count: 0,
    });
  }

  interface SpaceAcc {
    space_id: string;
    space_name: string;
    contract_position_id: string;
    poz_code: string;
    unit: string;
    prevMicro: number;
    currMicro: number;
    count: number;
  }
  const spaceMap = new Map<string, SpaceAcc>();
  const posMetaById = new Map<string, GreenBookContractPositionRef>();
  for (const p of positions) posMetaById.set(p.id, p);

  let totalMovements = 0;

  for (let i = 0; i < movements.length; i++) {
    const m = movements[i];
    if (m.is_reversed) continue;

    const movPeriodNo = m.period_no ?? periodNoById.get(m.period_id);
    if (movPeriodNo === undefined || movPeriodNo > period.period_no) continue;

    let acc = posMap.get(m.contract_position_id);
    if (!acc) {
      acc = {
        prevMicro: 0,
        currMicro: 0,
        pursPrevMicro: 0,
        pursCurrMicro: 0,
        ihzGelenMicro: 0,
        ihzOdenenMicro: 0,
        ihzIseGirenMicro: 0,
        count: 0,
      };
      posMap.set(m.contract_position_id, acc);
    }

    const qMicro = toMicro(m.quantity);
    const pursMicro = m.pursantaj_pct != null ? toMicro(m.pursantaj_pct) : 0;
    const isCurrent = movPeriodNo === period.period_no;
    totalMovements++;

    if (m.movement_kind === 'imalat' || m.movement_kind === 'duzeltme') {
      if (isCurrent) {
        acc.currMicro += qMicro;
        acc.pursCurrMicro += pursMicro;
      } else {
        acc.prevMicro += qMicro;
        acc.pursPrevMicro += pursMicro;
      }
      acc.count++;

      if (m.space_id) {
        const sKey = `${m.space_id}::${m.contract_position_id}`;
        let sAcc = spaceMap.get(sKey);
        if (!sAcc) {
          const meta = posMetaById.get(m.contract_position_id);
          sAcc = {
            space_id: m.space_id,
            space_name: m.space_name || m.space_id,
            contract_position_id: m.contract_position_id,
            poz_code: meta?.poz_code || '',
            unit: meta?.unit || m.unit,
            prevMicro: 0,
            currMicro: 0,
            count: 0,
          };
          spaceMap.set(sKey, sAcc);
        }
        if (isCurrent) sAcc.currMicro += qMicro;
        else sAcc.prevMicro += qMicro;
        sAcc.count++;
      }
    } else if (m.movement_kind === 'ihzarat_gelen') {
      acc.ihzGelenMicro += qMicro;
    } else if (m.movement_kind === 'ihzarat_odenen') {
      acc.ihzOdenenMicro += qMicro;
    } else if (m.movement_kind === 'ihzarat_ise_giren') {
      acc.ihzIseGirenMicro += qMicro;
    }
  }

  const rows: GreenBookSummaryRow[] = [];
  const ihzarat_rows: GreenBookIhzaratRow[] = [];
  let overrunCount = 0;

  for (const p of positions) {
    const acc = posMap.get(p.id)!;
    const decimals = getUnitDecimals(p.unit);
    const contractQty = roundDecimal(p.contract_qty, decimals);
    const prevQty = roundDecimal(fromMicro(acc.prevMicro), decimals);
    const currentQty = roundDecimal(fromMicro(acc.currMicro), decimals);
    const cumulativeQty = roundDecimal(fromMicro(acc.prevMicro + acc.currMicro), decimals);
    const remainingQty = roundDecimal(contractQty - cumulativeQty, decimals);

    const pursPrev = roundDecimal(fromMicro(acc.pursPrevMicro), 2);
    const pursCurr = roundDecimal(fromMicro(acc.pursCurrMicro), 2);
    const pursCum = roundDecimal(fromMicro(acc.pursPrevMicro + acc.pursCurrMicro), 2);

    const completionPct = p.is_lump_sum
      ? pursCum
      : contractQty > 0
        ? roundDecimal((cumulativeQty / contractQty) * 100, 1)
        : 0;

    const gelen = roundDecimal(fromMicro(acc.ihzGelenMicro), decimals);
    const odenen = roundDecimal(fromMicro(acc.ihzOdenenMicro), decimals);
    const iseGiren = roundDecimal(fromMicro(acc.ihzIseGirenMicro), decimals);
    const ihzKalan = roundDecimal(gelen - iseGiren, decimals);
    const odenebilirKalan = roundDecimal(gelen - odenen, decimals);

    const warnings: string[] = [];
    if (p.is_lump_sum && pursCum > 100) {
      warnings.push(`Pursantaj aşımı: %${pursCum}`);
      overrunCount++;
    } else if (!p.is_lump_sum && contractQty > 0 && cumulativeQty > contractQty) {
      warnings.push(`Sözleşme miktarı aşımı (+${roundDecimal(cumulativeQty - contractQty, decimals)} ${p.unit})`);
      overrunCount++;
    }
    if (currentQty < 0) {
      warnings.push('Bu dönem negatif düzeltme içeriyor');
    }

    rows.push({
      contract_position_id: p.id,
      poz_code: p.poz_code,
      description: p.description,
      work_group: p.work_group || 'Genel',
      unit: p.unit,
      decimals,
      contract_qty: contractQty,
      prev_qty: prevQty,
      current_qty: currentQty,
      cumulative_qty: cumulativeQty,
      remaining_qty: remainingQty,
      completion_pct: completionPct,
      pursantaj_prev_pct: pursPrev,
      pursantaj_current_pct: pursCurr,
      pursantaj_cumulative_pct: pursCum,
      ihzarat: { gelen, odenen, ise_giren: iseGiren, kalan: ihzKalan },
      source_movement_count: acc.count,
      warnings,
    });

    if (gelen !== 0 || odenen !== 0 || iseGiren !== 0) {
      const ihzWarnings: string[] = [];
      if (iseGiren > gelen) ihzWarnings.push('İşe giren ihzarat, gelen miktardan fazla');
      if (odenen > gelen) ihzWarnings.push('Ödenen ihzarat, gelen miktardan fazla');
      ihzarat_rows.push({
        contract_position_id: p.id,
        poz_code: p.poz_code,
        description: p.description,
        unit: p.unit,
        gelen,
        odenen,
        ise_giren: iseGiren,
        kalan: ihzKalan,
        odenebilir_kalan: odenebilirKalan,
        warnings: ihzWarnings,
      });
    }
  }

  const space_rows: GreenBookSpaceSummaryRow[] = Array.from(spaceMap.values()).map((s) => {
    const dec = getUnitDecimals(s.unit);
    return {
      space_id: s.space_id,
      space_name: s.space_name,
      contract_position_id: s.contract_position_id,
      poz_code: s.poz_code,
      unit: s.unit,
      prev_qty: roundDecimal(fromMicro(s.prevMicro), dec),
      current_qty: roundDecimal(fromMicro(s.currMicro), dec),
      cumulative_qty: roundDecimal(fromMicro(s.prevMicro + s.currMicro), dec),
      movement_count: s.count,
    };
  });

  return {
    period_id: period.id,
    period_no: period.period_no,
    ledger_direction: period.ledger_direction,
    rows,
    space_rows,
    ihzarat_rows,
    totals: {
      position_count: rows.length,
      overrun_count: overrunCount,
      total_movements: totalMovements,
    },
  };
}

// ============================================================================
// 5. ADIM 11 (HAKEDİŞ) TEK VERİ ARAYÜZÜ — YALNIZCA KAPALI DÖNEMDEN
// ============================================================================
export function getClosedGreenBookSnapshot(params: {
  period: GreenBookPeriod;
  positions: GreenBookContractPositionRef[];
  movements: GreenBookMovement[];
  periodNoById: Map<string, number>;
  requestingHakedisId?: string | null;
}): { ok: true; snapshot: ClosedGreenBookHakedisSnapshot } | { ok: false; error: string; code: string } {
  const { period, positions, movements, periodNoById, requestingHakedisId } = params;

  if (!isPeriodClosed(period.status)) {
    return {
      ok: false,
      code: 'DONEM_ACIK',
      error: `Hakediş yalnızca onaylı/kilitli dönemden veri alabilir (mevcut durum: ${period.status}).`,
    };
  }

  if (
    period.hakedis_report_id &&
    requestingHakedisId &&
    period.hakedis_report_id !== requestingHakedisId
  ) {
    return {
      ok: false,
      code: 'DONEM_BASKA_HAKEDISE_BAGLI',
      error: 'Aynı yeşil defter dönemi iki farklı hakedişe bağlanamaz.',
    };
  }

  const summary = buildGreenBookSummary({ period, positions, movements, periodNoById });
  return {
    ok: true,
    snapshot: {
      period_id: period.id,
      contract_id: period.contract_id,
      period_no: period.period_no,
      ledger_direction: period.ledger_direction,
      status: period.status,
      rows: summary.rows.map((r) => ({
        contract_position_id: r.contract_position_id,
        poz_code: r.poz_code,
        description: r.description,
        unit: r.unit,
        contract_qty: r.contract_qty,
        prev_qty: r.prev_qty,
        current_qty: r.current_qty,
        cumulative_qty: r.cumulative_qty,
        remaining_qty: r.remaining_qty,
        completion_pct: r.completion_pct,
        pursantaj_cumulative_pct: r.pursantaj_cumulative_pct,
        ihzarat: r.ihzarat,
      })),
    },
  };
}
