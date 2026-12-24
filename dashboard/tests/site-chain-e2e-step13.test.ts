import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDailyLogSummary,
  evaluateDailyWorkItemTransfer,
  evaluateWaybillMatch,
  OfflineAttachmentQueue,
  validateImportBatch,
} from '../src/lib/siteChainEngine';

describe('RaumOps Tam Zincir: Import, İmalat Günlüğü, Offline Ataçman, İrsaliye & OVERRUN_HOLD (039)', () => {
  it('1. Hatalı Excel import geri dönüşü: eksik poz, birim uyuşmazlığı, mükerrer satır ve kapalı dönem engeli', () => {
    const known = new Map([['Y.16.050', { unit: 'm³' }]]);
    const lockedPeriods = new Set([1]);

    const bad = validateImportBatch({
      scope: 'OPENING_IMPORT',
      knownPositions: known,
      lockedPeriodNos: lockedPeriods,
      targetPeriodNo: 1,
      rows: [
        { row_no: 1, boq_item_code: 'Y.16.050', unit: 'm²', qty: 100, unit_price: 1000, period_no: 1 }, // birim uyuşmazlığı + kapalı dönem
        { row_no: 2, boq_item_code: 'Y.16.050', unit: 'm³', qty: 50, unit_price: 1000, period_no: 1 }, // mükerrer
        { row_no: 3, boq_item_code: 'YOK-POZ', unit: 'm³', qty: -5, unit_price: 500, period_no: 2 }, // bilinmeyen poz + geçersiz miktar
      ],
    });
    assert.equal(bad.can_commit, false);
    assert.equal(bad.error_rows, 3);
    assert.ok(bad.blocking_errors[0].includes('Onaylı/kilitli döneme'));
    assert.ok(bad.rows[0].error_codes.includes('BIRIM_UYUSMAZLIGI'));
    assert.ok(bad.rows[1].error_codes.includes('MUKERRER_SATIR'));
    assert.ok(bad.rows[2].error_codes.includes('BILINMEYEN_POZ'));

    const good = validateImportBatch({
      scope: 'BOQ_IMPORT',
      knownPositions: known,
      lockedPeriodNos: lockedPeriods,
      targetPeriodNo: 2,
      rows: [{ row_no: 1, boq_item_code: 'Y.16.051', unit: 'm²', qty: 250, unit_price: 400, period_no: 2 }],
    });
    assert.equal(good.can_commit, true);
    assert.equal(good.valid_rows, 1);
  });

  it('2. Keşif aşımında OVERRUN_HOLD zorunludur; zeyil/revizyon bağlanmadan aktarılamaz', () => {
    const noAtasman = evaluateDailyWorkItemTransfer({
      contractQty: 100,
      previousCumulativeQty: 40,
      thisItemQty: 20,
      hasAtasman: false,
      hasRevisionRef: false,
      warnThresholdPct: 90,
    });
    assert.equal(noAtasman.can_transfer, false);
    assert.equal(noAtasman.next_status, 'PENDING');

    const overrunHold = evaluateDailyWorkItemTransfer({
      contractQty: 100,
      previousCumulativeQty: 85,
      thisItemQty: 25,
      hasAtasman: true,
      hasRevisionRef: false,
      warnThresholdPct: 90,
    });
    assert.equal(overrunHold.can_transfer, false);
    assert.equal(overrunHold.next_status, 'OVERRUN_HOLD');
    assert.equal(overrunHold.overrun_level, 'OVERRUN_BLOCK');
    assert.equal(overrunHold.overrun_qty, 10);

    const withRevision = evaluateDailyWorkItemTransfer({
      contractQty: 100,
      previousCumulativeQty: 85,
      thisItemQty: 25,
      hasAtasman: true,
      hasRevisionRef: true,
      warnThresholdPct: 90,
    });
    assert.equal(withRevision.can_transfer, true);
    assert.equal(withRevision.next_status, 'TRANSFERRED');
  });

  it('3. İnternet kesintisinde çevrimdışı (offline) fotoğraf kuyruğu: mükerrer engelli idempotent senkronizasyon', async () => {
    const queue = new OfflineAttachmentQueue();
    const first = queue.enqueue({
      client_uuid: '11111111-1111-4111-8111-111111111111',
      work_item_id: 'wi-1',
      atasman_id: 'at-1',
      attachment_type: 'PHOTO',
      file_name: 'kolon_dokum.jpg',
      sha256_hash: 'a'.repeat(64),
      gps_lat: 41.0082,
      gps_lng: 28.9784,
      captured_at: '2026-12-24T10:00:00Z',
    });
    assert.equal(first.added, true);

    // Aynı client_uuid tekrar eklenirse mükerrer oluşmaz
    const dup = queue.enqueue({
      client_uuid: '11111111-1111-4111-8111-111111111111',
      work_item_id: 'wi-1',
      atasman_id: 'at-1',
      attachment_type: 'PHOTO',
      file_name: 'kolon_dokum.jpg',
      sha256_hash: 'a'.repeat(64),
      gps_lat: 41.0082,
      gps_lng: 28.9784,
      captured_at: '2026-12-24T10:00:00Z',
    });
    assert.equal(dup.added, false);
    assert.equal(queue.getAll().length, 1);

    // İnternet yokken flush hiçbir şey kaybetmez, pending=1 kalır
    const offlineFlush = await queue.flush(false, async () => ({ ok: true }));
    assert.equal(offlineFlush.synced, 0);
    assert.equal(offlineFlush.pending, 1);

    // İnternet gelince 1 kez senkronize olur; ikinci flush tekrar yüklemez
    let uploadCalls = 0;
    const onlineFlush1 = await queue.flush(true, async () => {
      uploadCalls++;
      return { ok: true };
    });
    assert.equal(onlineFlush1.synced, 1);
    assert.equal(onlineFlush1.pending, 0);
    assert.equal(uploadCalls, 1);

    const onlineFlush2 = await queue.flush(true, async () => {
      uploadCalls++;
      return { ok: true };
    });
    assert.equal(onlineFlush2.synced, 0);
    assert.equal(uploadCalls, 1);
  });

  it('4. İrsaliye eşleştirme (MATCHED / PARTIAL / DISPUTED) ve Şantiye Günlüğü özet tutarlılığı', () => {
    assert.equal(evaluateWaybillMatch({ deliveredQty: 100, usedQty: 101.5, tolerancePct: 2 }).match_status, 'MATCHED');
    assert.equal(evaluateWaybillMatch({ deliveredQty: 100, usedQty: 80, tolerancePct: 2 }).match_status, 'PARTIAL');
    assert.equal(evaluateWaybillMatch({ deliveredQty: 100, usedQty: 108, tolerancePct: 2 }).match_status, 'DISPUTED');

    const summary = computeDailyLogSummary({
      hseIncidentCount: 0,
      labor: [
        { worker_count: 10, hours_worked: 9 },
        { worker_count: 5, hours_worked: 8 },
      ],
      equipment: [
        { hours_active: 7.5, fuel_liters: 120, equipment_status: 'ACTIVE' },
        { hours_active: 0, fuel_liters: 0, equipment_status: 'MAINTENANCE' },
      ],
      materials: [{ quantity: 50 }, { quantity: 120 }],
      workItems: [{ green_book_status: 'OVERRUN_HOLD' }, { green_book_status: 'TRANSFERRED' }],
    });
    assert.equal(summary.total_workers, 15);
    assert.equal(summary.total_man_hours, 130);
    assert.equal(summary.active_equipment_count, 1);
    assert.equal(summary.total_fuel_liters, 120);
    assert.equal(summary.material_deliveries, 2);
    assert.equal(summary.overrun_hold_count, 1);
    assert.equal(summary.transferred_count, 1);
  });
});
