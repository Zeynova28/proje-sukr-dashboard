import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildProjectFromTemplateWizard,
  filterAndSortTemplates,
  SYSTEM_PROJECT_TEMPLATES,
} from '../src/lib/projectTemplatesEngine';

describe('RAUMOPS Project Templates — Bölüm 11 Kabul Testleri (14/14)', () => {
  it('Kabul 1 & 2 & 12: 10 farklı proje kategorisi ve her biri için benzersiz, kalıcı yerel kapak görseli mevcuttur', () => {
    assert.equal(SYSTEM_PROJECT_TEMPLATES.length, 10);
    const coverSet = new Set<string>();
    const publicRoot = path.resolve(process.cwd(), 'public');

    for (const tpl of SYSTEM_PROJECT_TEMPLATES) {
      assert.ok(tpl.coverImage.startsWith('/images/templates/'), `${tpl.slug} kalıcı yerel asset kullanmalı`);
      assert.equal(coverSet.has(tpl.coverImage), false, `${tpl.coverImage} tekrar kullanılmamalı`);
      coverSet.add(tpl.coverImage);

      const diskPath = path.join(publicRoot, tpl.coverImage.replace(/^\//, ''));
      assert.ok(fs.existsSync(diskPath), `Görsel diskte mevcut olmalı: ${diskPath}`);
      assert.ok(fs.statSync(diskPath).size > 20_000, `Görsel yüksek çözünürlüklü olmalı (>20KB): ${diskPath}`);
    }
  });

  it('Kabul 3 & 4: Detay verisinde gerçek hiyerarşik yapı ağacı, mahaller, kategoriler ve imalat listesi bulunur', () => {
    const konut = SYSTEM_PROJECT_TEMPLATES.find((t) => t.slug === 'konut-toplu-konut')!;
    assert.ok(konut.structureTree.length > 0);
    assert.ok(konut.roomTypes.length >= 8);
    assert.ok(konut.workCategories.length >= 17);
    assert.ok(konut.workItems.length >= 5);
  });

  it('Kabul 6, 7, 8, 9, 10: 7 adımlı sihirbaz bağımsız katlı bloklar, özel mahaller ve kapsam üretir; orijinal şablon değişmez', () => {
    const origTpl = SYSTEM_PROJECT_TEMPLATES.find((t) => t.slug === 'konut-toplu-konut')!;
    const origRoomCount = origTpl.roomTypes.length;
    const origItemCount = origTpl.workItems.length;

    const built = buildProjectFromTemplateWizard({
      companyId: 'co-1',
      projectId: 'proj-new-1',
      template: origTpl,
      wizard: {
        projectName: 'Yeni Rezidans Projesi',
        projectCode: '991122',
        location: 'Ankara',
        startDate: '2026-12-24',
        endDate: '2028-06-30',
        blocks: [
          { blockName: 'A Blok', blockCode: 'A', basementCount: 2, hasGroundFloor: true, normalFloorCount: 6, hasRoofFloor: true, unitsPerFloor: 4 },
          { blockName: 'B Blok', blockCode: 'B', basementCount: 0, hasGroundFloor: true, normalFloorCount: 3, hasRoofFloor: false, unitsPerFloor: 2 },
        ],
        selectedWorkItemCodes: ['KNT-BET-01', 'KNT-DUV-01', 'OZL-1'],
        customWorkItems: [{ code: 'OZL-1', name: 'Özel Akıllı Ev Sistemi', categoryCode: 'otomasyon', unit: 'adet', trackingMethod: 'checklist' }],
        customRoomTypes: [
          { code: 'SLN', name: 'Salon', mahal_type: 'yasam', area_m2: 32 },
          { code: 'GYN', name: 'Giyinme Odası', mahal_type: 'ozel', area_m2: 9 },
        ],
        trackingDepthLevels: ['mahal'],
        excludedFloorCodes: ['B2', 'B1'],
      },
    });

    // Orijinal şablon kesinlikle bozulmamalı (Kabul 10)
    assert.equal(origTpl.roomTypes.length, origRoomCount);
    assert.equal(origTpl.workItems.length, origItemCount);

    // 2 blok, A Blok'ta 10 kat (2B+Z+6+Çatı) + B Blok'ta 4 kat (Z+3) = 14 kat
    assert.equal(built.summary.blockCount, 2);
    assert.equal(built.summary.floorCount, 14);
    assert.equal(built.summary.workPackageCount, 3);
    // A Blok: (Z + 6 normal = 7 kat) × 4 daire = 28 daire; B Blok: (Z + 3 = 4 kat) × 2 daire = 8 daire => 36 daire × 2 mahal = 72 mahal
    assert.equal(built.summary.unitCount, 36);
    assert.equal(built.summary.mahalCount, 72);
    // 3 iş paketi × 72 mahal = 216 imalat-konum eşleştirmesi
    assert.equal(built.summary.mappingCount, 216);
  });

  it('Kabul 5 & 11 & Arama/Filtre: Arama, kategori, öne çıkan, şirket özel şablonu ve favori filtreleri çalışır', () => {
    const withCustom = [
      ...SYSTEM_PROJECT_TEMPLATES.map((t, i) => ({ ...t, isFavorite: i === 0 })),
      {
        ...SYSTEM_PROJECT_TEMPLATES[9],
        id: 'custom-co-1',
        slug: 'sirket-ozel-rezidans',
        name: 'Şirket Özel Rezidans Şablonumuz',
        isSystem: false,
        companyId: 'co-1',
        usageCount: 99,
      },
    ];

    assert.equal(filterAndSortTemplates(withCustom, { search: 'Hastane' }).length, 1);
    assert.equal(filterAndSortTemplates(withCustom, { scope: 'company' }).length, 1);
    assert.equal(filterAndSortTemplates(withCustom, { scope: 'favorites' }).length, 1);
    const popular = filterAndSortTemplates(withCustom, { sortBy: 'popular' });
    assert.equal(popular[0].slug, 'sirket-ozel-rezidans');
  });
});
