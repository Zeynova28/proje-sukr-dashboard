import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildContractVersionDiff,
  checkOptimisticVersion,
  cloneContractAsDraft,
  collectContractExpiryAlerts,
  computeContractCurrentState,
  isContractDirectlyEditable,
  resolveYigsRuleVersion,
  transitionContractStatus,
  validateContractCore,
  type ContractCore,
} from '../src/lib/contractsEngine';

const sampleContract = (): ContractCore => ({
  id: 'c-1',
  company_id: 'comp-A',
  project_id: 'proj-1',
  party_id: 'party-1',
  contract_no: 'SZL-2026-001',
  name: 'A Blok Kaba Yapı',
  contract_direction: 'gider',
  sector_type: 'kamu',
  contract_type: 'birim_fiyat',
  tender_announcement_date: '2025-10-15',
  currency: 'TRY',
  initial_amount: 1000000,
  site_delivery_date: '2026-01-01',
  duration_days: 100,
  status: 'taslak',
  row_version: 1,
});

describe('Adım 6 — Sözleşme Yönetimi Hesap, Durum, Ek Protokol, Vade ve Eşzamanlılık Testleri', () => {
  it('Güncel bedel ve bitiş tarihi yalnızca onaylı ek protokollerle hesaplanır (taslak/reddedilen hariç)', () => {
    const state = computeContractCurrentState(
      sampleContract(),
      [
        { id: 'a1', amendment_no: 'EK-01', status: 'onaylandi', amount_diff: 250000, extra_days: 20 },
        { id: 'a2', amendment_no: 'EK-02', status: 'taslak', amount_diff: 500000, extra_days: 60 },
        { id: 'a3', amendment_no: 'EK-03', status: 'reddedildi', amount_diff: -100000, extra_days: 0 },
      ],
      '2026-02-01'
    );
    assert.equal(state.initialAmount, 1000000);
    assert.equal(state.approvedAmountDiff, 250000);
    assert.equal(state.currentAmount, 1250000);
    assert.equal(state.initialEndDate, '2026-04-11');
    assert.equal(state.currentEndDate, '2026-05-01');
    assert.equal(state.approvedExtraDays, 20);

    const diff = buildContractVersionDiff(
      { amount: state.initialAmount, endDate: state.initialEndDate, durationDays: 100 },
      { amount: state.currentAmount, endDate: state.currentEndDate, extraDays: state.approvedExtraDays }
    );
    assert.equal(diff.every((d) => d.changed), true);
  });

  it('Dövizli sözleşmede 32 sayılı Karar gerekçesi, kur türü ve tarih kuralı zorunludur', () => {
    const errs = validateContractCore({ ...sampleContract(), currency: 'USD', fx_exemption_reason: '' });
    assert.ok(errs.fx_exemption_reason?.error);
    const ok = validateContractCore({
      ...sampleContract(),
      currency: 'EUR',
      fx_exemption_reason: '32 sayılı Karar ihracat/döviz geliri istisnası',
      fx_rate_type: 'forex_buying',
      fx_rate_date_rule: 'hakedis_tarihi',
    });
    assert.equal(Object.keys(ok).length, 0);
  });

  it('YİGŞ 30.07.2025 / 01.09.2025 yürürlük ayrımı ihale ilan tarihine göre belirlenir', () => {
    assert.equal(resolveYigsRuleVersion('kamu', '2025-08-31'), 'pre_2025_09');
    assert.equal(resolveYigsRuleVersion('kamu', '2025-09-01'), 'rg_32971_2025_09');
    assert.equal(resolveYigsRuleVersion('ozel', '2025-10-01'), null);
  });

  it('Yürürlükteki sözleşme doğrudan düzenlenemez; askida/feshedildi yalnızca Patron/Sistem Yöneticisi + gerekçe ile', () => {
    assert.equal(isContractDirectlyEditable('taslak'), true);
    assert.equal(isContractDirectlyEditable('yururlukte'), false);

    const deniedRole = transitionContractStatus({
      currentStatus: 'yururlukte',
      toStatus: 'feshedildi',
      actorRole: 'proje_muduru',
      reason: 'İşi yarım bıraktı',
    });
    assert.equal(deniedRole.ok, false);

    const noReason = transitionContractStatus({
      currentStatus: 'yururlukte',
      toStatus: 'askida',
      actorRole: 'patron',
      reason: '',
    });
    assert.equal(noReason.ok, false);

    const allowed = transitionContractStatus({
      currentStatus: 'yururlukte',
      toStatus: 'askida',
      actorRole: 'patron',
      reason: 'Kış koşulları nedeniyle geçici durdurma',
    });
    assert.equal(allowed.ok, true);
  });

  it('Eşzamanlı düzenlemede row_version uyuşmazlığı 409 Conflict döner', () => {
    const conflict = checkOptimisticVersion(1, 2);
    assert.equal(conflict.ok, false);
    if (!conflict.ok) assert.equal(conflict.status, 409);

    const ok = checkOptimisticVersion(2, 2);
    assert.equal(ok.ok, true);
    if (ok.ok) assert.equal(ok.nextVersion, 3);
  });

  it('Teminat/sigorta vade uyarıları kullanıcı ayarlı remind_before_days ile tetiklenir ve kopyalama taslak üretir', () => {
    const alerts = collectContractExpiryAlerts(
      [
        { id: '1', kind: 'teminat', label: 'Kesin Teminat', issuer: 'Banka A', amount: 100000, expiry_date: '2026-12-30', remind_before_days: 15, status: 'aktif' },
        { id: '2', kind: 'sigorta', label: 'All-Risk', issuer: 'Sigorta B', amount: 500000, expiry_date: '2027-09-01', remind_before_days: 30, status: 'aktif' },
      ],
      '2026-12-20'
    );
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].id, '1');

    const copy = cloneContractAsDraft({ ...sampleContract(), status: 'yururlukte', row_version: 5 }, 'SZL-2026-002');
    assert.equal(copy.status, 'taslak');
    assert.equal(copy.row_version, 1);
    assert.equal(copy.contract_no, 'SZL-2026-002');
  });
});
