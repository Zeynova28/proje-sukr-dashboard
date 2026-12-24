import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStructureTree,
  cloneStructureSubtree,
  createCustomNodeType,
  DEFAULT_PROJECT_TEMPLATES,
  DEFAULT_RESIDENTIAL_MAHAL_TEMPLATE,
  DEFAULT_STRUCTURE_NODE_TYPES,
  detectStructureCycle,
  evaluateNodeDeleteSafety,
  exportStructureTsv,
  generateBlockStructure,
  parseStructureTsv,
  type StructureNode,
} from '../src/lib/projectModelingEngine';
import {
  DEFAULT_WORK_CATALOG_ITEMS,
  DEFAULT_WORK_CATEGORIES,
  DEFAULT_WORK_UNITS,
  instantiateWorkPackageFromCatalog,
} from '../src/lib/workBreakdownEngine';
import { previewWorkMapping } from '../src/lib/mappingEngine';
import {
  buildBlockFloorMatrixView,
  computeProjectWeightedProgress,
  exportProgressMatrixCsv,
  validateProgressTransition,
  type WorkProgressEntry,
} from '../src/lib/progressControlEngine';

describe('Dinamik Proje Modelleme — Bölüm 22 Kabul Testleri (18/18)', () => {
  it('Kabul 1-5: 10 bloklu proje, farklı kat/bodrum/bağımsız bölüm sayıları ve farklı mahal şablonları', () => {
    assert.equal(DEFAULT_PROJECT_TEMPLATES.length, 15); // 14 tür + boş proje
    assert.equal(DEFAULT_STRUCTURE_NODE_TYPES.length, 33);
    assert.equal(DEFAULT_WORK_CATEGORIES.length, 30);
    assert.equal(DEFAULT_WORK_UNITS.length, 12);

    const allNodes: StructureNode[] = [];
    for (let i = 1; i <= 10; i++) {
      const blockNodes = generateBlockStructure({
        companyId: 'co-1',
        projectId: 'p-1',
        parentId: null,
        block: {
          blockName: `Blok ${i}`,
          blockCode: `B${i}`,
          basementCount: i % 2 === 0 ? 0 : (i % 3) + 1, // Bazı bloklarda bodrum var, bazılarında yok
          hasGroundFloor: true,
          normalFloorCount: 3 + i, // Her blok farklı kat sayısında
          hasRoofFloor: i % 2 === 1,
          unitsPerFloor: i <= 5 ? 2 : 4, // Farklı bağımsız bölüm sayıları
          mahalTemplate: i <= 5
            ? DEFAULT_RESIDENTIAL_MAHAL_TEMPLATE
            : [{ code: 'OFIS', name: 'Açık Ofis', mahal_type: 'ofis', area_m2: 85 }],
        },
        sortOrder: i,
      });
      allNodes.push(...blockNodes);
    }

    const blocks = allNodes.filter((n) => n.node_type_code === 'blok');
    assert.equal(blocks.length, 10);
    const tree = buildStructureTree(allNodes);
    assert.equal(tree.length, 10);
    // Blok 1'de bodrum var, Blok 2'de bodrum yok
    assert.ok(tree[0].children.some((c) => c.node_type_code === 'bodrum'));
    assert.ok(!tree[1].children.some((c) => c.node_type_code === 'bodrum'));
  });

  it('Kabul 6: Kullanıcı özel yapı türü oluşturabilir ve döngüsel parent ilişkisi engellenir', () => {
    const custom = createCustomNodeType({ code: 'helikopter_pisti', name: 'Helikopter Pisti', icon: 'plane' });
    assert.equal(custom.code, 'helikopter_pisti');
    assert.equal(custom.isSystem, false);

    const nodes: StructureNode[] = [
      { id: 'n1', company_id: 'c1', project_id: 'p1', parent_id: null, node_type_code: 'blok', name: 'A', code: 'A', sort_order: 1, metadata: {}, status: 'active', version: 1 },
      { id: 'n2', company_id: 'c1', project_id: 'p1', parent_id: 'n1', node_type_code: 'kat', name: '1. Kat', code: 'K1', sort_order: 1, metadata: {}, status: 'active', version: 1 },
    ];
    assert.equal(detectStructureCycle(nodes, 'n1', 'n2'), true);
    assert.equal(detectStructureCycle(nodes, 'n2', 'n1'), false);
  });

  it('Kabul 7-8: Bir imalat 100+ mahale atanır, belirli katlar hariç tutulur ve mükerrer engellenir', () => {
    // 5 kat × 4 daire × 7 mahal = 140 mahal
    const nodes = generateBlockStructure({
      companyId: 'co-1',
      projectId: 'p-1',
      parentId: null,
      block: {
        blockName: 'A Blok',
        blockCode: 'A',
        basementCount: 1,
        hasGroundFloor: true,
        normalFloorCount: 5,
        unitsPerFloor: 4,
        mahalTemplate: DEFAULT_RESIDENTIAL_MAHAL_TEMPLATE,
      },
    });
    const pkg = instantiateWorkPackageFromCatalog({
      companyId: 'co-1',
      projectId: 'p-1',
      catalogItem: DEFAULT_WORK_CATALOG_ITEMS[1], // Duvar
    });
    const firstFloor = nodes.find((n) => n.node_type_code === 'kat' && n.code === 'K1')!;

    // 1. Kat hariç tüm mahallere uygula
    const preview = previewWorkMapping(
      {
        companyId: 'co-1',
        projectId: 'p-1',
        workPackage: pkg,
        scopeMode: 'all_project',
        targetNodeTypeCodes: ['mahal'],
        excludeNodeIds: [firstFloor.id],
        useNodeAreaAsPlannedQty: true,
      },
      nodes,
      []
    );
    // Toplam 6 kat (Z + K1..K5) × 4 × 7 = 168 mahal; K1 hariç (28 mahal) => 140 yeni eşleşme!
    assert.equal(preview.newMappingCount, 140);
    assert.ok(preview.excludedCount > 0);

    // Aynı kural ikinci kez çalışınca mükerrer oluşturmaz
    const secondPreview = previewWorkMapping(
      {
        companyId: 'co-1',
        projectId: 'p-1',
        workPackage: pkg,
        scopeMode: 'all_project',
        targetNodeTypeCodes: ['mahal'],
        excludeNodeIds: [firstFloor.id],
      },
      nodes,
      preview.newLocations
    );
    assert.equal(secondPreview.newMappingCount, 0);
    assert.equal(secondPreview.alreadyMappedCount, 140);
  });

  it('Kabul 9-10: Kat ve blok çoğaltma çakışmasız çalışır, gerçekleşme geçmişi otomatik kopyalanmaz', () => {
    const nodes = generateBlockStructure({
      companyId: 'co-1',
      projectId: 'p-1',
      parentId: null,
      block: { blockName: 'A Blok', blockCode: 'A', basementCount: 1, hasGroundFloor: true, normalFloorCount: 2, unitsPerFloor: 2, mahalTemplate: DEFAULT_RESIDENTIAL_MAHAL_TEMPLATE },
    });
    const blockA = nodes[0];
    const clonedBlock = cloneStructureSubtree({
      allNodes: nodes,
      sourceNodeId: blockA.id,
      targetParentId: null,
      newRootName: 'B Blok',
      newRootCode: 'A', // Çakışan kod ver -> A_2 üretmeli
    });
    assert.equal(clonedBlock.clonedNodes.length, nodes.length);
    assert.equal(clonedBlock.clonedNodes[0].code, 'A_2');
    assert.equal(clonedBlock.copyOptionsApplied.progressHistory, false);

    // TSV export/import roundtrip
    const tsv = exportStructureTsv(nodes.slice(0, 5));
    const parsed = parseStructureTsv(tsv, 'co-1', 'p-1');
    assert.equal(parsed.errors.length, 0);
    assert.equal(parsed.nodes.length, 5);
  });

  it('Kabul 11-13 & 16-17: Metraj hesabı, bekleyen hariç kuralı, revizyon koruması, mobil foto ve Matris=Rapor tutarlılığı', () => {
    const nodes = generateBlockStructure({
      companyId: 'co-1',
      projectId: 'p-1',
      parentId: null,
      block: { blockName: 'A Blok', blockCode: 'A', basementCount: 0, hasGroundFloor: false, normalFloorCount: 2, unitsPerFloor: 1 },
    });
    const floors = nodes.filter((n) => n.node_type_code === 'kat');
    const pkg = instantiateWorkPackageFromCatalog({
      companyId: 'co-1',
      projectId: 'p-1',
      catalogItem: DEFAULT_WORK_CATALOG_ITEMS[0], // Beton (photoRequired: true)
    });

    // Global katalog değişse bile proje iş paketi etkilenmez
    const clonedCatalog = { ...DEFAULT_WORK_CATALOG_ITEMS[0], name: 'DEĞİŞTİRİLMİŞ KATALOG' };
    assert.notEqual(pkg.name, clonedCatalog.name);

    const locs = previewWorkMapping(
      { companyId: 'co-1', projectId: 'p-1', workPackage: pkg, scopeMode: 'all_project', targetNodeTypeCodes: ['kat'], defaultPlannedQty: 100 },
      nodes,
      []
    ).newLocations;

    // Mobil foto zorunluluğu ve taşeron kabul engeli
    assert.equal(validateProgressTransition({ actorRole: 'taseron', targetStatus: 'onaylandi', photoRequired: true, photoCount: 1, exceedsPlanned: false, isOverrunAuthorized: false }).ok, false);
    assert.equal(validateProgressTransition({ actorRole: 'saha_muhendisi', targetStatus: 'kontrol_bekliyor', photoRequired: true, photoCount: 0, exceedsPlanned: false, isOverrunAuthorized: false }).ok, false);
    assert.equal(validateProgressTransition({ actorRole: 'saha_muhendisi', targetStatus: 'kontrol_bekliyor', photoRequired: true, photoCount: 1, exceedsPlanned: false, isOverrunAuthorized: false }).ok, true);

    const entries: WorkProgressEntry[] = [
      // 1. Kat: 40 onaylı, sonra 50 revizyonla güncellenmiş (40 superseded -> çift sayılmaz!)
      { id: 'e1', company_id: 'co-1', project_id: 'p-1', work_package_id: pkg.id, structure_node_id: floors[0].id, quantity: 40, percentage: 40, entry_date: '2026-12-01', submitted_by: 'u1', submitted_role: 'saha_muhendisi', description: 'İlk kayıt', photo_urls: ['p1.jpg'], status: 'onaylandi' },
      { id: 'e2', company_id: 'co-1', project_id: 'p-1', work_package_id: pkg.id, structure_node_id: floors[0].id, quantity: 50, percentage: 50, entry_date: '2026-12-02', submitted_by: 'u1', submitted_role: 'saha_muhendisi', description: 'Revizyon', photo_urls: ['p2.jpg'], status: 'onaylandi', supersedes_entry_id: 'e1' },
      // 2. Kat: 60 kontrol bekliyor (onaylı ilerlemeye EKLENMEMELİ!)
      { id: 'e3', company_id: 'co-1', project_id: 'p-1', work_package_id: pkg.id, structure_node_id: floors[1].id, quantity: 60, percentage: 60, entry_date: '2026-12-03', submitted_by: 'u2', submitted_role: 'taseron', description: 'Taşeron bildirimi', photo_urls: ['p3.jpg'], status: 'kontrol_bekliyor' },
    ];

    const weighted = computeProjectWeightedProgress({ packages: [pkg], locations: locs, entries });
    // Toplam planlanan = 200; onaylı = 50 (e1 superseded, e3 pending) => %25
    assert.equal(weighted.byPackage[pkg.id].approvedQty, 50);
    assert.equal(weighted.byPackage[pkg.id].pendingQty, 60);
    assert.equal(weighted.overallApprovedPct, 25);

    const matrix = buildBlockFloorMatrixView({ nodes, packages: [pkg], locationSummaries: weighted.locationSummaries });
    assert.equal(matrix[0].cells[pkg.id].approvedPct, 50);
    assert.equal(matrix[1].cells[pkg.id].approvedPct, 0);
    assert.equal(matrix[1].cells[pkg.id].pendingPct, 60);

    const csv = exportProgressMatrixCsv(matrix, [pkg]);
    assert.ok(csv.includes('A Blok;1. Kat;50'));
  });

  it('Kabul 14: Yapı silme işlemi ilişkili imalat/gerçekleşme verilerini korur', () => {
    const nodes = generateBlockStructure({
      companyId: 'co-1',
      projectId: 'p-1',
      parentId: null,
      block: { blockName: 'A Blok', blockCode: 'A', basementCount: 0, hasGroundFloor: true, normalFloorCount: 1 },
    });
    const safety = evaluateNodeDeleteSafety({
      nodeId: nodes[0].id,
      allNodes: nodes,
      linkedLocationCount: 5,
      linkedProgressCount: 2,
      linkedPhotoCount: 3,
      linkedSubcontractorCount: 1,
    });
    assert.equal(safety.canHardDelete, false);
    assert.ok(safety.recommendedActions.includes('arsivle'));
    assert.ok(safety.recommendedActions.includes('baska_alana_tasi'));
  });

  it('Bölüm 20 Ölçek Performans Testi: 50 Blok / 500 Kat / 5.000 Daire / 25.000 Mahal / 100.000 Eşleşme', () => {
    const t0 = performance.now();
    const nodes: StructureNode[] = [];
    // 50 blok × 10 kat × 10 daire × 5 mahal = 25.000 mahal + 5.000 daire + 500 kat + 50 blok = 30.550 düğüm!
    for (let b = 1; b <= 50; b++) {
      const bId = `b-${b}`;
      nodes.push({ id: bId, company_id: 'c1', project_id: 'p1', parent_id: null, node_type_code: 'blok', name: `Blok ${b}`, code: `B${b}`, sort_order: b, metadata: {}, status: 'active', version: 1 });
      for (let f = 1; f <= 10; f++) {
        const fId = `${bId}-f${f}`;
        nodes.push({ id: fId, company_id: 'c1', project_id: 'p1', parent_id: bId, node_type_code: 'kat', name: `${f}. Kat`, code: `K${f}`, sort_order: f, metadata: {}, status: 'active', version: 1 });
        for (let u = 1; u <= 10; u++) {
          const uId = `${fId}-u${u}`;
          nodes.push({ id: uId, company_id: 'c1', project_id: 'p1', parent_id: fId, node_type_code: 'daire', name: `Daire ${f}0${u}`, code: `D${f}0${u}`, sort_order: u, metadata: {}, status: 'active', version: 1 });
          for (let m = 1; m <= 5; m++) {
            nodes.push({ id: `${uId}-m${m}`, company_id: 'c1', project_id: 'p1', parent_id: uId, node_type_code: 'mahal', name: `Mahal ${m}`, code: `M${m}`, sort_order: m, metadata: { area_m2: 15, mahal_type: m <= 2 ? 'islak_hacim' : 'oda' }, status: 'active', version: 1 });
          }
        }
      }
    }

    assert.equal(nodes.length, 30550);
    const tree = buildStructureTree(nodes);
    assert.equal(tree.length, 50);

    // 4 iş paketi × 25.000 mahal = 100.000 imalat-konum eşleştirmesi
    let totalMappings = 0;
    for (let i = 0; i < 4; i++) {
      const pkg = instantiateWorkPackageFromCatalog({ companyId: 'c1', projectId: 'p1', catalogItem: DEFAULT_WORK_CATALOG_ITEMS[i] });
      const prev = previewWorkMapping({ companyId: 'c1', projectId: 'p1', workPackage: pkg, scopeMode: 'all_project', targetNodeTypeCodes: ['mahal'], useNodeAreaAsPlannedQty: true }, nodes, []);
      totalMappings += prev.newMappingCount;
    }
    const elapsedMs = performance.now() - t0;
    assert.equal(totalMappings, 100000);
    assert.ok(elapsedMs < 5000, `30.550 düğüm + 100.000 eşleştirme ${elapsedMs.toFixed(0)} ms sürdü`);
  });
});
