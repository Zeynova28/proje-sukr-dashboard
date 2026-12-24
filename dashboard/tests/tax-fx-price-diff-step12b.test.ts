import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateHakedisTaxAndDeductions,
  calculatePriceAdjustment,
  resolveExchangeRate,
  type TaxParameterRecord,
} from '../src/lib/taxFxPriceDiffEngine';

const APPROVED_PARAMS: TaxParameterRecord[] = [
  { id: 'p-kdv', param_code: 'kdv', value: 0.20, valid_from: '2026-01-01', approval_status: 'onaylandi', version_tag: '2026-v1' },
  { id: 'p-tev', param_code: 'kdv_tevkifat', value: 0.40, valid_from: '2026-01-01', approval_status: 'onaylandi', version_tag: '2026-v1' },
  { id: 'p-alt', param_code: 'kdv_tevkifat_alt_sinir', value: 12000, valid_from: '2026-01-01', approval_status: 'onaylandi', version_tag: '2026-v1' },
  { id: 'p-esik', param_code: 'kdv_tevkifat_sozlesme_esik', value: 5000000, valid_from: '2026-01-01', approval_status: 'onaylandi', version_tag: '2026-v1' },
  { id: 'p-stp', param_code: 'stopaj', value: 0.05, valid_from: '2026-01-01', approval_status: 'onaylandi', version_tag: '2026-v1' },
  { id: 'p-dmg', param_code: 'damga', value: 0.00948, valid_from: '2026-01-01', sector_scope: 'kamu', approval_status: 'onaylandi', version_tag: '2026-v1' },
];

