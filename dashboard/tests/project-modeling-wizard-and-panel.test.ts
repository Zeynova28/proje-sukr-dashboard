import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSkeletonPreview,
  computeProjectCardHealth,
  validateProjectWizard,
  type ProjectWizardInput,
} from '../src/lib/projectModelingWizard';

function makeValidWizard(): ProjectWizardInput {
  return {
    project_code: 'PRJ-01',
    project_name: 'Vadi Konutları 1. Etap',
    project_type: 'konut',
    city: 'İstanbul',
    district: 'Beşiktaş',
    start_date: '2026-01-01',
    end_date: '2027-06-30',
    source_project_id: null,
    blocks: [
      { name: 'A Blok', basement_floors: 2, normal_floors: 8, has_roof_floor: true, units_per_floor: 4 },
      { name: 'B Blok', basement_floors: 1, normal_floors: 5, has_roof_floor: false, units_per_floor: 2 },
    ],
    default_unit_system: 'm²',
    import_file: { name: 'iskelet.xlsx', size_bytes: 1_200_000 },
    linked_contract_id: null,
    work_days: [1, 2, 3, 4, 5],
    shift_hours: 9,
  };
}

describe('Proje Modelleme 3 Adımlı Sihirbaz & Kart Sağlığı Testleri (038)', () => {
  it('1. Geçerli 3 adımlı sihirbaz doğrulanır, kat/mahal özeti ve sözleşme eşleşmedi uyarısı üretilir', () => {
    const input = makeValidWizard();
    const res = validateProjectWizard(input, new Set(['PRJ-99']));
    assert.equal(res.ok, true);
    // A Blok: 2 bodrum + 1 zemin + 8 normal + 1 çatı = 12 kat * 4 = 48 mahal
    // B Blok: 1 bodrum + 1 zemin + 5 normal = 7 kat * 2 = 14 mahal => 19 kat, 62 mahal
    assert.equal(res.summary.total_blocks, 2);
    assert.equal(res.summary.total_floors, 19);
    assert.equal(res.summary.total_units, 62);
    assert.ok(res.warnings.some((w) => w.includes('Sözleşme eşleşmedi')));

    const preview = buildSkeletonPreview(input.blocks);
    assert.equal(preview[0].floors[0].code, 'B2');
    assert.equal(preview[0].floors[2].code, 'Z');
    assert.equal(preview[0].floors[11].code, 'C');
  });

  it('2. Regex, benzersiz kod, tarih sırası, kat limitleri ve 5 MB dosya sınırı ihlalleri reddedilir', () => {
    const bad = makeValidWizard();
    bad.project_code = 'pr!'; // geçersiz regex
    bad.project_name = 'ab'; // < 3 karakter
    bad.end_date = '2025-12-31'; // < start_date
    bad.blocks[0].basement_floors = 12; // > 10
    bad.import_file = { name: 'buyuk.xlsx', size_bytes: 6 * 1024 * 1024 }; // > 5 MB

    const res = validateProjectWizard(bad);
    assert.equal(res.ok, false);
    assert.ok(res.stepErrors.step1.project_code);
    assert.ok(res.stepErrors.step1.project_name);
    assert.ok(res.stepErrors.step1.dates);
    assert.ok(res.stepErrors.step2.blocks);
    assert.ok(res.stepErrors.step2.import_file);

    const dupCode = makeValidWizard();
    const dupRes = validateProjectWizard(dupCode, new Set(['PRJ-01']));
    assert.equal(dupRes.ok, false);
    assert.ok(dupRes.stepErrors.step1.project_code.includes('zaten kullanılıyor'));
  });

  it('3. Kart sağlığı: eksik tanım sayısı, Rev. N etiketi ve kilitli hakedişte silme/bölme kısıtı', () => {
    const unlocked = computeProjectCardHealth({
      hasContract: false,
      missingUnitSpacesCount: 4,
      floorCount: 10,
      currentRevisionNo: 0,
      lockedHakedisCount: 0,
    });
    assert.equal(unlocked.missing_definition_count, 2);
    assert.equal(unlocked.revision_label, 'Rev. 0');
    assert.equal(unlocked.is_structure_locked, false);
    assert.equal(unlocked.can_delete_or_split, true);

    const locked = computeProjectCardHealth({
      hasContract: true,
      missingUnitSpacesCount: 0,
      floorCount: 10,
      currentRevisionNo: 2,
      lockedHakedisCount: 1,
    });
    assert.equal(locked.missing_definition_count, 0);
    assert.equal(locked.revision_label, 'Rev. 2');
    assert.equal(locked.is_structure_locked, true);
    assert.equal(locked.can_delete_or_split, false);
  });
});
