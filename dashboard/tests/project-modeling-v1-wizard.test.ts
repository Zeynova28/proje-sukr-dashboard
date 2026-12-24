import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProjectAuditRecord,
  buildProjectContextSyncPayload,
  parseBulkHierarchyCsv,
  softDeactivateHierarchyNode,
  validateProjectV1Onboarding,
} from '../src/lib/projectModelingWizard';

describe('RaumOps — 3 Adımlı Proje Modelleme (/api/v1/projects), CSV Yapıştırma & Bağlam Senkronizasyonu', () => {
  it('1. Adım 1-3 doğrulaması: benzersiz kod, pozitif SLA, negatif devir tutarı engeli ve DRAFT/ACTIVE desteği', () => {
    const invalid = validateProjectV1Onboarding(
      {
        project_code: 'PRJ-01',
        name: 'AB',
        period_type: 'MONTHLY',
        default_sla_hours: -12,
        status: 'DRAFT',
        blocks: [],
        import_step: { mode: 'OPENING_IMPORT', opening_cumulative_amount: -500 },
      },
      new Set(['PRJ-01'])
    );
    assert.equal(invalid.ok, false);
    assert.ok(invalid.stepErrors.step1.project_code);
    assert.ok(invalid.stepErrors.step1.name);
    assert.ok(invalid.stepErrors.step1.default_sla_hours);
    assert.ok(invalid.stepErrors.step2.blocks);
    assert.ok(invalid.stepErrors.step3.opening_cumulative_amount);

    const validDraft = validateProjectV1Onboarding(
      {
        project_code: 'PRJ-02',
        name: 'Vadi Konutları 2. Etap',
        location_text: 'İstanbul / Ümraniye',
        period_type: 'BIWEEKLY',
        default_sla_hours: 48,
        status: 'DRAFT',
        blocks: [
          {
            block_code: 'BLK-A',
            name: 'A Blok',
            sort_order: 1,
            floors: [
              {
                floor_code: 'K01',
                name: '1. Kat',
                sort_order: 1,
                units: [{ unit_code: 'D101', unit_type: 'APARTMENT', name: 'Daire 1' }],
              },
            ],
          },
        ],
        import_step: { mode: 'BOQ_IMPORT', contract_no: 'SZL-2026-01' },
      },
      new Set(['PRJ-01'])
    );
    assert.equal(validDraft.ok, true);
    assert.equal(validDraft.summary.total_blocks, 1);
    assert.equal(validDraft.summary.total_floors, 1);
    assert.equal(validDraft.summary.total_units, 1);
  });

  it('2. Toplu CSV/TSV Blok -> Kat -> Mahal yapıştırma ayrıştırıcısı ve mükerrer kod kontrolü', () => {
    const csv = [
      'block_code\tblock_name\tfloor_code\tfloor_name\tunit_code\tunit_type\tunit_name',
      'BLK-A\tA Blok\tK00\tZemin Kat\tDK-01\tCOMMERCIAL\tDükkan 1',
      'BLK-A\tA Blok\tK01\t1. Kat\tD-101\tAPARTMENT\tDaire 101',
      'BLK-A\tA Blok\tK01\t1. Kat\tD-102\tAPARTMENT\tDaire 102',
      'BLK-A\tA Blok\tK01\t1. Kat\tD-101\tAPARTMENT\tMükerrer Daire',
    ].join('\n');

    const parsed = parseBulkHierarchyCsv(csv);
    assert.equal(parsed.blocks.length, 1);
    assert.equal(parsed.blocks[0].floors.length, 2);
    assert.equal(parsed.errors.length, 1);
    assert.match(parsed.errors[0], /Mükerrer mahal kodu/);
  });

  it('3. Sabit kimlik koruması: silme yerine pasifleştirme (is_cancelled=true), kilitli hakedişte engel', () => {
    const blocked = softDeactivateHierarchyNode({
      nodeType: 'block',
      nodeId: 'blk-uuid-1',
      lockedHakedisCount: 2,
      reason: 'Revizyon iptali',
    });
    assert.equal(blocked.ok, false);

    const allowed = softDeactivateHierarchyNode({
      nodeType: 'unit',
      nodeId: 'unit-uuid-99',
      lockedHakedisCount: 0,
      reason: 'İki daire birleştirildi',
    });
    assert.equal(allowed.ok, true);
    if (allowed.ok) {
      assert.equal(allowed.preservedId, 'unit-uuid-99');
      assert.equal(allowed.is_cancelled, true);
    }
  });

  it('4. project_id değişiminde üst çubuk + 6 menü senkronizasyon paketi ve audit_logs şablonu', () => {
    const sync = buildProjectContextSyncPayload({
      projectId: 'proj-uuid-2',
      projectCode: 'PRJ-02',
      projectName: '2. Proje',
      periodNo: 1,
      periodType: 'MONTHLY',
      defaultSlaHours: 48,
      role: 'proje_muduru',
    });
    assert.equal(sync.project_id, 'proj-uuid-2');
    assert.equal(sync.entry_url, '/panel?project_id=proj-uuid-2&period_no=1');
    assert.ok(sync.visible_nav_group_ids.includes('kontrol_kulesi'));
    assert.ok(sync.visible_nav_group_ids.includes('hakedis_yonetimi'));

    const audit = buildProjectAuditRecord({
      action: 'REVISION_PROJECT',
      companyId: 'comp-1',
      projectId: 'proj-uuid-2',
      actorId: 'user-1',
      beforeData: { default_sla_hours: 48, status: 'DRAFT' },
      afterData: { default_sla_hours: 72, status: 'ACTIVE' },
    });
    assert.equal(audit.entity_type, 'projects');
    assert.equal(audit.entity_id, 'proj-uuid-2');
    assert.deepEqual(audit.changed_fields, ['default_sla_hours', 'status']);
  });
});
