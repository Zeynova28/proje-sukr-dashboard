import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canChangeContractProfile,
  DEFAULT_KAMU_PROFILE_V1_DRAFT,
  DEFAULT_OZEL_PROFILE_V1,
  runRuleShield,
  simulateWhatIf,
  type RuleProfileVersion,
} from '../src/lib/ruleProfileEngine';

describe('SPEC Sıra 1 — Çift Profil Sürümlü Kural Motoru (ÖZEL & KAMU)', () => {
  it('ÖZEL profil hazırdır; boş ticari şartlarda varsayım yapmaz, TBK md. 470 vd. uyarısı üretir', () => {
    const shield = runRuleShield({
      profile: DEFAULT_OZEL_PROFILE_V1,
      contractStatus: 'taslak',
      contractType: 'birim_fiyat',
      currency: 'TRY',
      initialAmount: 1_000_000,
      proposedCurrentAmount: 1_150_000,
      paymentTermDays: null,
      delayPenaltyDailyRate: null,
      workIncreaseLimitPct: null,
    });
    assert.equal(shield.canApprove, true);
    assert.equal(shield.blockers.length, 0);
    assert.ok(shield.warnings.some((w) => w.code === 'TBK_470_GAP_PAYMENT_TERM'));
    assert.ok(shield.warnings.some((w) => w.code === 'TBK_470_GAP_DELAY_PENALTY'));
    assert.ok(shield.warnings.some((w) => w.code === 'TBK_470_GAP_INCREASE_LIMIT'));
  });

  it('KAMU profili resmî metin doğrulanıp onaylanmadan Kural Kalkanı tarafından engellenir', () => {
    const blocked = runRuleShield({
      profile: DEFAULT_KAMU_PROFILE_V1_DRAFT,
      contractStatus: 'taslak',
      contractType: 'birim_fiyat',
      currency: 'TRY',
      initialAmount: 1_000_000,
      proposedCurrentAmount: 1_100_000,
    });
    assert.equal(blocked.canApprove, false);
    assert.ok(blocked.blockers.some((b) => b.code === 'KAMU_PROFILE_NOT_VERIFIED'));

    // Kullanıcı onayıyla doğrulanmış KAMU profili götürü %10 ve birim fiyat %20/%40 sınırlarını uygular
    const verifiedKamu: RuleProfileVersion = {
      ...DEFAULT_KAMU_PROFILE_V1_DRAFT,
      isReady: true,
      legalVerifiedBy: 'user-1',
      legalVerifiedAt: '2026-12-24T12:00:00Z',
    };
    const overGoturu = runRuleShield({
      profile: verifiedKamu,
      contractStatus: 'taslak',
      contractType: 'goturu_bedel',
      currency: 'TRY',
      initialAmount: 1_000_000,
      proposedCurrentAmount: 1_120_000, // %12 > %10
    });
    assert.equal(overGoturu.canApprove, false);
    assert.ok(overGoturu.blockers.some((b) => b.code === 'WORK_INCREASE_LIMIT_EXCEEDED'));

    const withDecision = runRuleShield({
      profile: verifiedKamu,
      contractStatus: 'taslak',
      contractType: 'birim_fiyat',
      currency: 'TRY',
      initialAmount: 1_000_000,
      proposedCurrentAmount: 1_350_000, // %35 <= %40 (yetkili kararla)
      hasAuthorizedIncreaseDecision: true,
    });
    assert.equal(withDecision.canApprove, true);
  });

  it('Yürürlükteki sözleşmenin kural profili değiştirilemez', () => {
    assert.equal(canChangeContractProfile('taslak'), true);
    assert.equal(canChangeContractProfile('yururlukte'), false);

    const shield = runRuleShield({
      profile: DEFAULT_OZEL_PROFILE_V1,
      previousProfileVersionId: 'global-kamu-v1-draft',
      contractStatus: 'yururlukte',
      contractType: 'birim_fiyat',
      currency: 'TRY',
      initialAmount: 1_000_000,
      proposedCurrentAmount: 1_000_000,
    });
    assert.equal(shield.canApprove, false);
    assert.ok(shield.blockers.some((b) => b.code === 'ACTIVE_CONTRACT_PROFILE_LOCKED'));
  });

  it('Maliyet+kâr sözleşme tipi kâr oranı kontrolü, "Bu neden?" ve "Ne olur denemesi" (kayıt bozmadan) çalışır', () => {
    const missingFee = runRuleShield({
      profile: DEFAULT_OZEL_PROFILE_V1,
      contractStatus: 'taslak',
      contractType: 'maliyet_arti_kar',
      currency: 'TRY',
      initialAmount: 500_000,
      proposedCurrentAmount: 500_000,
      costPlusFeeRate: null,
    });
    assert.equal(missingFee.canApprove, false);
    assert.ok(missingFee.blockers.some((b) => b.code === 'MISSING_COST_PLUS_FEE'));

    const baseInput = {
      profile: DEFAULT_OZEL_PROFILE_V1,
      contractStatus: 'taslak',
      contractType: 'maliyet_arti_kar' as const,
      currency: 'TRY' as const,
      initialAmount: 500_000,
      proposedCurrentAmount: 550_000,
      costPlusFeeRate: 0.1,
      workIncreaseLimitPct: 25,
      paymentTermDays: 30,
      delayPenaltyDailyRate: 0.001,
    };

    const sim = simulateWhatIf({
      baseShieldInput: baseInput,
      directCostAmount: 500_000,
      hypotheticalDeltaAmount: 100_000,
      hypotheticalFeeRate: 0.12,
    });

    // Kaynak nesne değişmemiş olmalı
    assert.equal(baseInput.costPlusFeeRate, 0.1);
    assert.equal(sim.mutatedSource, false);
    // 500k * 1.10 = 550k -> (500k + 100k) * 1.12 = 672k (+122k)
    assert.equal(sim.baseTotal, 550_000);
    assert.equal(sim.simulatedTotal, 672_000);
    assert.equal(sim.deltaAmount, 122_000);
    assert.equal(sim.shieldBefore.canApprove, true);
    assert.equal(sim.shieldAfter.canApprove, false); // %34.4 > %25 sınır
    assert.equal(sim.explanations[0].ruleProfileVersion, 'OZEL-v1.0');
    assert.ok(sim.explanations[0].formula.includes('600000'));
  });
});
