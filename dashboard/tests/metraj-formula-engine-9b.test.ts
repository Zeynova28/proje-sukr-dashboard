import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIhzaratOffsetSuggestion,
  DEFAULT_DISCIPLINE_TEMPLATES,
  detectLinkCycle,
  evaluateMetrajSheet,
  evaluateSafeFormula,
  propagateBridgedMetraj,
  resolveUnitWeightParam,
  type MetrajSheetRow,
} from '../src/lib/metrajFormulaEngine';

describe('Adım 9B — Güvenli Formül Ayrıştırıcı (eval YOK) ve Parametrik Birim Ağırlık', () => {
  it('Aritmetik, parantez, değişken ve güvenli fonksiyonları ondalık hassasiyetle hesaplar', () => {
    const r1 = evaluateSafeFormula('benzer * adet * boy * en * yukseklik', {
      benzer: 2,
      adet: 4,
      boy: 0.5,
      en: 0.6,
      yukseklik: 3.15,
    });
    assert.equal(r1.ok, true);
    if (r1.ok) assert.equal(r1.value, 7.56);

    // Floating-point drift kontrolü: 0.1 + 0.2 = 0.3
    const r2 = evaluateSafeFormula('0.1 + 0.2', {});
    assert.equal(r2.ok, true);
    if (r2.ok) assert.equal(r2.value, 0.3);

    // Fonksiyonlar: min, max, abs, round, sqrt
    const r3 = evaluateSafeFormula('round(sqrt(boy * boy + en * en), 4)', { boy: 3, en: 4 });
    assert.equal(r3.ok, true);
    if (r3.ok) assert.equal(r3.value, 5);
  });

  it('Zararlı kod enjeksiyonunu, tanımsız değişkeni ve sıfıra bölmeyi reddeder', () => {
    assert.equal(evaluateSafeFormula('process.exit(1)', {}).ok, false);
    assert.equal(evaluateSafeFormula('constructor', {}).ok, false);
    assert.equal(evaluateSafeFormula('__proto__', {}).ok, false);
    assert.equal(evaluateSafeFormula('10 / (2 - 2)', {}).ok, false);
    assert.equal(evaluateSafeFormula('boy * (en + 1', { boy: 2, en: 3 }).ok, false);
  });

  it('TS 708 donatı ve TS EN 10365 çelik profil birim ağırlık parametrelerini kaynağından çözer', () => {
    const q16 = resolveUnitWeightParam('Ø16');
    assert.ok(q16);
    assert.equal(q16.unitWeight, 1.578);
    assert.equal(q16.standardSource, 'TS 708');

    const ipe200 = resolveUnitWeightParam('IPE200');
    assert.ok(ipe200);
    assert.equal(ipe200.unitWeight, 22.4);
    assert.equal(ipe200.standardSource, 'TS EN 10365');
  });

  it('12 disiplin tanımlı ve ilk 3 detaylı şablon (Beton, Kalıp, Donatı) ön koşul akışına bağlıdır', () => {
    assert.equal(DEFAULT_DISCIPLINE_TEMPLATES.length, 12);
    const detailed = DEFAULT_DISCIPLINE_TEMPLATES.filter((d) => d.detailed).map((d) => d.code);
    assert.deepEqual(detailed, ['beton', 'kalip', 'donati']);
  });
});