describe('Adım 12B — Vergi, Kesinti, Fiyat Farkı & TCMB Kur Motoru', () => {
  it('Kamu + yıllara yaygın iş: Stopaj (%5) ve Damga (binde 9,48 KDV hariç) + Nakit Teminat (I+FF) + TASLAK rozeti kalkar', () => {
    const res = calculateHakedisTaxAndDeductions({
      asOfDate: '2026-12-24',
      contractId: 'c-kamu',
      sectorType: 'kamu',
      contractRole: 'isveren',
      buyerTaxCategory: 'belirlenmis_alici',
      isMultiYear: true,
      contractAmountWithKdv: 10000000,
      currentManufacturingAmount: 100000,
      priceDiff: {
        enabled: true,
        profile: 'ozel',
        baseAmount: 100000,
        weights: { a: 0.2, b1: 0.5, b2: 0.3, b3: 0, b4: 0, b5: 0, c: 0 },
        baseIndices: { b1: 100, b2: 100 },
        currentIndices: { b1: 120, b2: 110 }, // Pn = 0.2 + 0.5*1.2 + 0.3*1.1 = 1.13 -> FF = 13.000
      },
      advance: { rate: 0.10, baseType: 'I', remainingBalance: 50000 }, // 10.000
      retention: { rate: 0.05, baseType: 'I_PLUS_FF' }, // 5% of 113.000 = 5.650
      parameters: APPROVED_PARAMS,
    });

    assert.equal(res.priceDiffAmount, 13000);
    assert.equal(res.grossExclKdv, 113000);
    assert.equal(res.kdvAmount, 22600);
    assert.equal(res.grossInclKdv, 135600);
    assert.equal(res.withholdingAmount, 9040); // 22.600 * 0.40
    assert.equal(res.invoicePayable, 126560); // 135.600 - 9.040
    assert.equal(res.stopajAmount, 5650); // 113.000 * 0.05
    assert.equal(res.stampTaxAmount, 1071.24); // 113.000 * 0.00948 (KDV hariç!)
    assert.equal(res.advanceOffsetAmount, 10000);
    assert.equal(res.retentionAmount, 5650);
    assert.equal(res.isDraftBadge, false);
    assert.equal(res.unapprovedParameterCodes.length, 0);
  });

  it('Onaysız (mali_musavir_onayi_bekliyor) parametre kullanıldığında TASLAK rozeti açık kalır', () => {
    const draftParams: TaxParameterRecord[] = APPROVED_PARAMS.map((p) =>
      p.param_code === 'kdv' ? { ...p, approval_status: 'mali_musavir_onayi_bekliyor' } : p
    );
    const res = calculateHakedisTaxAndDeductions({
      asOfDate: '2026-12-24',
      contractId: 'c1',
      sectorType: 'ozel',
      contractRole: 'isveren',
      buyerTaxCategory: 'diger',
      isMultiYear: false,
      contractAmountWithKdv: 500000,
      currentManufacturingAmount: 50000,
      parameters: draftParams,
    });
    assert.equal(res.isDraftBadge, true);
    assert.deepEqual(res.unapprovedParameterCodes, ['kdv']);
  });

  it('Taşeron tevkifatı ana sözleşmeden önerilir; gerekçesiz/onaysız istisna engellenir', () => {
    assert.throws(
      () =>
        calculateHakedisTaxAndDeductions({
          asOfDate: '2026-12-24',
          contractId: 'c-tas',
          sectorType: 'ozel',
          contractRole: 'taseron',
          buyerTaxCategory: 'diger',
          isMultiYear: false,
          contractAmountWithKdv: 500000,
          currentManufacturingAmount: 50000,
          parentContractWithholdingApplies: true,
          withholdingOverride: { applies: false, reason: 'yok', approvedBy: '' },
          parameters: APPROVED_PARAMS,
        }),
      /WITHHOLDING_OVERRIDE_REQUIRES_REASON_AND_APPROVAL/
    );

    const allowed = calculateHakedisTaxAndDeductions({
      asOfDate: '2026-12-24',
      contractId: 'c-tas',
      sectorType: 'ozel',
      contractRole: 'taseron',
      buyerTaxCategory: 'diger',
      isMultiYear: false,
      contractAmountWithKdv: 500000,
      currentManufacturingAmount: 50000,
      parentContractWithholdingApplies: true,
      withholdingOverride: { applies: false, reason: 'Mali müşavir yazılı istisna görüşü #2026-14', approvedBy: 'user-patron' },
      parameters: APPROVED_PARAMS,
    });
    assert.equal(allowed.withholdingApplied, false);
    assert.equal(allowed.withholdingAmount, 0);
  });

  it('Fiyat farkı ağırlık toplamı != 1.0000 veya doğrulanmamış KAMU profili reddedilir', () => {
    assert.throws(
      () =>
        calculatePriceAdjustment({
          enabled: true,
          profile: 'ozel',
          baseAmount: 100000,
          weights: { a: 0.5, b1: 0.4, b2: 0, b3: 0, b4: 0, b5: 0, c: 0 },
          baseIndices: { b1: 100 },
          currentIndices: { b1: 110 },
        }),
      /INVALID_PRICE_DIFF_WEIGHTS/
    );
    assert.throws(
      () =>
        calculatePriceAdjustment({
          enabled: true,
          profile: 'kamu',
          officialTextVerified: false,
          baseAmount: 100000,
          weights: { a: 1, b1: 0, b2: 0, b3: 0, b4: 0, b5: 0, c: 0 },
        }),
      /KAMU_FF_DOGRULANMADI/
    );
  });

  it('Manuel kur girişinde gerekçe < 5 karakter ise reddedilir; 1.000 hakediş hesabı < 500 ms', () => {
    assert.throws(
      () =>
        resolveExchangeRate(
          [
            {
              currency: 'EUR',
              rate_date: '2026-12-24',
              published_date: '2026-12-24',
              forex_buying: 38.5,
              forex_selling: 38.6,
              source: 'MANUAL',
              manual_reason: 'kisa',
              entered_by: 'u1',
            },
          ],
          'EUR',
          '2026-12-24'
        ),
      /MANUAL_FX_REASON_REQUIRED/
    );

    const start = performance.now();
    for (let i = 0; i < 1000; i += 1) {
      calculateHakedisTaxAndDeductions({
        asOfDate: '2026-12-24',
        contractId: `c-${i}`,
        sectorType: 'ozel',
        contractRole: 'isveren',
        buyerTaxCategory: 'belirlenmis_alici',
        isMultiYear: true,
        contractAmountWithKdv: 8000000,
        currentManufacturingAmount: 100000 + i,
        advance: { rate: 0.10, remainingBalance: 25000 },
        retention: { rate: 0.05 },
        parameters: APPROVED_PARAMS,
      });
    }
    const elapsedMs = performance.now() - start;
    assert.ok(elapsedMs < 500, `1.000 hesaplama ${elapsedMs.toFixed(1)} ms sürdü (hedef < 500 ms)`);
  });
});
