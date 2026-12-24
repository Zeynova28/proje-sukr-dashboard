import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  buildGreenBookSummary,
  canRoleAccessLedger,
  getClosedGreenBookSnapshot,
  roundByUnit,
  validateNewMovement,
  validatePeriodTransition,
  type GreenBookContractPositionRef,
  type GreenBookMovement,
  type GreenBookPeriod,
} from '../src/lib/greenBookEngine';
import {
  buildGreenBookCsv,
  buildGreenBookPrintHtml,
  buildGreenBookXlsxBuffer,
} from '../src/lib/greenBookExport';

const BASE_PERIOD_1: GreenBookPeriod = {
  id: 'per-1',
  company_id: 'comp-1',
  project_id: 'proj-1',
  contract_id: 'cont-1',
  period_no: 1,
  period_label: 'Dönem 1',
  ledger_direction: 'isveren',
  status: 'onayli',
  hakedis_report_id: null,
};

const BASE_PERIOD_2: GreenBookPeriod = {
  id: 'per-2',
  company_id: 'comp-1',
  project_id: 'proj-1',
  contract_id: 'cont-1',
  period_no: 2,
  period_label: 'Dönem 2',
  ledger_direction: 'isveren',
  status: 'acik',
  hakedis_report_id: null,
};

describe('Adım 10B — Yeşil Defter Kayıt Motoru & Kabul Testleri', () => {
  it('1. Temel kabul örneği: sözleşme 500, önceki 180, bu dönem 75,500 => toplam 255,500, kalan 244,500, %51,1', () => {
    const positions: GreenBookContractPositionRef[] = [
      { id: 'pos-1', poz_code: 'Y.16.050/04', description: 'C30/37 Hazır Beton', unit: 'm³', contract_qty: 500 },
    ];
    const movements: GreenBookMovement[] = [
      {
        id: 'm1', company_id: 'comp-1', project_id: 'proj-1', contract_id: 'cont-1',
        period_id: 'per-1', contract_position_id: 'pos-1', space_id: 'sp-1',
        metraj_row_id: 'mr-1', atasman_id: 'at-1', movement_kind: 'imalat',
        quantity: 180, unit: 'm³', effective_date: '2026-11-15', approved_by: 'pm@raumops.com',
      },
      {
        id: 'm2', company_id: 'comp-1', project_id: 'proj-1', contract_id: 'cont-1',
        period_id: 'per-2', contract_position_id: 'pos-1', space_id: 'sp-1',
        metraj_row_id: 'mr-2', atasman_id: 'at-2', movement_kind: 'imalat',
        quantity: 75.5, unit: 'm³', effective_date: '2026-12-15', approved_by: 'pm@raumops.com',
      },
    ];
    const periodNoById = new Map([['per-1', 1], ['per-2', 2]]);
    const summary = buildGreenBookSummary({ period: BASE_PERIOD_2, positions, movements, periodNoById });
    const row = summary.rows[0];

    assert.equal(row.contract_qty, 500);
    assert.equal(row.prev_qty, 180);
    assert.equal(row.current_qty, 75.5);
    assert.equal(row.cumulative_qty, 255.5);
    assert.equal(row.remaining_qty, 244.5);
    assert.equal(row.completion_pct, 51.1);
    assert.equal(row.warnings.length, 0);
  });

  it('2. Birim bazlı ondalık yuvarlama: m³/m²/kg/ton 3 ondalık, adet/set 0 ondalık', () => {
    assert.equal(roundByUnit(75.5004, 'm³'), 75.5);
    assert.equal(roundByUnit(75.5005, 'm³'), 75.501);
    assert.equal(roundByUnit(12.6, 'adet'), 13);
    assert.equal(roundByUnit(12.4, 'set'), 12);
  });

  it('3. Onaysız metraj ve elle imalat girişi engellenir', () => {
    const existing = new Set<string>();
    const manual = validateNewMovement({
      period: BASE_PERIOD_2,
      movementKind: 'imalat',
      quantity: 10,
      metrajRow: null,
      existingMetrajRowIds: existing,
    });
    assert.equal(manual.ok, false);
    if (!manual.ok) assert.equal(manual.code, 'ELLE_GIRIS_YASAK');

    const unapproved = validateNewMovement({
      period: BASE_PERIOD_2,
      movementKind: 'imalat',
      quantity: 10,
      metrajRow: { id: 'mr-draft', approval_status: 'taslak', is_cancelled: false },
      existingMetrajRowIds: existing,
    });
    assert.equal(unapproved.ok, false);
    if (!unapproved.ok) assert.equal(unapproved.code, 'ONAYSIZ_METRAJ_AKTARILAMAZ');
  });

  it('4. Çift aktarım ve eşzamanlı aktarım engeli: aynı onaylı metraj yalnızca 1 kez aktarılır', () => {
    const existing = new Set<string>();
    const approvedRow = { id: 'mr-concurrent-1', approval_status: 'onaylandi', is_cancelled: false };

    const first = validateNewMovement({
      period: BASE_PERIOD_2,
      movementKind: 'imalat',
      quantity: 25,
      metrajRow: approvedRow,
      existingMetrajRowIds: existing,
    });
    assert.equal(first.ok, true);
    existing.add(approvedRow.id);

    const second = validateNewMovement({
      period: BASE_PERIOD_2,
      movementKind: 'imalat',
      quantity: 25,
      metrajRow: approvedRow,
      existingMetrajRowIds: existing,
    });
    assert.equal(second.ok, false);
    if (!second.ok) assert.equal(second.code, 'CIFT_AKTARIM_ENGELI');
  });

  it('5. Kapalı dönem değişmez; düzeltme açık döneme +/- gerekçeli hareketle yapılır', () => {
    const closedRes = validateNewMovement({
      period: BASE_PERIOD_1, // status = 'onayli'
      movementKind: 'duzeltme',
      quantity: -10,
      existingMetrajRowIds: new Set(),
      reason: 'Ölçü hatası düzeltmesi',
    });
    assert.equal(closedRes.ok, false);
    if (!closedRes.ok) assert.equal(closedRes.code, 'KAPALI_DONEM_DEGISMEZ');

    const noReason = validateNewMovement({
      period: BASE_PERIOD_2,
      movementKind: 'duzeltme',
      quantity: -10,
      existingMetrajRowIds: new Set(),
      reason: 'az',
    });
    assert.equal(noReason.ok, false);
    if (!noReason.ok) assert.equal(noReason.code, 'GEREKCE_ZORUNLU');

    const validCorr = validateNewMovement({
      period: BASE_PERIOD_2,
      movementKind: 'duzeltme',
      quantity: -10.5,
      existingMetrajRowIds: new Set(),
      reason: 'Dönem 1 kolon ölçüsü yeniden hesaplandı',
    });
    assert.equal(validCorr.ok, true);
  });

  it('6. Miktar aşımı uyarısı, ihzarat (gelen/ödenen/işe giren/kalan) ve götürü pursantaj', () => {
    const positions: GreenBookContractPositionRef[] = [
      { id: 'p-over', poz_code: 'P-01', description: 'Demir', unit: 'ton', contract_qty: 100 },
      { id: 'p-goturu', poz_code: 'G-01', description: 'Kaba İşler Götürü', unit: 'adet', contract_qty: 1, is_lump_sum: true },
    ];
    const movements: GreenBookMovement[] = [
      {
        id: 'm1', company_id: 'c1', project_id: 'pr1', contract_id: 'ct1', period_id: 'per-2',
        contract_position_id: 'p-over', space_id: null, metraj_row_id: 'mr1', atasman_id: null,
        movement_kind: 'imalat', quantity: 112.5, unit: 'ton', effective_date: '2026-12-20', approved_by: 'pm',
      },
      {
        id: 'm2', company_id: 'c1', project_id: 'pr1', contract_id: 'ct1', period_id: 'per-2',
        contract_position_id: 'p-over', space_id: null, metraj_row_id: null, atasman_id: null,
        movement_kind: 'ihzarat_gelen', quantity: 50, unit: 'ton', effective_date: '2026-12-20', approved_by: 'pm',
      },
      {
        id: 'm3', company_id: 'c1', project_id: 'pr1', contract_id: 'ct1', period_id: 'per-2',
        contract_position_id: 'p-over', space_id: null, metraj_row_id: null, atasman_id: null,
        movement_kind: 'ihzarat_odenen', quantity: 40, unit: 'ton', effective_date: '2026-12-20', approved_by: 'pm',
      },
      {
        id: 'm4', company_id: 'c1', project_id: 'pr1', contract_id: 'ct1', period_id: 'per-2',
        contract_position_id: 'p-over', space_id: null, metraj_row_id: null, atasman_id: null,
        movement_kind: 'ihzarat_ise_giren', quantity: 30, unit: 'ton', effective_date: '2026-12-20', approved_by: 'pm',
      },
      {
        id: 'm5', company_id: 'c1', project_id: 'pr1', contract_id: 'ct1', period_id: 'per-2',
        contract_position_id: 'p-goturu', space_id: null, metraj_row_id: 'mr5', atasman_id: null,
        movement_kind: 'imalat', quantity: 1, pursantaj_pct: 35.5, unit: 'adet', effective_date: '2026-12-20', approved_by: 'pm',
      },
    ];
    const summary = buildGreenBookSummary({
      period: BASE_PERIOD_2,
      positions,
      movements,
      periodNoById: new Map([['per-2', 2]]),
    });

    assert.equal(summary.totals.overrun_count, 1);
    assert.ok(summary.rows[0].warnings[0].includes('Sözleşme miktarı aşımı'));
    assert.deepEqual(summary.rows[0].ihzarat, { gelen: 50, odenen: 40, ise_giren: 30, kalan: 20 });
    assert.equal(summary.rows[1].completion_pct, 35.5);
  });

  it('7. Yetki, işveren/taşeron ayrımı ve hakediş iptalinde gerekçeli geri dönüş', () => {
    assert.equal(canRoleAccessLedger('taseron', 'isveren'), false);
    assert.equal(canRoleAccessLedger('taseron', 'taseron'), true);
    assert.equal(canRoleAccessLedger('hakedis_sorumlusu', 'isveren'), true);

    const unauthReopen = validatePeriodTransition({
      currentStatus: 'hakediste',
      targetStatus: 'onayli',
      role: 'saha_muhendisi',
      reason: 'Hakediş iptal edildi',
    });
    assert.equal(unauthReopen.ok, false);

    const authReopen = validatePeriodTransition({
      currentStatus: 'hakediste',
      targetStatus: 'onayli',
      role: 'proje_muduru',
      reason: 'Hakediş #2 hatalı fiyat nedeniyle iptal edildi',
    });
    assert.equal(authReopen.ok, true);

    const lockedReopen = validatePeriodTransition({
      currentStatus: 'kilitli',
      targetStatus: 'onayli',
      role: 'sistem_yoneticisi',
      reason: 'Deneme',
    });
    assert.equal(lockedReopen.ok, false);
  });

  it('8. Adım 11 tek veri arayüzü: açık dönem reddedilir, kapalı dönem iki hakedişe bağlanamaz', () => {
    const positions: GreenBookContractPositionRef[] = [
      { id: 'pos-1', poz_code: 'P-1', description: 'Beton', unit: 'm³', contract_qty: 500 },
    ];
    const openSnap = getClosedGreenBookSnapshot({
      period: BASE_PERIOD_2,
      positions,
      movements: [],
      periodNoById: new Map([['per-2', 2]]),
    });
    assert.equal(openSnap.ok, false);

    const boundPeriod: GreenBookPeriod = { ...BASE_PERIOD_1, status: 'hakediste', hakedis_report_id: 'hak-1' };
    const dupBind = getClosedGreenBookSnapshot({
      period: boundPeriod,
      positions,
      movements: [],
      periodNoById: new Map([['per-1', 1]]),
      requestingHakedisId: 'hak-2',
    });
    assert.equal(dupBind.ok, false);
    if (!dupBind.ok) assert.equal(dupBind.code, 'DONEM_BASKA_HAKEDISE_BAGLI');

    const okSnap = getClosedGreenBookSnapshot({
      period: BASE_PERIOD_1,
      positions,
      movements: [],
      periodNoById: new Map([['per-1', 1]]),
      requestingHakedisId: 'hak-1',
    });
    assert.equal(okSnap.ok, true);
  });

  it('9. Performans testi: 5.000 hareket satırı icmali < 1 sn', () => {
    const positions: GreenBookContractPositionRef[] = Array.from({ length: 200 }, (_, i) => ({
      id: `pos-${i}`,
      poz_code: `POZ-${String(i + 1).padStart(3, '0')}`,
      description: `İmalat Pozu ${i + 1}`,
      unit: 'm²',
      contract_qty: 10000,
    }));
    const movements: GreenBookMovement[] = Array.from({ length: 5000 }, (_, i) => ({
      id: `mov-${i}`,
      company_id: 'comp-1',
      project_id: 'proj-1',
      contract_id: 'cont-1',
      period_id: i % 2 === 0 ? 'per-1' : 'per-2',
      contract_position_id: `pos-${i % 200}`,
      space_id: `sp-${i % 50}`,
      metraj_row_id: `mr-${i}`,
      atasman_id: null,
      movement_kind: 'imalat',
      quantity: 12.345,
      unit: 'm²',
      effective_date: '2026-12-20',
      approved_by: 'pm@raumops.com',
    }));
    const periodNoById = new Map([['per-1', 1], ['per-2', 2]]);
    const t0 = performance.now();
    const res = buildGreenBookSummary({ period: BASE_PERIOD_2, positions, movements, periodNoById });
    const elapsedMs = performance.now() - t0;

    assert.equal(res.totals.total_movements, 5000);
    assert.equal(res.rows.length, 200);
    assert.ok(elapsedMs < 1000, `5.000 satır icmal süresi 1 sn üstünde: ${elapsedMs.toFixed(1)} ms`);
  });

  it('10. Adım 10D Çıktı Birebir Uyumu: Excel (.xlsx), CSV ve PDF çıktıları ekran icmaliyle aynıdır', () => {
    const positions: GreenBookContractPositionRef[] = [
      { id: 'pos-1', poz_code: 'Y.16.050/04', description: 'C30/37 Hazır Beton', unit: 'm³', contract_qty: 500 },
    ];
    const movements: GreenBookMovement[] = [
      {
        id: 'm1', company_id: 'comp-1', project_id: 'proj-1', contract_id: 'cont-1',
        period_id: 'per-1', contract_position_id: 'pos-1', space_id: 'sp-1', space_name: 'M-01 — Salon',
        metraj_row_id: 'mr-1', atasman_id: 'at-1', movement_kind: 'imalat',
        quantity: 180, unit: 'm³', effective_date: '2026-11-15', approved_by: 'pm@raumops.com',
      },
      {
        id: 'm2', company_id: 'comp-1', project_id: 'proj-1', contract_id: 'cont-1',
        period_id: 'per-2', contract_position_id: 'pos-1', space_id: 'sp-1', space_name: 'M-01 — Salon',
        metraj_row_id: 'mr-2', atasman_id: 'at-2', movement_kind: 'imalat',
        quantity: 75.5, unit: 'm³', effective_date: '2026-12-15', approved_by: 'pm@raumops.com',
      },
    ];
    const summary = buildGreenBookSummary({
      period: BASE_PERIOD_2,
      positions,
      movements,
      periodNoById: new Map([['per-1', 1], ['per-2', 2]]),
    });
    const ctx = {
      projectName: 'PRJ-01 — Demo Proje',
      contractNo: 'SZ-2026-01',
      contractName: 'Kaba İşler Sözleşmesi',
      period: BASE_PERIOD_2,
      summary,
    };

    const xlsxBytes = buildGreenBookXlsxBuffer(ctx);
    const wb = XLSX.read(xlsxBytes, { type: 'array' });
    assert.deepEqual(wb.SheetNames, ['Poz Icmali', 'Mahal Icmali', 'Ihzarat']);
    const pozSheet = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets['Poz Icmali']);
    assert.equal(pozSheet[0]['Poz Kodu'], 'Y.16.050/04');
    assert.equal(pozSheet[0]['Sözleşme Miktarı'], 500);
    assert.equal(pozSheet[0]['Önceki Toplam'], 180);
    assert.equal(pozSheet[0]['Bu Dönem'], 75.5);
    assert.equal(pozSheet[0]['Genel Toplam'], 255.5);
    assert.equal(pozSheet[0]['Kalan'], 244.5);
    assert.equal(pozSheet[0]['Gerçekleşme (%)'], 51.1);

    const csv = buildGreenBookCsv(ctx);
    assert.ok(csv.includes('Y.16.050/04'));
    assert.ok(csv.includes('255,500'));
    assert.ok(csv.includes('244,500'));
    assert.ok(csv.includes('51,1'));

    const html = buildGreenBookPrintHtml(ctx);
    assert.ok(html.includes('İŞVEREN YEŞİL DEFTERİ'));
    assert.ok(html.includes('Y.16.050/04'));
    assert.ok(html.includes('255,500'));
    assert.ok(html.includes('%51,1'));
  });
});
