import assert from 'node:assert/strict';
import {
  calcPriceOverrunRate,
  calculateOverheadShares,
  computeAllPozMetrics,
  computeProjectSummary,
  shouldRecognizeCost,
} from '../src/lib/budgetPozCalc.ts';
import type { BudgetCostEntry, BudgetPosition } from '../src/lib/budgetPozTypes.ts';

console.log('--- RAUMOPS Poz Merkezli Bütçe & Maliyet Motoru Testleri ---');

// 1. Çift sayım engeli (shouldRecognizeCost)
assert.equal(shouldRecognizeCost('satinalma', 'taahhut'), false, 'Açık sipariş gerçekleşene eklenmemeli');
assert.equal(shouldRecognizeCost('satinalma', 'mal_kabul'), false, 'Mal kabul gerçekleşene eklenmemeli');
assert.equal(shouldRecognizeCost('depo', 'stok'), false, 'Stokta bekleyen malzeme gerçekleşene eklenmemeli');
assert.equal(shouldRecognizeCost('finans', 'fatura'), false, 'Fatura ikinci kez maliyete girmemeli');
assert.equal(shouldRecognizeCost('finans', 'odeme'), false, 'Ödeme ikinci kez maliyete girmemeli');
assert.equal(shouldRecognizeCost('hakedis_isveren', 'gelir'), false, 'İşveren geliri maliyet sayılmamalı');
assert.equal(shouldRecognizeCost('saha', 'gerceklesen'), false, 'Saha metrajı tek başına maliyet üretmemeli');
assert.equal(shouldRecognizeCost('depo', 'tuketim'), true, 'Depo tüketimi maliyet olarak tanınmalı');
assert.equal(shouldRecognizeCost('hakedis_taseron', 'gerceklesen'), true, 'Taşeron hakedişi maliyet olarak tanınmalı');
assert.equal(shouldRecognizeCost('ik_puantaj', 'gerceklesen'), true, 'İşçilik puantajı maliyet olarak tanınmalı');
console.log('✓ 1. Çift sayım engeli testleri geçti');

// 2. Satın alma fiyat aşımı uyarısı
assert.equal(calcPriceOverrunRate(2600, 2950), 13.46, 'C30 beton %13.46 artış uyarısı');
assert.equal(calcPriceOverrunRate(2600, 2500), 0, 'Bütçe altı alımda uyarı 0 olmalı');
console.log('✓ 2. Bütçe üstü satın alma uyarısı testleri geçti');

// 3. Poz bazlı hesaplama (C30 Beton + GG.001 Şantiye Elektrik)
const positions: BudgetPosition[] = [
  {
    id: 'pos-beton-1',
    project_id: 'proj-1',
    budget_version_id: 'ver-1',
    position_library_id: null,
    contract_id: 'ctr-1',
    poz_code: '01.001',
    poz_name: 'C30 Beton Dökülmesi',
    work_group: 'Kaba İnşaat',
    unit: 'm³',
    is_overhead: false,
    overhead_method: 'imalat_tutari',
    discovery_qty: 2000,
    contract_qty: 2000,
    initial_qty: 2000,
    revised_qty: 2000,
    completed_qty: 1200,
    initial_unit_cost: 3350,
    revised_unit_cost: 3350,
    remaining_unit_estimate: null,
    revenue_unit_price: 4200,
    contract_revenue: 8_400_000,
    is_active: true,
    notes: '',
    sort_order: 1,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'pos-gg-1',
    project_id: 'proj-1',
    budget_version_id: 'ver-1',
    position_library_id: null,
    contract_id: null,
    poz_code: 'GG.001',
    poz_name: 'Şantiye Elektrik',
    work_group: 'Genel Gider',
    unit: 'ay',
    is_overhead: true,
    overhead_method: 'imalat_tutari',
    discovery_qty: 12,
    contract_qty: 12,
    initial_qty: 12,
    revised_qty: 12,
    completed_qty: 6,
    initial_unit_cost: 50000,
    revised_unit_cost: 50000,
    remaining_unit_estimate: null,
    revenue_unit_price: 0,
    contract_revenue: 0,
    is_active: true,
    notes: '',
    sort_order: 2,
    created_at: '',
    updated_at: '',
  },
];

