// RAUMOPS - Poz Merkezli Bütçe ve Maliyet Hesaplama Motoru
// Tüm finansal kurallar saf ve deterministik olarak burada hesaplanır.

import type {
  BudgetCostEntry,
  BudgetOverheadAllocation,
  BudgetPosition,
  BudgetPositionAnalysis,
  ComputedPozMetrics,
  FinancialStage,
  ProjectBudgetSummary,
  SourceModule,
  SubcontractorSummary,
  WorkGroupSummary,
} from './budgetPozTypes';

export const formatTRY = (value: number, compact = false): string => {
  if (!Number.isFinite(value)) return '₺0';
  if (compact) {
    const abs = Math.abs(value);
    const sign = value < 0 ? '-' : '';
    if (abs >= 1_000_000) {
      return `${sign}₺${(abs / 1_000_000).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} Mn`;
    }
    if (abs >= 1_000) {
      return `${sign}₺${(abs / 1_000).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} B`;
    }
  }
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
    maximumFractionDigits: 0,
  }).format(value);
};

export const formatPct = (value: number | null, withSign = false): string => {
  if (value === null || !Number.isFinite(value)) return '—';
  const sign = withSign && value > 0 ? '+' : '';
  return `%${sign}${value.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}`;
};

export const formatQty = (value: number): string => {
  if (!Number.isFinite(value)) return '0';
  return value.toLocaleString('tr-TR', { maximumFractionDigits: 2 });
};

/**
 * Bir maliyet hareketinin gerçekleşen maliyete dahil edilip edilmeyeceğini belirler.
 * Çift sayım kuralı:
 * - 'taahhut' (açık sipariş) gerçekleşene EKLENMEZ
 * - 'mal_kabul' / 'stok' henüz tüketilmediği için gerçekleşene EKLENMEZ
 * - 'fatura' / 'odeme' muhasebe/nakit durumudur; gerçekleşene İKİNCİ KEZ EKLENMEZ
 * - 'gelir' / 'tahsilat' gelir tarafıdır
 * - Yalnızca 'tuketim' ve 'gerceklesen' maliyet olarak tanınır (ve onaylanmış / taslak değil)
 */
export function shouldRecognizeCost(sourceModule: SourceModule, stage: FinancialStage): boolean {
  if (sourceModule === 'hakedis_isveren' || sourceModule === 'saha' || sourceModule === 'teknik_ofis') {
    return false;
  }
  return stage === 'tuketim' || stage === 'gerceklesen';
}

/**
 * Satın alma fiyatı bütçe fiyatını aşıyorsa artış yüzdesini hesaplar.
 */
export function calcPriceOverrunRate(budgetUnitCost: number, newUnitPrice: number): number {
  if (budgetUnitCost <= 0 || newUnitPrice <= budgetUnitCost) return 0;
  return Number((((newUnitPrice - budgetUnitCost) / budgetUnitCost) * 100).toFixed(2));
}

/**
 * Her poz için eksiksiz bütçe, gerçekleşen, taahhüt, EAC ve kârlılık metriklerini hesaplar.
 */
