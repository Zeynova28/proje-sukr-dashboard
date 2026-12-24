import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMeasurementCompositeKey,
  canEditMetrajRow,
  computeMetrajLineQty,
  detectDuplicateMetraj,
  transitionAtasmanStatus,
  validateMetrajForGreenBook,
  type MetrajLineInput,
} from '../src/lib/metrajAtasmanEngine';

function makeRow(overrides: Partial<MetrajLineInput> = {}): MetrajLineInput {
  return {
    id: 'row-1',
    contract_id: 'c-1',
    contract_position_id: 'cp-1',
    space_id: 'sp-1',
    atasman_id: 'at-1',
    measurement_line_key: 'A1-K1-KOLON-01',
    measurement_type: 'hacim',
    description: 'C30 Kolon Betonu',
    adet: 2,
    benzer: 1,
    width: 0.5,
    length: 0.6,
    height: 3.0,
    manual_qty: null,
    is_deduction: false,
    approval_status: 'onaylandi',
    green_book_entry_id: null,
    is_billed: false,
    is_cancelled: false,
    ...overrides,
  };
}

describe('Adım 9 — Metraj ve Ataşman Motoru', () => {
  it('Tüm ölçüm tipleri (adet, uzunluk, alan, hacim, ağırlık, tutanak) ve minha (negatif düşüm) doğru hesaplanır', () => {
    assert.equal(
      computeMetrajLineQty({ measurement_type: 'adet', adet: 5, benzer: 2, width: 0, length: 0, height: 0, is_deduction: false }),
      10
    );
    assert.equal(
      computeMetrajLineQty({ measurement_type: 'uzunluk', adet: 2, benzer: 1, width: 0, length: 12.3456, height: 0, is_deduction: false }),
      24.6912
    );
    assert.equal(
      computeMetrajLineQty({ measurement_type: 'alan', adet: 1, benzer: 2, width: 3.5, length: 4.0, height: 0, is_deduction: false }),
      28
    );
    assert.equal(
      computeMetrajLineQty({ measurement_type: 'hacim', adet: 2, benzer: 1, width: 0.5, length: 0.6, height: 3.0, is_deduction: false }),
      1.8
    );
    assert.equal(
      computeMetrajLineQty({ measurement_type: 'tutanak', adet: 1, benzer: 1, width: 0, length: 0, height: 0, manual_qty: 42.5, is_deduction: false }),
      42.5
    );
    // Minha (pencere/kapı boşluğu düşümü) negatif döner
    assert.equal(
      computeMetrajLineQty({ measurement_type: 'alan', adet: 2, benzer: 1, width: 1.2, length: 2.1, height: 0, is_deduction: true }),
      -5.04
    );
  });

  it('Poz + Mahal + Ölçü satırı mükerrerlik kontrolü Türkçe büyük/küçük harfi normalize eder ve iptal satırları yoksayar', () => {
    const existing = [
      makeRow({ id: 'm1', measurement_line_key: 'a1-k1-duvar-i1' }),
      makeRow({ id: 'm2', measurement_line_key: 'A1-K1-IPTAL', is_cancelled: true }),
    ];

    const dup = detectDuplicateMetraj(
      { contract_id: 'c-1', contract_position_id: 'cp-1', space_id: 'sp-1', measurement_line_key: 'A1-K1-DUVAR-İ1' },
      existing
    );
    assert.equal(dup.duplicate, true);
    assert.equal(dup.existingId, 'm1');

    // İptal edilmiş satır aynı anahtarla yeniden açılabilir
    const afterCancel = detectDuplicateMetraj(
      { contract_id: 'c-1', contract_position_id: 'cp-1', space_id: 'sp-1', measurement_line_key: 'A1-K1-IPTAL' },
      existing
    );
    assert.equal(afterCancel.duplicate, false);

    // Farklı mahal mükerrer sayılmaz
    const diffSpace = detectDuplicateMetraj(
      { contract_id: 'c-1', contract_position_id: 'cp-1', space_id: 'sp-2', measurement_line_key: 'A1-K1-DUVAR-İ1' },
      existing
    );
    assert.equal(diffSpace.duplicate, false);
    assert.ok(buildMeasurementCompositeKey('c-1', 'cp-1', 'sp-2', 'x').includes('::'));
  });

  it('Onaysız, iptal veya daha önce yeşil deftere/hakedişe kilitlenmiş metraj reddedilir', () => {
    assert.equal(validateMetrajForGreenBook(makeRow({ approval_status: 'taslak' })).ok, false);
    assert.equal(validateMetrajForGreenBook(makeRow({ approval_status: 'kontrol_edildi' })).ok, false);
    assert.equal(validateMetrajForGreenBook(makeRow({ approval_status: 'reddedildi' })).ok, false);
    assert.equal(validateMetrajForGreenBook(makeRow({ is_cancelled: true })).ok, false);
    assert.equal(validateMetrajForGreenBook(makeRow({ is_billed: true })).ok, false);
    assert.equal(validateMetrajForGreenBook(makeRow({ green_book_entry_id: 'gb-99' })).ok, false);
    assert.equal(validateMetrajForGreenBook(makeRow({ approval_status: 'onaylandi', is_billed: false, green_book_entry_id: null })).ok, true);
  });

  it('Onaylı veya kilitli metraj satırı düzenlemeye kapatılır (salt okunur kuralı)', () => {
    assert.equal(canEditMetrajRow({ approval_status: 'taslak', is_billed: false, green_book_entry_id: null, is_cancelled: false }), true);
    assert.equal(canEditMetrajRow({ approval_status: 'reddedildi', is_billed: false, green_book_entry_id: null, is_cancelled: false }), true);
    assert.equal(canEditMetrajRow({ approval_status: 'onaylandi', is_billed: false, green_book_entry_id: null, is_cancelled: false }), false);
    assert.equal(canEditMetrajRow({ approval_status: 'taslak', is_billed: true, green_book_entry_id: null, is_cancelled: false }), false);
    assert.equal(canEditMetrajRow({ approval_status: 'taslak', is_billed: false, green_book_entry_id: 'gb-1', is_cancelled: false }), false);
  });

  it('Ataşman onay akışı rol, öz-onay ve red/iptal gerekçe kurallarını zorlar', () => {
    const toKontrol = transitionAtasmanStatus({
      currentStatus: 'taslak',
      toStatus: 'kontrol',
      createdBy: 'u1',
      actorId: 'u1',
      actorRole: 'saha_muhendisi',
    });
    assert.equal(toKontrol.ok, true);

    // Kendi ataşmanını onaylayamaz
    const selfApprove = transitionAtasmanStatus({
      currentStatus: 'kontrol',
      toStatus: 'onaylandi',
      createdBy: 'u1',
      actorId: 'u1',
      actorRole: 'proje_muduru',
    });
    assert.equal(selfApprove.ok, false);

    // Yetkisiz rol onaylayamaz
    const unauthApprove = transitionAtasmanStatus({
      currentStatus: 'kontrol',
      toStatus: 'onaylandi',
      createdBy: 'u1',
      actorId: 'u2',
      actorRole: 'saha_muhendisi',
    });
    assert.equal(unauthApprove.ok, false);

    // Proje müdürü başka kullanıcının ataşmanını onaylar
    const okApprove = transitionAtasmanStatus({
      currentStatus: 'kontrol',
      toStatus: 'onaylandi',
      createdBy: 'u1',
      actorId: 'u2',
      actorRole: 'proje_muduru',
    });
    assert.equal(okApprove.ok, true);

    // Reddetmede gerekçe zorunlu
    const noReasonReject = transitionAtasmanStatus({
      currentStatus: 'kontrol',
      toStatus: 'reddedildi',
      createdBy: 'u1',
      actorId: 'u2',
      actorRole: 'proje_muduru',
      reason: '',
    });
    assert.equal(noReasonReject.ok, false);
  });
});