const entries: BudgetCostEntry[] = [
  { id: 'e1', project_id: 'proj-1', budget_position_id: 'pos-beton-1', source_module: 'satinalma', financial_stage: 'taahhut', is_cost_recognized: false, document_no: 'SIP-1', party_name: 'Akçansa', description: 'Açık beton siparişi', quantity: 500, unit: 'm³', unit_price: 2600, amount: 1_300_000, over_budget_rate: 0, block_name: '', floor_name: '', area_name: '', entry_date: '2026-03-01', approval_status: 'onaylandi', source_ref_key: null, notes: '', created_by: '', created_at: '' },
  { id: 'e2', project_id: 'proj-1', budget_position_id: 'pos-beton-1', source_module: 'depo', financial_stage: 'tuketim', is_cost_recognized: true, document_no: 'DEP-1', party_name: 'Merkez Depo', description: 'Beton tüketimi', quantity: 1200, unit: 'm³', unit_price: 2500, amount: 3_000_000, over_budget_rate: 0, block_name: 'A', floor_name: '1', area_name: 'Tabliye', entry_date: '2026-03-10', approval_status: 'onaylandi', source_ref_key: null, notes: '', created_by: '', created_at: '' },
  { id: 'e3', project_id: 'proj-1', budget_position_id: 'pos-beton-1', source_module: 'ik_puantaj', financial_stage: 'gerceklesen', is_cost_recognized: true, document_no: 'PNT-1', party_name: 'Saha Ekibi', description: 'İşçilik', quantity: 1, unit: 'set', unit_price: 450_000, amount: 450_000, over_budget_rate: 0, block_name: '', floor_name: '', area_name: '', entry_date: '2026-03-15', approval_status: 'onaylandi', source_ref_key: null, notes: '', created_by: '', created_at: '' },
  { id: 'e4', project_id: 'proj-1', budget_position_id: 'pos-beton-1', source_module: 'hakedis_taseron', financial_stage: 'gerceklesen', is_cost_recognized: true, document_no: 'HK-1', party_name: 'Taşeron A', description: 'Beton döküm hakediş', quantity: 1, unit: 'set', unit_price: 500_000, amount: 500_000, over_budget_rate: 0, block_name: '', floor_name: '', area_name: '', entry_date: '2026-03-20', approval_status: 'onaylandi', source_ref_key: null, notes: '', created_by: '', created_at: '' },
  { id: 'e5', project_id: 'proj-1', budget_position_id: 'pos-beton-1', source_module: 'makine', financial_stage: 'gerceklesen', is_cost_recognized: true, document_no: 'MAK-1', party_name: 'Pompa A.Ş.', description: 'Pompa kira', quantity: 1, unit: 'set', unit_price: 394_000, amount: 394_000, over_budget_rate: 0, block_name: '', floor_name: '', area_name: '', entry_date: '2026-03-22', approval_status: 'onaylandi', source_ref_key: null, notes: '', created_by: '', created_at: '' },
  { id: 'e6', project_id: 'proj-1', budget_position_id: 'pos-beton-1', source_module: 'finans', financial_stage: 'fatura', is_cost_recognized: false, document_no: 'FAT-1', party_name: 'Akçansa', description: 'Fatura kaydı (çift sayım olmamalı)', quantity: 1, unit: 'set', unit_price: 3_000_000, amount: 3_000_000, over_budget_rate: 0, block_name: '', floor_name: '', area_name: '', entry_date: '2026-03-25', approval_status: 'onaylandi', source_ref_key: null, notes: '', created_by: '', created_at: '' },
  { id: 'e7', project_id: 'proj-1', budget_position_id: 'pos-beton-1', source_module: 'finans', financial_stage: 'odeme', is_cost_recognized: false, document_no: 'ODM-1', party_name: 'Akçansa', description: 'Ödeme kaydı (çift sayım olmamalı)', quantity: 1, unit: 'set', unit_price: 2_000_000, amount: 2_000_000, over_budget_rate: 0, block_name: '', floor_name: '', area_name: '', entry_date: '2026-03-28', approval_status: 'onaylandi', source_ref_key: null, notes: '', created_by: '', created_at: '' },
  { id: 'e8', project_id: 'proj-1', budget_position_id: 'pos-gg-1', source_module: 'genel_gider', financial_stage: 'gerceklesen', is_cost_recognized: true, document_no: 'ELK-1', party_name: 'EDAŞ', description: 'Elektrik faturası', quantity: 6, unit: 'ay', unit_price: 55_000, amount: 330_000, over_budget_rate: 0, block_name: '', floor_name: '', area_name: '', entry_date: '2026-03-28', approval_status: 'onaylandi', source_ref_key: null, notes: '', created_by: '', created_at: '' },
];

