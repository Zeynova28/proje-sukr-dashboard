import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canRevealSensitiveCardField,
  evaluateDocumentReminder,
  findDuplicateParties,
  maskIban,
  maskTaxId,
  parseSpacesFromClipboard,
  sumSpaceAreas,
  validatePartyInput,
  validateTurkishIban,
  validateTurkishTaxId,
} from '../src/lib/masterCards';
import {
  lookupProvider,
  resetProviderRuntimeState,
  runConnectorLookup,
} from '../src/lib/dataProviders';

describe('Adım 5 — VKN/TCKN Kontrol Hanesi, IBAN Mod-97, Maskeleme, Mükerrer & Hatırlatma', () => {
  it('10 haneli VKN (mod-10) ve 11 haneli TCKN (mod-10/11) kontrol hanesini yerelde doğrular', () => {
    // Geçerli VKN (1234567890 -> check digit hesabı) ve geçerli TCKN (10000000146)
    assert.equal(validateTurkishTaxId('10000000146').valid, true);
    assert.equal(validateTurkishTaxId('10000000147').valid, false); // bozuk TCKN kontrol hanesi
    assert.equal(validateTurkishTaxId('01234567890').valid, false); // 0 ile başlayan TCKN
    assert.equal(validateTurkishTaxId('1234567899').valid, false);  // bozuk VKN kontrol hanesi
    assert.equal(validateTurkishTaxId('12345').valid, false);
  });

  it('Türkiye IBAN ISO 13616 Mod-97 kontrolünü doğrular', () => {
    assert.equal(validateTurkishIban('TR33 0006 1005 1978 6457 8413 26').valid, true);
    assert.equal(validateTurkishIban('TR34 0006 1005 1978 6457 8413 26').valid, false); // hatalı mod-97
    assert.equal(validateTurkishIban('DE89370400440532013000').valid, false);
  });

  it('TCKN ve IBAN maskelenir; açma yetkisi yalnızca yetkili rollere verilir', () => {
    assert.equal(maskTaxId('10000000146'), '10*******46');
    assert.equal(maskIban('TR330006100519786457841326'), 'TR33 **** **** **** **** 1326');
    assert.equal(canRevealSensitiveCardField('sistem_yoneticisi'), true);
    assert.equal(canRevealSensitiveCardField('muhasebe'), true);
    assert.equal(canRevealSensitiveCardField('saha_muhendisi'), false);
    assert.equal(canRevealSensitiveCardField('taseron'), false);
  });

  it('Mükerrer cari tespiti VKN eşleşmesini ve unvan benzerliğini yakalar', () => {
    const existing = [{ id: '1', party_code: 'C1', name: 'Rasas İnşaat A.Ş.', tax_no: '10000000146' }];
    const hitVkn = findDuplicateParties({ tax_no: '10000000146', name: 'Farklı Ad' }, existing);
    assert.equal(hitVkn[0]?.matchReason, 'vkn_eslesme');
    const hitName = findDuplicateParties({ name: 'Rasas İnşaat' }, existing);
    assert.equal(hitName[0]?.matchReason, 'unvan_benzer');
  });

  it('Kullanıcı ayarlı remind_before_days belge vade uyarısını doğru değerlendirir', () => {
    const soon = evaluateDocumentReminder('2026-12-30', 15, '2026-12-20');
    assert.equal(soon.status, 'yaklasiyor');
    assert.equal(soon.shouldNotify, true);
    const far = evaluateDocumentReminder('2027-06-01', 15, '2026-12-20');
    assert.equal(far.status, 'gecerli');
    assert.equal(far.shouldNotify, false);
    const expired = evaluateDocumentReminder('2026-12-10', 30, '2026-12-20');
    assert.equal(expired.status, 'suresi_doldu');
    assert.equal(expired.shouldNotify, true);
  });

  it('Cari doğrulaması ve Excel TSV mahal yapıştırma çalışır', () => {
    const errs = validatePartyInput({ party_code: '', party_type: 'taseron', name: 'A', iban: 'TR00' });
    assert.ok(errs.party_code?.error && errs.iban?.error);
    const parsed = parseSpacesFromClipboard('M-101\tSalon\tdaire\t32,5\nM-102\tMutfak\tdaire\t14.25');
    assert.equal(parsed.rows.length, 2);
    assert.equal(sumSpaceAreas(parsed.rows), 46.75);
  });
});

describe('Adım 5 — Dinamik Veri Sağlayıcı Bağlayıcısı (Önizleme, Önbellek, Kota, Hata)', () => {
  it('Anahtarı olmayan sağlayıcı "bagli_degil" ve test önizlemesi döner', async () => {
    resetProviderRuntimeState();
    const res = await lookupProvider('gib_efatura', { tax_no: '10000000146' });
    assert.equal(res.ok, true);
    assert.equal(res.connectionState, 'bagli_degil');
    assert.equal(res.isMockPreview, true);
  });

  it('Yerel İl/İlçe sağlayıcısı her zaman bağlıdır', async () => {
    const res = await lookupProvider('tr_provinces', { q: 'İst' });
    assert.equal(res.ok, true);
    assert.equal(res.connectionState, 'bagli');
  });

  it('Önbellek, kota sınırı ve dış servis hatası kontrollü yönetilir', async () => {
    resetProviderRuntimeState();
    let calls = 0;
    const first = await runConnectorLookup({
      provider: 'tcmb_evds',
      cacheKey: 'USD:test',
      dailyQuota: 1,
      cacheTtlMs: 60000,
      isConfigured: true,
      mockData: { rate: 0 },
      liveFetcher: async () => {
        calls += 1;
        return { rate: 35.2 };
      },
    });
    assert.equal(first.ok, true);
    assert.equal(first.fromCache, false);

    // İkinci çağrı önbellekten gelir (kota harcamaz)
    const second = await runConnectorLookup({
      provider: 'tcmb_evds',
      cacheKey: 'USD:test',
      dailyQuota: 1,
      cacheTtlMs: 60000,
      isConfigured: true,
      mockData: { rate: 0 },
      liveFetcher: async () => {
        calls += 1;
        return { rate: 99 };
      },
    });
    assert.equal(second.fromCache, true);
    assert.equal(calls, 1);

    // Farklı anahtarla kota dolunca kontrollü hata döner
    const quotaHit = await runConnectorLookup({
      provider: 'tcmb_evds',
      cacheKey: 'EUR:test',
      dailyQuota: 1,
      cacheTtlMs: 60000,
      isConfigured: true,
      mockData: { rate: 0 },
      liveFetcher: async () => ({ rate: 38 }),
    });
    assert.equal(quotaHit.ok, false);
    assert.equal(quotaHit.connectionState, 'kota_doldu');

    // Servis hatası yakalanır, uygulama çökmez
    const errRes = await runConnectorLookup({
      provider: 'taxpayer_detail',
      cacheKey: 'err:test',
      dailyQuota: 5,
      cacheTtlMs: 60000,
      isConfigured: true,
      mockData: { rate: 0 },
      liveFetcher: async () => {
        throw new Error('Timeout 6000ms');
      },
    });
    assert.equal(errRes.ok, false);
    assert.equal(errRes.connectionState, 'hata');
  });
});
