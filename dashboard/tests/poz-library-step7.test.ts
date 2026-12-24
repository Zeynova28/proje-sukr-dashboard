import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  cloneAnalysisAsTemplate,
  computePositionAnalysis,
  evaluateMappingChangeAlert,
  searchPozDetective,
  validateCustomPozInput,
  type AnalysisLineInput,
  type DetectiveCandidate,
} from '../src/lib/pozCustomAndAnalysis';

describe('Adım 7 — Özel Poz, Birim Fiyat Analizi, Poz Dedektifi ve Eşleştirme Testleri', () => {
  it('Birim fiyat analizi fire, genel gider (%10) ve kâr (%15) ile deterministik hesaplanır ve şablon kopyalanır', () => {
    const items: AnalysisLineInput[] = [
      { resource_type: 'malzeme', resource_code: 'M1', resource_name: 'Beton C30', unit: 'm³', quantity: 1, waste_rate: 5, unit_price: 2000 },
      { resource_type: 'iscilik', resource_code: 'I1', resource_name: 'İşçilik', unit: 'saat', quantity: 2, waste_rate: 0, unit_price: 200 },
    ];
    const res = computePositionAnalysis(items, 10, 15);
    // Malzeme: 1 * 1.05 * 2000 = 2100; İşçilik: 2 * 200 = 400 -> directCost = 2500
    // Overhead %10 = 250; Profit %15 on (2500+250=2750) = 412.50 -> Total = 3162.50
    assert.equal(res.directCost, 2500);
    assert.equal(res.overheadAmount, 250);
    assert.equal(res.profitAmount, 412.5);
    assert.equal(res.calculatedUnitPrice, 3162.5);

    const tpl = cloneAnalysisAsTemplate(items, 'C30 Beton');
    assert.equal(tpl.items.length, 2);
    assert.notEqual(tpl.items[0], items[0]);
  });

  it('Poz Dedektifi açıklamadan benzer pozları sıralar, otomatik kesin eşleşme kabul etmez ve kapsam uyuşmazlıklarını gösterir', () => {
    const candidates: DetectiveCandidate[] = [
      { id: '1', poz_no: '15.150.1005', name: 'C30/37 hazır beton dökülmesi (pompa ve nakliye dahil)', unit: 'm³', unit_price: 3200, source_institution: 'ÇŞİDB', source_year: 2026 },
      { id: '2', poz_no: '15.150.1003', name: 'C25/30 hazır beton dökülmesi', unit: 'm²', unit_price: 2800, source_institution: 'ÇŞİDB', source_year: 2026 },
    ];
    const matches = searchPozDetective('C30 hazır beton dökülmesi nakliye dahil', candidates, 'm³');
    assert.equal(matches.length, 2);
    assert.equal(matches[0].candidate.poz_no, '15.150.1005');
    assert.equal(matches[0].isAutoExactMatch, false);
    assert.equal(matches[0].mismatches.length, 0);
    // İkinci adayda birim, kalite sınıfı (C30 vs C25) ve nakliye uyuşmazlıkları açıkça görünmeli
    assert.ok(matches[1].mismatches.some((m) => m.includes('Birim uyuşmazlığı')));
    assert.ok(matches[1].mismatches.some((m) => m.includes('Kalite sınıfı')));
    assert.ok(matches[1].mismatches.some((m) => m.includes('Nakliye')));
  });

  it('Resmî poz değişince özel poza uyarı üretilir ama özel pozun kendi analizi ASLA değiştirilmez', () => {
    const customAnalysis: AnalysisLineInput[] = [
      { resource_type: 'malzeme', resource_code: 'M1', resource_name: 'Özel Katkı', unit: 'kg', quantity: 5, waste_rate: 0, unit_price: 100 },
    ];
    const alert = evaluateMappingChangeAlert({
      customPozNo: 'OZL-001',
      customAnalysisSnapshot: customAnalysis,
      officialOld: { poz_no: '15.150.1005', unit_price: 3000, name: 'C30 Beton' },
      officialNew: { poz_no: '15.150.1005', unit_price: 3450, name: 'C30 Beton' },
    });
    assert.equal(alert.alertRequired, true);
    assert.equal(alert.changes.length, 1);
    assert.deepEqual(alert.customAnalysisUnchanged, customAnalysis);
  });

  it('Özel poz doğrulaması tanınmayan birimi ve geçersiz fiyatı reddeder', () => {
    const errs = validateCustomPozInput({
      poz_no: 'OZL-1',
      name: 'Özel imalat açıklaması',
      main_group: 'Kaba',
      unit: 'tuhaf_birim',
      technical_spec: 'Detaylı teknik tarif metni',
      price_method: 'manuel',
      unit_price: -50,
      price_date: '2026-12-24',
      source_note: '',
      is_vat_included: false,
    });
    assert.ok(errs.unit?.error);
    assert.ok(errs.unit_price?.error);
  });
});