const metrics = computeAllPozMetrics(positions, entries);
const beton = metrics[0];
const gg = metrics[1];

assert.equal(beton.revisedBudget, 6_700_000, 'C30 bütçesi 6.700.000 ₺');
assert.equal(beton.actualCost, 4_344_000, 'Gerçekleşen maliyet çift sayım olmadan 4.344.000 ₺');
assert.equal(beton.committedAmount, 1_300_000, 'Taahhüt ayrı izlenmeli');
assert.equal(beton.invoicedAmount, 3_000_000, 'Fatura ayrı izlenmeli');
assert.equal(beton.paidAmount, 2_000_000, 'Ödeme ayrı izlenmeli');
assert.equal(beton.actualUnitCost, 3620, 'Gerçek birim maliyet 3.620 ₺/m³');
assert.equal(beton.remainingQty, 800, 'Kalan miktar 800 m³');
assert.equal(beton.remainingWorkEstimate, 2_896_000, 'Kalan iş tahmini 2.896.000 ₺');
assert.equal(beton.estimateAtCompletion, 7_240_000, 'EAC 7.240.000 ₺');
assert.equal(beton.budgetVariance, 540_000, 'Tahmini aşım +540.000 ₺');
assert.equal(beton.status, 'ustunde', 'Durum bütçe üstünde olmalı');
assert.equal(gg.estimatedProfit, null, 'Genel gider merkezinde kâr hesaplanmamalı');
assert.equal(gg.profitMarginPct, null, 'Genel gider merkezinde kâr marjı null olmalı');
console.log('✓ 3. C30 Beton ve GG.001 maliyet/EAC/kârlılık hesaplamaları geçti');

// 4. Genel gider dağıtımı
const shares = calculateOverheadShares(gg.actualCost, metrics, 'imalat_tutari');
assert.equal(shares.length, 1, 'Sadece imalat pozuna dağıtılmalı');
assert.equal(shares[0].sharePercent, 100, 'Pay %100');
assert.equal(shares[0].allocatedAmount, 330_000, 'Dağıtılan tutar 330.000 ₺');
console.log('✓ 4. Genel gider dağıtım testi geçti');

// 5. Proje özeti
const summary = computeProjectSummary(metrics, 8_400_000);
assert.equal(summary.totalBudget, 7_300_000, 'Toplam bütçe 7.300.000 ₺');
assert.equal(summary.actualCost, 4_674_000, 'Toplam gerçekleşen 4.674.000 ₺');
assert.equal(summary.committedTotal, 1_300_000, 'Toplam taahhüt 1.300.000 ₺');
console.log('✓ 5. Proje özet icmal testi geçti');

console.log('\nTÜM TESTLER BAŞARIYLA TAMAMLANDI (5/5)!');