export function computeAllPozMetrics(
  positions: BudgetPosition[],
  entries: BudgetCostEntry[],
  allocations: BudgetOverheadAllocation[] = [],
  analyses: BudgetPositionAnalysis[] = []
): ComputedPozMetrics[] {
  const entriesByPos = new Map<string, BudgetCostEntry[]>();
  entries.forEach((e) => {
    const arr = entriesByPos.get(e.budget_position_id) ?? [];
    arr.push(e);
    entriesByPos.set(e.budget_position_id, arr);
  });

  const allocByTarget = new Map<string, number>();
  allocations.forEach((a) => {
    allocByTarget.set(
      a.target_position_id,
      (allocByTarget.get(a.target_position_id) ?? 0) + Number(a.allocated_amount || 0)
    );
  });

  const analysisBudgetSum = new Map<string, number>();
  analyses
    .filter((a) => a.is_current)
    .forEach((a) => {
      analysisBudgetSum.set(
        a.budget_position_id,
        (analysisBudgetSum.get(a.budget_position_id) ?? 0) + Number(a.budget_unit_cost || 0)
      );
    });

  return positions.map((pos) => {
    const posEntries = (entriesByPos.get(pos.id) ?? []).filter(
      (e) => e.approval_status !== 'reddedildi'
    );

    const initialQty = Number(pos.initial_qty || 0);
    const revisedQty = Number(pos.revised_qty || 0) || initialQty;
    const analysisUnitCost = analysisBudgetSum.get(pos.id) ?? 0;
    const initialUnitCost = Number(pos.initial_unit_cost || 0);
    const revisedUnitCost =
      Number(pos.revised_unit_cost || 0) || analysisUnitCost || initialUnitCost;

    const initialBudget = initialQty * initialUnitCost;
    const revisedBudget = revisedQty * revisedUnitCost;

    // Saha / Teknik Ofis onaylı metraj kayıtları varsa toplamı al, yoksa poz.completed_qty kullan
    const fieldMetrajQty = posEntries
      .filter((e) => (e.source_module === 'saha' || e.source_module === 'teknik_ofis') && e.approval_status === 'onaylandi')
      .reduce((acc, e) => acc + Number(e.quantity || 0), 0);
    const completedQty = fieldMetrajQty > 0 ? fieldMetrajQty : Number(pos.completed_qty || 0);
    const remainingQty = Math.max(0, revisedQty - completedQty);
    const qtyOverrun = revisedQty > 0 && completedQty > revisedQty;

    let committedAmount = 0;
    let receivedAmount = 0;
    let stockAmount = 0;
    let consumedAmount = 0;
    let invoicedAmount = 0;
    let paidAmount = 0;
    let actualRevenue = 0;
    let collectedAmount = 0;

    let materialCost = 0;
    let laborCost = 0;
    let subcontractorCost = 0;
    let machineCost = 0;
    let overheadCost = 0;
    let recognizedActualTotal = 0;

    posEntries.forEach((e) => {
      const amt = Number(e.amount || 0);
      if (e.financial_stage === 'taahhut') committedAmount += amt;
      if (e.financial_stage === 'mal_kabul') receivedAmount += amt;
      if (e.financial_stage === 'stok') stockAmount += amt;
      if (e.financial_stage === 'tuketim') consumedAmount += amt;
      if (e.financial_stage === 'fatura') invoicedAmount += amt;
      if (e.financial_stage === 'odeme') paidAmount += amt;
      if (e.financial_stage === 'gelir') actualRevenue += amt;
      if (e.financial_stage === 'tahsilat') collectedAmount += amt;

      const isCost = e.is_cost_recognized && (e.financial_stage === 'tuketim' || e.financial_stage === 'gerceklesen');
      if (isCost) {
        recognizedActualTotal += amt;
        if (e.source_module === 'depo' || e.source_module === 'satinalma') {
          materialCost += amt;
        } else if (e.source_module === 'ik_puantaj') {
          laborCost += amt;
        } else if (e.source_module === 'hakedis_taseron') {
          subcontractorCost += amt;
        } else if (e.source_module === 'makine') {
          machineCost += amt;
        } else if (e.source_module === 'genel_gider') {
          overheadCost += amt;
        } else {
          overheadCost += amt;
        }
      }
    });

    const allocatedOverheadCost = allocByTarget.get(pos.id) ?? 0;
    const actualCost = recognizedActualTotal;
    const actualUnitCost = completedQty > 0 ? actualCost / completedQty : 0;
    const unitCostDiff = completedQty > 0 ? actualUnitCost - revisedUnitCost : 0;

    const remainingBudget = revisedBudget - actualCost;

    // Kalan iş tahmini: kullanıcı özel birim tahmin girdiyse onu, yoksa gerçekleşen birim maliyeti, yoksa bütçe birim maliyetini kullan
    const estRemainingUnit =
      pos.remaining_unit_estimate !== null && pos.remaining_unit_estimate !== undefined && Number(pos.remaining_unit_estimate) > 0
        ? Number(pos.remaining_unit_estimate)
        : actualUnitCost > 0
          ? actualUnitCost
          : revisedUnitCost;
    const remainingWorkEstimate = pos.is_overhead
      ? Math.max(0, revisedBudget - actualCost)
      : remainingQty * estRemainingUnit;

    const estimateAtCompletion = actualCost + remainingWorkEstimate;
    const budgetVariance = estimateAtCompletion - revisedBudget;
    const budgetVariancePct = revisedBudget > 0 ? (budgetVariance / revisedBudget) * 100 : 0;
    const realizationPct = revisedBudget > 0 ? (actualCost / revisedBudget) * 100 : 0;

    // Gelir & Kârlılık (Genel gider maliyet merkezlerinde kâr marjı hesaplanmaz!)
    const expectedRevenue = pos.is_overhead
      ? 0
      : Number(pos.contract_revenue || 0) > 0
        ? Number(pos.contract_revenue)
        : Number(pos.revenue_unit_price || 0) * (Number(pos.contract_qty || 0) || revisedQty);

    const estimatedProfit = !pos.is_overhead && expectedRevenue > 0
      ? expectedRevenue - estimateAtCompletion
      : null;
    const profitMarginPct =
      estimatedProfit !== null && expectedRevenue > 0
        ? (estimatedProfit / expectedRevenue) * 100
        : null;

    let status: 'altinda' | 'risk' | 'ustunde' = 'altinda';
    if (budgetVariance > 0.01) status = 'ustunde';
    else if (realizationPct >= 90 || qtyOverrun) status = 'risk';

    return {
      position: pos,
      initialBudget,
      revisedBudget,
      completedQty,
      remainingQty,
      actualCost,
      actualUnitCost,
      budgetUnitCost: revisedUnitCost,
      unitCostDiff,
      committedAmount,
      receivedAmount,
      stockAmount,
      consumedAmount,
      invoicedAmount,
      paidAmount,
      collectedAmount,
      materialCost,
      laborCost,
      subcontractorCost,
      machineCost,
      overheadCost,
      allocatedOverheadCost,
      remainingBudget,
      remainingWorkEstimate,
      estimateAtCompletion,
      budgetVariance,
      budgetVariancePct,
      realizationPct,
      expectedRevenue,
      actualRevenue,
      estimatedProfit,
      profitMarginPct,
      status,
      qtyOverrun,
    };
  });
}