describe('Adım 9B — Elle Hesaplı Mühendislik Örneklerinde %100 Uyum (Beton, Kalıp, Donatı)', () => {
  it('Örnek 1 (Beton): Kolon + kiriş + boşluk minha + ara toplam birebir tutar', () => {
    // Elle hesap:
    // Kolon: 2 * 4 * 0.50 * 0.60 * 3.00 = 7.2000 m³
    // Kiriş: 1 * 6 * 4.50 * 0.30 * 0.50 = 4.0500 m³
    // Minha (şaft boşluğu): -(1 * 1 * 1.20 * 0.80 * 0.20) = -0.1920 m³
    // Net Beton = 7.2000 + 4.0500 - 0.1920 = 11.0580 m³
    const rows: MetrajSheetRow[] = [
      { id: 'b0', rowKind: 'bolum', entryKind: 'imalat', disciplineCode: 'beton', status: 'taslak', description: 'A Blok 1. Kat Beton' },
      { id: 'b1', rowKind: 'olcu', entryKind: 'imalat', disciplineCode: 'beton', status: 'taslak', description: 'S101 Kolonlar', benzer: 2, adet: 4, boy: 0.5, en: 0.6, yukseklik: 3.0 },
      { id: 'b2', rowKind: 'olcu', entryKind: 'imalat', disciplineCode: 'beton', status: 'taslak', description: 'K101 Kirişler', benzer: 1, adet: 6, boy: 4.5, en: 0.3, yukseklik: 0.5 },
      { id: 'b3', rowKind: 'minha', entryKind: 'imalat', disciplineCode: 'beton', status: 'taslak', description: 'Şaft Boşluğu Minha', benzer: 1, adet: 1, boy: 1.2, en: 0.8, yukseklik: 0.2 },
      { id: 'b4', rowKind: 'ara_toplam', entryKind: 'imalat', disciplineCode: 'beton', status: 'taslak', description: '1. Kat Beton Ara Toplam' },
      { id: 'b5', rowKind: 'aciklama', entryKind: 'imalat', disciplineCode: 'beton', status: 'taslak', description: 'C30/37 hazır beton kullanılmıştır.' },
    ];
    const res = evaluateMetrajSheet(rows);
    assert.equal(res.errors.length, 0);
    assert.equal(res.imalatTotal, 11.058);
    assert.equal(res.rows.find((r) => r.id === 'b4')?.subtotalQty, 11.058);
  });

  it('Örnek 2 (Kalıp): Sözleşme boşluk düşüm eşiği (2 m² altı düşülmez, 2 m² üstü düşülür) doğru çalışır', () => {
    // Perde 2 yüz: 2 * 1 * 10.0 * 3.0 = 60.0000 m²
    // Küçük pencere (1.0 * 1.5 = 1.5 m² < 2.0 m² eşik -> düşülmez = 0)
    // Büyük kapı boşluğu (2.0 * 2.2 = 4.4 m² >= 2.0 m² -> -4.4000 m²)
    // Net Kalıp = 55.6000 m²
    const rows: MetrajSheetRow[] = [
      { id: 'k1', rowKind: 'olcu', entryKind: 'imalat', disciplineCode: 'kalip', status: 'taslak', description: 'P01 Perde (2 yüz)', benzer: 2, adet: 1, boy: 10, yukseklik: 3 },
      { id: 'k2', rowKind: 'minha', entryKind: 'imalat', disciplineCode: 'kalip', status: 'taslak', description: 'Küçük Pencere', benzer: 1, adet: 1, boy: 1, yukseklik: 1.5, minDeductionThresholdFromRule: 2 },
      { id: 'k3', rowKind: 'minha', entryKind: 'imalat', disciplineCode: 'kalip', status: 'taslak', description: 'Büyük Kapı', benzer: 1, adet: 1, boy: 2, yukseklik: 2.2, minDeductionThresholdFromRule: 2 },
    ];
    const res = evaluateMetrajSheet(rows);
    assert.equal(res.rows.find((r) => r.id === 'k2')?.ignoredByDeductionRule, true);
    assert.equal(res.rows.find((r) => r.id === 'k2')?.computedQty, 0);
    assert.equal(res.rows.find((r) => r.id === 'k3')?.computedQty, -4.4);
    assert.equal(res.imalatTotal, 55.6);
  });

  it('Örnek 3 (Donatı + İhzarat Ayrımı): TS 708 birim ağırlık + poz tarifinden %3 fire + ihzarat mahsup önerisi', () => {
    // Ø16 (1.578 kg/m): 1 * 20 adet * 12.0 m * 1.578 = 378.7200 kg; %3 fire ile = 390.0816 kg
    // İhzarat (sahadaki Ø16 demir): 1 * 50 adet * 12.0 m * 1.578 = 946.8000 kg (imalata karışmaz!)
    const q16 = resolveUnitWeightParam('Q16')!.unitWeight;
    const rows: MetrajSheetRow[] = [
      { id: 'd1', rowKind: 'olcu', entryKind: 'imalat', disciplineCode: 'donati', status: 'onaylandi', description: 'Ø16 Kiriş Boyuna Donatı', benzer: 1, adet: 20, boy: 12, birimAgirlik: q16, wasteRateFromRule: 0.03 },
      { id: 'd2', rowKind: 'olcu', entryKind: 'ihzarat', disciplineCode: 'donati', status: 'onaylandi', description: 'Şantiye Stok Ø16 İhzarat', benzer: 1, adet: 50, boy: 12, birimAgirlik: q16 },
    ];
    const res = evaluateMetrajSheet(rows);
    assert.equal(res.imalatTotal, 390.0816);
    assert.equal(res.ihzaratTotal, 946.8);

    const offset = buildIhzaratOffsetSuggestion({ approvedImalatQty: res.imalatTotal, remainingIhzaratQty: res.ihzaratTotal });
    assert.equal(offset.shouldSuggest, true);
    assert.equal(offset.suggestedMinhaQty, -390.0816);
  });
});

