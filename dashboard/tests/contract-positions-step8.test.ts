import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeContractPositionTotals,
  computePositionLedger,
  computeSubcontractorMargin,
  evaluatePositionOverrun,
  evaluateSubcontractorVsEmployerQty,
  evaluateWorkChangeLimits,
  parseContractPositionsClipboard,
  redactEmployerPricesForRole,
  snapshotFromLibraryPosition,
  transitionNewUnitPrice,
  validateDiscoveryBeforeApproval,
  type ContractPositionRow,
} from '../src/lib/contractPositionsEngine';

describe('Adım 8 — Keşif Cetveli, 4735/YİGŞ Sınırları, Taşeron Kârlılığı & 5.000 Satır Hız Testi', () => {
  it('Kütüphaneden kopyalanan poz snapshot saklar; fiyat farkında gerekçe zorunludur', () => {
    const lib = { id: 'L1', poz_no: '15.150.1005', name: 'C30 Beton', unit: 'm³', unit_price: 2800, source_period: '2026-Yıllık' };
    const noReason = snapshotFromLibraryPosition(lib, 'c1', 100, 3000, '');
    assert.equal(noReason.ok, false);

    const ok = snapshotFromLibraryPosition(lib, 'c1', 100, 3000, 'Kış betonu + pompa farkı');
    assert.equal(ok.ok, true);
    if (!ok.ok) return;
    // Kütüphane fiyatı sonradan değişse bile sözleşme snapshot'ı değişmez
    lib.unit_price = 9999;
    assert.equal(ok.row.library_unit_price, 2800);
    assert.equal(ok.row.unit_price, 3000);
    assert.equal(computePositionLedger(ok.row).libraryDiff, 200);
  });

  it('Keşif toplamı sözleşme bedeliyle (±0,01 TL) ve götürüde pursantaj %100 ile tutmuyorsa onay engellenir', () => {
    const mismatch = validateDiscoveryBeforeApproval({
      contractType: 'birim_fiyat',
      contractAmount: 100000,
      rows: [{ id: '1', contract_id: 'c1', poz_no: 'P1', name: 'Beton', unit: 'm³', position_origin: 'sozlesme', contract_qty: 10, unit_price: 9000 }],
    });
    assert.equal(mismatch.ok, false);

    const badPursantaj = validateDiscoveryBeforeApproval({
      contractType: 'goturu_bedel',
      contractAmount: 100000,
      rows: [
        { id: '1', contract_id: 'c1', poz_no: 'P1', name: 'Kaba', unit: 'götürü', position_origin: 'sozlesme', contract_qty: 1, unit_price: 60000, pursantaj_rate: 60 },
        { id: '2', contract_id: 'c1', poz_no: 'P2', name: 'İnce', unit: 'götürü', position_origin: 'sozlesme', contract_qty: 1, unit_price: 40000, pursantaj_rate: 35 },
      ],
    });
    assert.equal(badPursantaj.ok, false);

    const valid = validateDiscoveryBeforeApproval({
      contractType: 'goturu_bedel',
      contractAmount: 100000,
      rows: [
        { id: '1', contract_id: 'c1', poz_no: 'P1', name: 'Kaba', unit: 'götürü', position_origin: 'sozlesme', contract_qty: 1, unit_price: 60000, pursantaj_rate: 60 },
        { id: '2', contract_id: 'c1', poz_no: 'P2', name: 'İnce', unit: 'götürü', position_origin: 'sozlesme', contract_qty: 1, unit_price: 40000, pursantaj_rate: 40 },
      ],
    });
    assert.equal(valid.ok, true);
  });

  it('4735 md.24 / YİGŞ md.21 tip bazlı sınırlar (Götürü %10, Birim %20/%40, Karma, Ek Teminat, %80 Eksiliş) doğru çalışır', () => {
    // Kamu götürü %10 aşımı engelli
    const goturuBlock = evaluateWorkChangeLimits({ sector: 'kamu', contractType: 'goturu_bedel', initialTotal: 1000000, currentTotal: 1120000 });
    assert.equal(goturuBlock.blocked, true);

    // Kamu birim fiyat %17 -> %80 yaklaşma uyarısı (17 >= 16) + ek kesin teminat (%6 = 10.200 TL)
    const birimWarn = evaluateWorkChangeLimits({ sector: 'kamu', contractType: 'birim_fiyat', initialTotal: 1000000, currentTotal: 1170000 });
    assert.equal(birimWarn.blocked, false);
    assert.equal(birimWarn.approachingLimit, true);
    assert.equal(birimWarn.additionalPerformanceBond, 10200);

    // Kamu birim fiyat %35 -> yetkili karar yoksa engelli, varsa izinli
    const birimNoAuth = evaluateWorkChangeLimits({ sector: 'kamu', contractType: 'birim_fiyat', initialTotal: 1000000, currentTotal: 1350000, hasAuthorizedDecision: false });
    assert.equal(birimNoAuth.blocked, true);
    const birimAuth = evaluateWorkChangeLimits({ sector: 'kamu', contractType: 'birim_fiyat', initialTotal: 1000000, currentTotal: 1350000, hasAuthorizedDecision: true });
    assert.equal(birimAuth.blocked, false);

    // Karma: götürü kısım %12 -> engelli
    const karmaBlock = evaluateWorkChangeLimits({
      sector: 'kamu',
      contractType: 'karma',
      initialTotal: 1000000,
      currentTotal: 1060000,
      goturuInitialTotal: 500000,
      goturuCurrentTotal: 560000,
      birimInitialTotal: 500000,
      birimCurrentTotal: 500000,
    });
    assert.equal(karmaBlock.blocked, true);

    // %80 altı iş eksilişi: 1.000.000 -> 700.000 (%80 eşik 800.000, fark 100.000, %5 tazminat = 5.000 TL)
    const dec = evaluateWorkChangeLimits({ sector: 'kamu', contractType: 'birim_fiyat', initialTotal: 1000000, currentTotal: 700000 });
    assert.equal(dec.below80DecreaseRule, true);
    assert.equal(dec.decreaseCompensationEstimate, 5000);
  });

  it('Taşeron birim fiyat kârlılığı hesaplanır ve taşeron rolünden işveren fiyatı tamamen gizlenir', () => {
    const margin = computeSubcontractorMargin({ employerUnitPrice: 3000, subcontractorUnitPrice: 2400, qty: 100 });
    assert.equal(margin.unitMarginTl, 600);
    assert.equal(margin.unitMarginPct, 20);
    assert.equal(margin.totalMarginTl, 60000);

    const rows = [{ id: '1', poz_no: 'P1', employer_unit_price: 3000, unit_margin_tl: 600, unit_margin_pct: 20 }];
    const forSub = redactEmployerPricesForRole('taseron', rows);
    assert.equal(forSub[0].employer_unit_price, undefined);
    assert.equal(forSub[0].unit_margin_tl, undefined);
    const forPm = redactEmployerPricesForRole('proje_muduru', rows);
    assert.equal(forPm[0].employer_unit_price, 3000);
  });

  it('Kabul #8, #12, Yeni Birim Fiyat onayı ve Excel TSV mükerrer kontrolü çalışır', () => {
    assert.equal(evaluatePositionOverrun({ contractQty: 100, cumulativeQty: 115, overrunLimitPct: 0 }).canLock, false);
    assert.equal(
      evaluateSubcontractorVsEmployerQty({
        employerPozNo: '15.150.1005',
        employerContractQty: 1000,
        linkedSubPositions: [{ contract_no: 'T1', contract_qty: 1050, cumulative_qty: 1020 }],
      }).exceedsByProgress,
      true
    );
    assert.equal(
      transitionNewUnitPrice({
        currentStatus: 'teknik_kontrol',
        toStatus: 'onaylandi',
        createdBy: 'u1',
        actorId: 'u2',
        actorRole: 'patron',
        approvedPrice: 450,
      }).ok,
      true
    );
    const parsed = parseContractPositionsClipboard('15.150.1005\tC30\tm3\t100\t2800\n15.150.1005\tDup\tm3\t10\t2800');
    assert.equal(parsed.rows.length, 1);
    assert.deepEqual(parsed.duplicates, ['15.150.1005']);
  });

  it('5.000 sözleşme pozu satırında toplam, filtre, arama ve sınır hesabı < 100 ms sürer', () => {
    const bigRows: ContractPositionRow[] = Array.from({ length: 5000 }, (_, i) => ({
      id: `cp-${i}`,
      contract_id: 'c-big',
      work_group: i % 2 === 0 ? 'Kaba İnşaat' : 'İnce İşler',
      poz_no: `15.${String(100 + (i % 900))}.${String(1000 + i)}`,
      name: `TEST İmalat Kalemi #${i} C30 Beton`,
      unit: 'm³',
      position_origin: i % 10 === 0 ? 'ilave_is' : 'sozlesme',
      contract_qty: 10 + (i % 50),
      unit_price: 500 + (i % 1000),
    }));

    const t0 = performance.now();
    const summary = computeContractPositionTotals(bigRows, 20);
    const filtered = bigRows.filter((r) => r.work_group === 'Kaba İnşaat' && r.name.includes('C30'));
    const lim = evaluateWorkChangeLimits({
      sector: 'kamu',
      contractType: 'birim_fiyat',
      initialTotal: summary.originalTotal,
      currentTotal: summary.grandTotal,
    });
    const elapsedMs = performance.now() - t0;

    assert.equal(filtered.length, 2500);
    assert.ok(summary.grandTotal > 0);
    assert.ok(lim.appliedRuleLabel.length > 0);
    assert.ok(elapsedMs < 100, `5.000 satır hesabı çok yavaş: ${elapsedMs.toFixed(2)} ms`);
  });
});