export function computeProjectSummary(
  metrics: ComputedPozMetrics[],
  contractAmountFallback = 0
): ProjectBudgetSummary {
  const sum = (fn: (m: ComputedPozMetrics) => number) =>
    metrics.reduce((acc, m) => acc + fn(m), 0);

  const initialBudget = sum((m) => m.initialBudget);
  const totalBudget = sum((m) => m.revisedBudget);
  const actualCost = sum((m) => m.actualCost);
  const remainingBudget = totalBudget - actualCost;
  const realizationPct = totalBudget > 0 ? (actualCost / totalBudget) * 100 : 0;
  const estimateAtCompletion = sum((m) => m.estimateAtCompletion);
  const budgetVariance = estimateAtCompletion - totalBudget;
  const budgetVariancePct = totalBudget > 0 ? (budgetVariance / totalBudget) * 100 : 0;

  const expectedRevenueSum = sum((m) => m.expectedRevenue);
  const expectedRevenue = expectedRevenueSum > 0 ? expectedRevenueSum : contractAmountFallback;
  const actualRevenue = sum((m) => m.actualRevenue);
  const estimatedProfit = expectedRevenue - estimateAtCompletion;
  const profitMarginPct = expectedRevenue > 0 ? (estimatedProfit / expectedRevenue) * 100 : 0;

  const materialTotal = sum((m) => m.materialCost);
  const subcontractorTotal = sum((m) => m.subcontractorCost);
  const laborTotal = sum((m) => m.laborCost);
  const machineTotal = sum((m) => m.machineCost);
  const overheadTotal = sum((m) => m.overheadCost);
  const otherTotal = Math.max(0, actualCost - (materialTotal + subcontractorTotal + laborTotal + machineTotal + overheadTotal));

  return {
    contractAmount: contractAmountFallback || expectedRevenue,
    initialBudget,
    totalBudget,
    actualCost,
    remainingBudget,
    realizationPct,
    estimateAtCompletion,
    budgetVariance,
    budgetVariancePct,
    expectedRevenue,
    actualRevenue,
    estimatedProfit,
    profitMarginPct,
    committedTotal: sum((m) => m.committedAmount),
    stockTotal: sum((m) => m.stockAmount),
    invoicedTotal: sum((m) => m.invoicedAmount),
    paidTotal: sum((m) => m.paidAmount),
    collectedTotal: sum((m) => m.collectedAmount),
    materialTotal,
    subcontractorTotal,
    laborTotal,
    machineTotal,
    overheadTotal,
    otherTotal,
  };
}

export function groupByWorkGroup(metrics: ComputedPozMetrics[]): WorkGroupSummary[] {
  const map = new Map<string, ComputedPozMetrics[]>();
  metrics.forEach((m) => {
    const key = m.position.work_group || 'Diğer';
    const arr = map.get(key) ?? [];
    arr.push(m);
    map.set(key, arr);
  });

  return Array.from(map.entries()).map(([workGroup, list]) => {
    const budget = list.reduce((a, m) => a + m.revisedBudget, 0);
    const actual = list.reduce((a, m) => a + m.actualCost, 0);
    const eac = list.reduce((a, m) => a + m.estimateAtCompletion, 0);
    const remaining = budget - actual;
    const variance = eac - budget;
    return {
      workGroup,
      pozCount: list.length,
      budget,
      actual,
      remaining,
      realizationPct: budget > 0 ? (actual / budget) * 100 : 0,
      eac,
      variance,
      status: variance > 0.01 ? 'ustunde' : 'altinda',
    };
  });
}