describe('Adım 9B — Köprülü Metraj (DAG), Çizim Revizyon Uyarısı & 5.000 Satır Performans', () => {
  it('Köprülü metraj: taslak hedefler güncellenir, onaylı/hakedişte hedefler değişmez ve döngü engellenir', () => {
    // Döngü engeli: A -> B -> C -> A
    const cyc = detectLinkCycle(
      [
        { sourceRowId: 'A', targetRowId: 'B', multiplier: 1 },
        { sourceRowId: 'B', targetRowId: 'C', multiplier: 1 },
      ],
      { sourceRowId: 'C', targetRowId: 'A', multiplier: 1 }
    );
    assert.equal(cyc.hasCycle, true);

    // Yayılım: A (kalıp alanı) -> B (sıva taslak, x1) ve C (boya onaylı, x1)
    const prop = propagateBridgedMetraj(
      'A',
      120,
      [
        { id: 'A', status: 'taslak', computedQty: 100 },
        { id: 'B', status: 'taslak', computedQty: 100 },
        { id: 'C', status: 'onaylandi', computedQty: 100 },
      ],
      [
        { sourceRowId: 'A', targetRowId: 'B', multiplier: 1 },
        { sourceRowId: 'A', targetRowId: 'C', multiplier: 1 },
      ]
    );
    assert.equal(prop.ok, true);
    if (prop.ok) {
      assert.deepEqual(prop.updatedDrafts, [{ rowId: 'B', prevQty: 100, newQty: 120 }]);
      assert.equal(prop.lockedRevisionAlerts.length, 1);
      assert.equal(prop.lockedRevisionAlerts[0].targetRowId, 'C');
      assert.equal(prop.lockedRevisionAlerts[0].suggestedDeltaQty, 20);
    }
  });

  it('Çizim revizyonu yükseldiğinde eski revizyonlu taslak uyarı verir ve onaya gönderimi engeller', () => {
    const rows: MetrajSheetRow[] = [
      { id: 'r1', rowKind: 'olcu', entryKind: 'imalat', disciplineCode: 'beton', status: 'taslak', description: 'Perde', benzer: 1, adet: 1, boy: 5, en: 0.3, yukseklik: 3, drawingId: 'drw-1', drawingRevision: 'R01' },
      { id: 'r2', rowKind: 'olcu', entryKind: 'imalat', disciplineCode: 'beton', status: 'taslak', description: 'Perde Onaylı Rev', benzer: 1, adet: 1, boy: 5, en: 0.3, yukseklik: 3, drawingId: 'drw-1', drawingRevision: 'R01', drawingRevAcknowledged: true },
    ];
    const res = evaluateMetrajSheet(rows, { 'drw-1': 'R02' });
    assert.deepEqual(res.outdatedDrawingRowIds, ['r1', 'r2']);
    assert.equal(res.rows[0].canSubmitForApproval, false);
    assert.equal(res.rows[1].canSubmitForApproval, true);
  });

  it('KABUL: 5.000 satırda toplam hesabı < 1.000 ms (1 sn) sürer', () => {
    const rows: MetrajSheetRow[] = Array.from({ length: 5000 }, (_, i) => ({
      id: `perf-${i}`,
      rowKind: i % 50 === 49 ? 'ara_toplam' : i % 20 === 0 ? 'minha' : 'olcu',
      entryKind: i % 10 === 0 ? 'ihzarat' : 'imalat',
      disciplineCode: 'beton',
      status: 'taslak',
      description: `Satır ${i}`,
      benzer: 1,
      adet: 2,
      boy: 3.5,
      en: 0.4,
      yukseklik: 3.0,
      formulaExpr: 'benzer * adet * boy * en * yukseklik',
    }));

    const t0 = performance.now();
    const res = evaluateMetrajSheet(rows);
    const elapsedMs = performance.now() - t0;

    assert.equal(res.errors.length, 0);
    assert.equal(res.rows.length, 5000);
    assert.ok(elapsedMs < 1000, `5.000 satır hesabı ${elapsedMs.toFixed(2)} ms sürdü (hedef < 1000 ms)`);
  });
});