export function groupBySubcontractor(
  entries: BudgetCostEntry[],
  positions: BudgetPosition[]
): SubcontractorSummary[] {
  const map = new Map<string, {
    pozIds: Set<string>;
    contracted: number;
    actualHakedis: number;
    invoiced: number;
    paid: number;
  }>();

  entries
    .filter((e) => e.source_module === 'hakedis_taseron' && e.approval_status !== 'reddedildi')
    .forEach((e) => {
      const name = (e.party_name || 'Belirtilmemiş Taşeron').trim();
      const cur = map.get(name) ?? { pozIds: new Set<string>(), contracted: 0, actualHakedis: 0, invoiced: 0, paid: 0 };
      if (e.budget_position_id) cur.pozIds.add(e.budget_position_id);
      const amt = Number(e.amount || 0);
      if (e.financial_stage === 'taahhut') cur.contracted += amt;
      if (e.financial_stage === 'gerceklesen' || e.financial_stage === 'tuketim') cur.actualHakedis += amt;
      if (e.financial_stage === 'fatura') cur.invoiced += amt;
      if (e.financial_stage === 'odeme') cur.paid += amt;
      map.set(name, cur);
    });

  // Referans yoksa positions kullanılmadığı uyarısını engelle
  void positions;

  return Array.from(map.entries()).map(([partyName, d]) => ({
    partyName,
    pozCount: d.pozIds.size,
    contracted: d.contracted,
    actualHakedis: d.actualHakedis,
    invoiced: d.invoiced,
    paid: d.paid,
    remaining: Math.max(0, (d.contracted || d.actualHakedis) - d.paid),
  }));
}

const MONTH_LABELS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

export function buildMonthlyCumulativeTrend(
  totalBudget: number,
  entries: BudgetCostEntry[]
): { label: string; planned: number; actual: number }[] {
  const monthlyActual = new Array(12).fill(0);
  entries.forEach((e) => {
    if (!e.is_cost_recognized) return;
    if (e.financial_stage !== 'tuketim' && e.financial_stage !== 'gerceklesen') return;
    if (!e.entry_date) return;
    const d = new Date(e.entry_date);
    if (Number.isNaN(d.getTime())) return;
    monthlyActual[d.getMonth()] += Number(e.amount || 0);
  });

  let cumActual = 0;
  return MONTH_LABELS.map((label, idx) => {
    cumActual += monthlyActual[idx];
    const planned = (totalBudget / 12) * (idx + 1);
    return { label, planned, actual: cumActual };
  });
}

/**
 * Genel gider pozunun toplam gerçekleşen maliyetini seçilen yönteme göre üretim pozlarına dağıtır.
 */
export function calculateOverheadShares(
  overheadCost: number,
  targets: ComputedPozMetrics[],
  method: 'imalat_tutari' | 'iscilik_saati' | 'metraj_miktari' | 'makine_saati' | 'sabit_oran' | 'manuel'
): { positionId: string; sharePercent: number; allocatedAmount: number }[] {
  const prod = targets.filter((t) => !t.position.is_overhead);
  if (prod.length === 0 || overheadCost <= 0) return [];

  const getWeight = (m: ComputedPozMetrics): number => {
    switch (method) {
      case 'imalat_tutari':
        return Math.max(0, m.revisedBudget);
      case 'iscilik_saati':
        return Math.max(0, m.laborCost);
      case 'metraj_miktari':
        return Math.max(0, m.position.revised_qty);
      case 'makine_saati':
        return Math.max(0, m.machineCost);
      default:
        return 1;
    }
  };

  const totalWeight = prod.reduce((a, m) => a + getWeight(m), 0);
  if (totalWeight <= 0) {
    const equalPct = 100 / prod.length;
    return prod.map((m) => ({
      positionId: m.position.id,
      sharePercent: Number(equalPct.toFixed(2)),
      allocatedAmount: Number(((overheadCost * equalPct) / 100).toFixed(2)),
    }));
  }

  return prod.map((m) => {
    const w = getWeight(m);
    const pct = (w / totalWeight) * 100;
    return {
      positionId: m.position.id,
      sharePercent: Number(pct.toFixed(2)),
      allocatedAmount: Number(((overheadCost * pct) / 100).toFixed(2)),
    };
  });
}
