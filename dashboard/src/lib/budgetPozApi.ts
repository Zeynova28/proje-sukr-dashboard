// RAUMOPS - Poz Merkezli Bütçe ve Maliyet Supabase API Katmanı

import * as XLSX from 'xlsx';
import { supabase } from './supabase';
import { shouldRecognizeCost } from './budgetPozCalc';
import type {
  AnalysisComponentType,
  BudgetAuditLog,
  BudgetCostEntry,
  BudgetOverheadAllocation,
  BudgetPosition,
  BudgetPositionAnalysis,
  BudgetRevision,
  BudgetVersion,
  ComputedPozMetrics,
  FinancialStage,
  OverheadAllocationMethod,
  SourceModule,
} from './budgetPozTypes';
import {
  FINANCIAL_STAGE_LABELS,
  SOURCE_MODULE_LABELS,
} from './budgetPozTypes';

export interface BudgetDataBundle {
  versions: BudgetVersion[];
  positions: BudgetPosition[];
  analyses: BudgetPositionAnalysis[];
  entries: BudgetCostEntry[];
  revisions: BudgetRevision[];
  allocations: BudgetOverheadAllocation[];
  auditLogs: BudgetAuditLog[];
  schemaMissing: boolean;
  errorMessage?: string;
}

export interface LibraryPositionOption {
  id: string;
  poz_no: string;
  name: string;
  main_group: string;
  unit: string;
  unit_price: number;
  unit_cost: number;
}

const isMissingTableError = (err: { code?: string; message?: string } | null | undefined): boolean => {
  if (!err) return false;
  const msg = (err.message ?? '').toLowerCase();
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
};

export async function loadBudgetBundle(projectId: string): Promise<BudgetDataBundle> {
  const empty: BudgetDataBundle = {
    versions: [],
    positions: [],
    analyses: [],
    entries: [],
    revisions: [],
    allocations: [],
    auditLogs: [],
    schemaMissing: false,
  };

  try {
    const [verRes, posRes, anlRes, entRes, revRes, alcRes, logRes] = await Promise.all([
      supabase.from('budget_versions').select('*').eq('project_id', projectId).order('version_no', { ascending: false }),
      supabase.from('budget_positions').select('*').eq('project_id', projectId).order('sort_order', { ascending: true }).order('poz_code', { ascending: true }),
      supabase.from('budget_position_analysis').select('*').eq('project_id', projectId).order('sort_order', { ascending: true }),
      supabase.from('budget_cost_entries').select('*').eq('project_id', projectId).order('entry_date', { ascending: false }).order('created_at', { ascending: false }),
      supabase.from('budget_revisions').select('*').eq('project_id', projectId).order('created_at', { ascending: false }),
      supabase.from('budget_overhead_allocations').select('*').eq('project_id', projectId),
      supabase.from('budget_audit_logs').select('*').eq('project_id', projectId).order('created_at', { ascending: false }).limit(200),
    ]);

    const firstErr = verRes.error || posRes.error || anlRes.error || entRes.error || revRes.error || alcRes.error || logRes.error;
    if (firstErr) {
      if (isMissingTableError(firstErr)) {
        return { ...empty, schemaMissing: true, errorMessage: firstErr.message };
      }
      return { ...empty, errorMessage: firstErr.message };
    }

    return {
      versions: (verRes.data ?? []) as BudgetVersion[],
      positions: (posRes.data ?? []) as BudgetPosition[],
      analyses: (anlRes.data ?? []) as BudgetPositionAnalysis[],
      entries: (entRes.data ?? []) as BudgetCostEntry[],
      revisions: (revRes.data ?? []) as BudgetRevision[],
      allocations: (alcRes.data ?? []) as BudgetOverheadAllocation[],
      auditLogs: (logRes.data ?? []) as BudgetAuditLog[],
      schemaMissing: false,
    };
  } catch (err) {
    return {
      ...empty,
      errorMessage: err instanceof Error ? err.message : 'Veri yüklenemedi',
    };
  }
}

export interface ErpContractOption {
  id: string;
  contract_no: string;
  name: string;
  subcontractor_name?: string;
  current_amount?: number;
}

export interface CrossModuleErpRecord {
  id: string;
  source: string;
  code: string;
  title: string;
  party: string;
  qty: number;
  unit: string;
  amount: number;
  status: string;
  date: string;
}

/**
 * Seçilen poza ait diğer ERP modüllerindeki (module_records & hakedis_icmal_items)
 * kayıtları tek sorgu ile birleştirir — veri adası oluşmasını engeller.
 */
export async function fetchCrossModulePozRecords(
  projectId: string,
  pozCode: string,
  pozName: string
): Promise<CrossModuleErpRecord[]> {
  const codeTerm = pozCode.trim();
  const nameToken = pozName.trim().split(/\s+/).slice(0, 2).join(' ');
  const out: CrossModuleErpRecord[] = [];

  try {
    const [modRes, hkRes] = await Promise.all([
      supabase
        .from('module_records')
        .select('id, module_key, code, title, party_name, quantity, unit, amount, status, record_date')
        .eq('project_id', projectId)
        .limit(300),
      supabase
        .from('hakedis_icmal_items')
        .select('id, row_no, contract_code, description, discovery_qty, unit, unit_price, section')
        .eq('project_id', projectId)
        .limit(300),
    ]);

    const lowerCode = codeTerm.toLowerCase();
    const lowerToken = nameToken.toLowerCase();

    if (modRes.data) {
      for (const r of modRes.data) {
        const hay = `${r.code ?? ''} ${r.title ?? ''}`.toLowerCase();
        if (
          (lowerCode && hay.includes(lowerCode)) ||
          (lowerToken.length >= 4 && hay.includes(lowerToken))
        ) {
          out.push({
            id: `mod-${r.id}`,
            source: String(r.module_key || 'erp'),
            code: String(r.code || ''),
            title: String(r.title || ''),
            party: String(r.party_name || ''),
            qty: Number(r.quantity || 0),
            unit: String(r.unit || ''),
            amount: Number(r.amount || 0),
            status: String(r.status || ''),
            date: String(r.record_date || ''),
          });
        }
      }
    }

    if (hkRes.data) {
      for (const h of hkRes.data) {
        const hay = `${h.contract_code ?? ''} ${h.description ?? ''}`.toLowerCase();
        if (
          (lowerCode && hay.includes(lowerCode)) ||
          (lowerToken.length >= 4 && hay.includes(lowerToken))
        ) {
          const qty = Number(h.discovery_qty || 0);
          const price = Number(h.unit_price || 0);
          out.push({
            id: `hk-${h.id}`,
            source: 'hakedis_icmal',
            code: String(h.contract_code || `HK.${h.row_no}`),
            title: String(h.description || ''),
            party: String(h.section || 'Sözleşme İşleri'),
            qty,
            unit: String(h.unit || ''),
            amount: qty * price,
            status: 'Hakediş İcmal',
            date: '',
          });
        }
      }
    }
  } catch {
    // Mevcut tablolarda erişim/şema hatası olsa bile poz detayını çökertme
  }

  return out;
}

export async function fetchErpContractOptions(projectId: string): Promise<ErpContractOption[]> {
  const { data, error } = await supabase
    .from('erp_contracts')
    .select('id, contract_no, name, subcontractor_name, current_amount')
    .eq('project_id', projectId)
    .order('contract_no', { ascending: true });
  if (error || !data) return [];
  return data as ErpContractOption[];
}

export async function fetchLibraryPositions(): Promise<LibraryPositionOption[]> {
  const { data, error } = await supabase
    .from('position_library')
    .select('id, poz_no, name, main_group, unit, unit_price, unit_cost')
    .eq('is_active', true)
    .order('poz_no', { ascending: true })
    .limit(500);
  if (error || !data) return [];
  return data as LibraryPositionOption[];
}

export async function logBudgetAudit(
  projectId: string,
  entityType: string,
  action: string,
  summary: string,
  entityId?: string | null,
  actorName = 'Proje Müdürü',
  actorRole = 'Yönetici',
  metadata: Record<string, unknown> = {}
) {
  await supabase.from('budget_audit_logs').insert({
    project_id: projectId,
    entity_type: entityType,
    entity_id: entityId ?? null,
    action,
    actor_name: actorName,
    actor_role: actorRole,
    summary,
    metadata,
  });
}

export async function createBudgetVersion(
  projectId: string,
  input: {
    version_no: number;
    version_label: string;
    employer_name: string;
    project_manager: string;
    start_date: string | null;
    end_date: string | null;
    contract_amount: number;
    currency: string;
    status: 'taslak' | 'onay_bekliyor' | 'onaylandi' | 'arsiv';
    notes: string;
  }
): Promise<{ data?: BudgetVersion; error?: string }> {
  // Önceki güncel versiyonları pasife çek
  await supabase.from('budget_versions').update({ is_current: false }).eq('project_id', projectId);

  const { data, error } = await supabase
    .from('budget_versions')
    .insert({
      project_id: projectId,
      ...input,
      is_current: true,
      approved_at: input.status === 'onaylandi' ? new Date().toISOString() : null,
      approved_by: input.status === 'onaylandi' ? input.project_manager || 'Yönetici' : null,
    })
    .select('*')
    .single();

  if (error) return { error: error.message };
  await logBudgetAudit(
    projectId,
    'budget_version',
    'create',
    `${input.version_label} oluşturuldu (${input.status})`,
    (data as BudgetVersion).id
  );
  return { data: data as BudgetVersion };
}

export async function updateBudgetVersionStatus(
  projectId: string,
  versionId: string,
  status: 'taslak' | 'onay_bekliyor' | 'onaylandi' | 'arsiv',
  label: string
): Promise<{ error?: string }> {
  const { error } = await supabase
    .from('budget_versions')
    .update({
      status,
      approved_at: status === 'onaylandi' ? new Date().toISOString() : null,
      approved_by: status === 'onaylandi' ? 'Proje Müdürü' : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', versionId);
  if (error) return { error: error.message };
  await logBudgetAudit(projectId, 'budget_version', 'status_change', `${label} durumu "${status}" olarak güncellendi`, versionId);
  return {};
}

export async function upsertBudgetPosition(
  projectId: string,
  input: Partial<BudgetPosition> & { poz_code: string; poz_name: string },
  editingId?: string
): Promise<{ data?: BudgetPosition; error?: string }> {
  const payload = {
    project_id: projectId,
    budget_version_id: input.budget_version_id ?? null,
    position_library_id: input.position_library_id ?? null,
    poz_code: input.poz_code.trim(),
    poz_name: input.poz_name.trim(),
    work_group: input.work_group || 'Kaba İnşaat',
    unit: input.unit || 'm³',
    is_overhead: Boolean(input.is_overhead),
    overhead_method: input.overhead_method || 'imalat_tutari',
    discovery_qty: Number(input.discovery_qty ?? 0),
    contract_qty: Number(input.contract_qty ?? 0),
    initial_qty: Number(input.initial_qty ?? 0),
    revised_qty: Number(input.revised_qty ?? input.initial_qty ?? 0),
    completed_qty: Number(input.completed_qty ?? 0),
    initial_unit_cost: Number(input.initial_unit_cost ?? 0),
    revised_unit_cost: Number(input.revised_unit_cost ?? input.initial_unit_cost ?? 0),
    remaining_unit_estimate:
      input.remaining_unit_estimate !== null && input.remaining_unit_estimate !== undefined
        ? Number(input.remaining_unit_estimate)
        : null,
    revenue_unit_price: Number(input.revenue_unit_price ?? 0),
    contract_revenue: Number(input.contract_revenue ?? 0),
    notes: input.notes ?? '',
    updated_at: new Date().toISOString(),
  };

  if (editingId) {
    const { data, error } = await supabase
      .from('budget_positions')
      .update(payload)
      .eq('id', editingId)
      .select('*')
      .single();
    if (error) return { error: error.message };
    await logBudgetAudit(projectId, 'budget_position', 'update', `${payload.poz_code} – ${payload.poz_name} güncellendi`, editingId);
    return { data: data as BudgetPosition };
  }

  const { data, error } = await supabase
    .from('budget_positions')
    .insert(payload)
    .select('*')
    .single();
  if (error) return { error: error.message };
  await logBudgetAudit(projectId, 'budget_position', 'create', `${payload.poz_code} – ${payload.poz_name} bütçeye eklendi`, (data as BudgetPosition).id);
  return { data: data as BudgetPosition };
}

export async function deleteBudgetPosition(projectId: string, pos: BudgetPosition): Promise<{ error?: string }> {
  const { error } = await supabase.from('budget_positions').delete().eq('id', pos.id);
  if (error) return { error: error.message };
  await logBudgetAudit(projectId, 'budget_position', 'delete', `${pos.poz_code} – ${pos.poz_name} silindi`, pos.id);
  return {};
}

export async function saveAnalysisComponent(
  projectId: string,
  budgetPositionId: string,
  input: {
    component_type: AnalysisComponentType;
    component_name: string;
    unit: string;
    budget_unit_cost: number;
    actual_unit_cost: number;
    supplier_name?: string;
    notes?: string;
  },
  editingId?: string
): Promise<{ error?: string }> {
  const payload = {
    project_id: projectId,
    budget_position_id: budgetPositionId,
    component_type: input.component_type,
    component_name: input.component_name.trim(),
    unit: input.unit.trim() || 'adet',
    budget_unit_cost: Number(input.budget_unit_cost || 0),
    actual_unit_cost: Number(input.actual_unit_cost || 0),
    supplier_name: input.supplier_name?.trim() || '',
    notes: input.notes?.trim() || '',
    is_current: true,
  };

  if (editingId) {
    const { error } = await supabase.from('budget_position_analysis').update(payload).eq('id', editingId);
    if (error) return { error: error.message };
  } else {
    const { error } = await supabase.from('budget_position_analysis').insert(payload);
    if (error) return { error: error.message };
  }

  await logBudgetAudit(
    projectId,
    'position_analysis',
    editingId ? 'update' : 'create',
    `Fiyat analizi bileşeni kaydedildi: ${payload.component_name}`,
    budgetPositionId
  );
  return {};
}

export async function deleteAnalysisComponent(id: string): Promise<{ error?: string }> {
  const { error } = await supabase.from('budget_position_analysis').delete().eq('id', id);
  return error ? { error: error.message } : {};
}

export async function createCostEntry(
  projectId: string,
  input: {
    budget_position_id: string;
    company_name?: string;
    contract_id?: string | null;
    block_id?: string | null;
    cost_type?: string;
    source_record_id?: string | null;
    source_module: SourceModule;
    financial_stage: FinancialStage;
    document_no: string;
    party_name: string;
    description: string;
    quantity: number;
    unit: string;
    unit_price: number;
    amount: number;
    over_budget_rate?: number;
    block_name?: string;
    floor_name?: string;
    area_name?: string;
    entry_date: string;
    approval_status: 'taslak' | 'onay_bekliyor' | 'onaylandi' | 'reddedildi';
    notes?: string;
  }
): Promise<{ data?: BudgetCostEntry; error?: string }> {
  const recognized = shouldRecognizeCost(input.source_module, input.financial_stage);
  const { data, error } = await supabase
    .from('budget_cost_entries')
    .insert({
      project_id: projectId,
      budget_position_id: input.budget_position_id,
      source_module: input.source_module,
      financial_stage: input.financial_stage,
      is_cost_recognized: recognized,
      company_name: input.company_name?.trim() || '',
      contract_id: input.contract_id || null,
      block_id: input.block_id || null,
      cost_type: input.cost_type || 'dogrudan',
      source_record_id: input.source_record_id || null,
      document_no: input.document_no.trim(),
      party_name: input.party_name.trim(),
      description: input.description.trim(),
      quantity: Number(input.quantity || 0),
      unit: input.unit.trim(),
      unit_price: Number(input.unit_price || 0),
      amount: Number(input.amount || 0),
      over_budget_rate: Number(input.over_budget_rate || 0),
      block_name: input.block_name?.trim() || '',
      floor_name: input.floor_name?.trim() || '',
      area_name: input.area_name?.trim() || '',
      entry_date: input.entry_date || new Date().toISOString().slice(0, 10),
      approval_status: input.approval_status,
      notes: input.notes?.trim() || '',
    })
    .select('*')
    .single();

  if (error) return { error: error.message };
  await logBudgetAudit(
    projectId,
    'cost_entry',
    'create',
    `${SOURCE_MODULE_LABELS[input.source_module]} · ${FINANCIAL_STAGE_LABELS[input.financial_stage]}: ${input.description} (${input.amount.toLocaleString('tr-TR')} ₺)`,
    (data as BudgetCostEntry).id
  );
  return { data: data as BudgetCostEntry };
}

export async function deleteCostEntry(projectId: string, entry: BudgetCostEntry): Promise<{ error?: string }> {
  const { error } = await supabase.from('budget_cost_entries').delete().eq('id', entry.id);
  if (error) return { error: error.message };
  await logBudgetAudit(projectId, 'cost_entry', 'delete', `Hareket silindi: ${entry.description}`, entry.id);
  return {};
}

export async function createBudgetRevision(
  projectId: string,
  pos: BudgetPosition,
  input: {
    revision_type: 'miktar' | 'fiyat' | 'miktar_ve_fiyat' | 'yeni_poz' | 'kapsam_disi';
    new_qty: number;
    new_unit_cost: number;
    reason: string;
    requested_by: string;
    nextRevisionNo: number;
  }
): Promise<{ error?: string }> {
  const oldQty = Number(pos.revised_qty || pos.initial_qty || 0);
  const oldUnitCost = Number(pos.revised_unit_cost || pos.initial_unit_cost || 0);
  const delta = input.new_qty * input.new_unit_cost - oldQty * oldUnitCost;

  const { data, error } = await supabase
    .from('budget_revisions')
    .insert({
      project_id: projectId,
      budget_position_id: pos.id,
      revision_no: input.nextRevisionNo,
      revision_type: input.revision_type,
      old_qty: oldQty,
      new_qty: input.new_qty,
      old_unit_cost: oldUnitCost,
      new_unit_cost: input.new_unit_cost,
      delta_amount: delta,
      reason: input.reason.trim(),
      status: 'onay_bekliyor',
      requested_by: input.requested_by.trim() || 'Maliyet Uzmanı',
    })
    .select('id')
    .single();

  if (error) return { error: error.message };
  await logBudgetAudit(
    projectId,
    'budget_revision',
    'request',
    `${pos.poz_code} için Rev.${input.nextRevisionNo} talebi açıldı (Fark: ${delta.toLocaleString('tr-TR')} ₺)`,
    data?.id
  );
  return {};
}

export async function decideBudgetRevision(
  projectId: string,
  rev: BudgetRevision,
  approve: boolean,
  posCode: string
): Promise<{ error?: string }> {
  const newStatus = approve ? 'onaylandi' : 'reddedildi';
  const { error } = await supabase
    .from('budget_revisions')
    .update({
      status: newStatus,
      approved_by: 'Proje Müdürü',
      approved_at: new Date().toISOString(),
    })
    .eq('id', rev.id);
  if (error) return { error: error.message };

  if (approve) {
    await supabase
      .from('budget_positions')
      .update({
        revised_qty: rev.new_qty,
        revised_unit_cost: rev.new_unit_cost,
        updated_at: new Date().toISOString(),
      })
      .eq('id', rev.budget_position_id);
  }

  await logBudgetAudit(
    projectId,
    'budget_revision',
    approve ? 'approve' : 'reject',
    `${posCode} Rev.${rev.revision_no} ${approve ? 'onaylandı ve revize bütçeye işlendi' : 'reddedildi'}`,
    rev.id
  );
  return {};
}

export async function saveOverheadAllocations(
  projectId: string,
  overheadPositionId: string,
  method: OverheadAllocationMethod,
  shares: { positionId: string; sharePercent: number; allocatedAmount: number }[]
): Promise<{ error?: string }> {
  await supabase
    .from('budget_overhead_allocations')
    .delete()
    .eq('overhead_position_id', overheadPositionId);

  if (shares.length === 0) return {};
  const rows = shares.map((s) => ({
    project_id: projectId,
    overhead_position_id: overheadPositionId,
    target_position_id: s.positionId,
    allocation_method: method,
    share_percent: s.sharePercent,
    allocated_amount: s.allocatedAmount,
  }));

  const { error } = await supabase.from('budget_overhead_allocations').insert(rows);
  if (error) return { error: error.message };
  await logBudgetAudit(
    projectId,
    'overhead_allocation',
    'distribute',
    `Genel gider dağıtımı uygulandı (${method}, ${shares.length} poza)`,
    overheadPositionId
  );
  return {};
}

/**
 * Mevcut Hakediş İcmal pozlarını otomatik olarak Bütçe modülüne çeker (çift kayıt oluşturmadan).
 */
export async function syncFromHakedisIcmal(
  projectId: string,
  existingPozCodes: Set<string>,
  budgetVersionId: string | null
): Promise<{ imported: number; error?: string }> {
  const { data, error } = await supabase
    .from('hakedis_icmal_items')
    .select('*')
    .eq('project_id', projectId)
    .order('row_no', { ascending: true });

  if (error) return { imported: 0, error: error.message };
  if (!data || data.length === 0) return { imported: 0 };

  const toInsert = data
    .filter((item) => {
      const code = (item.contract_code || `HK.${String(item.row_no).padStart(3, '0')}`).trim();
      return !existingPozCodes.has(code);
    })
    .map((item, idx) => {
      const code = (item.contract_code || `HK.${String(item.row_no).padStart(3, '0')}`).trim();
      const qty = Number(item.discovery_qty || 0);
      const price = Number(item.unit_price || 0);
      return {
        project_id: projectId,
        budget_version_id: budgetVersionId,
        poz_code: code,
        poz_name: item.description || `Hakediş Pozu ${code}`,
        work_group: item.section || 'Kaba İnşaat',
        unit: item.unit || 'm²',
        discovery_qty: qty,
        contract_qty: qty,
        initial_qty: qty,
        revised_qty: qty,
        initial_unit_cost: Number((price * 0.85).toFixed(2)),
        revised_unit_cost: Number((price * 0.85).toFixed(2)),
        revenue_unit_price: price,
        contract_revenue: qty * price,
        sort_order: idx + 1,
      };
    });

  if (toInsert.length === 0) return { imported: 0 };
  const { error: insErr } = await supabase.from('budget_positions').insert(toInsert);
  if (insErr) return { imported: 0, error: insErr.message };

  await logBudgetAudit(
    projectId,
    'sync_hakedis',
    'import',
    `Hakediş icmalinden ${toInsert.length} poz bütçeye aktarıldı`
  );
  return { imported: toInsert.length };
}

/**
 * Poz bazlı bütçe ve maliyet raporunu Excel (.xlsx) olarak dışa aktarır.
 */
export function exportBudgetToExcel(
  projectName: string,
  metrics: ComputedPozMetrics[],
  entries: BudgetCostEntry[]
) {
  const posRows = metrics.map((m) => ({
    'Poz Kodu': m.position.poz_code,
    'Poz Adı': m.position.poz_name,
    'İş Grubu': m.position.work_group,
    'Birim': m.position.unit,
    'Tür': m.position.is_overhead ? 'Genel Gider' : 'İmalat Pozu',
    'Keşif Miktarı': m.position.discovery_qty,
    'Sözleşme Miktarı': m.position.contract_qty,
    'İlk Miktar': m.position.initial_qty,
    'Revize Miktar': m.position.revised_qty,
    'Gerçekleşen Miktar': m.completedQty,
    'Kalan Miktar': m.remainingQty,
    'Bütçe Birim Maliyet (₺)': m.budgetUnitCost,
    'Gerçek Birim Maliyet (₺)': Number(m.actualUnitCost.toFixed(2)),
    'İlk Bütçe (₺)': m.initialBudget,
    'Revize Bütçe (₺)': m.revisedBudget,
    'Gerçekleşen Maliyet (₺)': m.actualCost,
    'Taahhüt (₺)': m.committedAmount,
    'Fatura (₺)': m.invoicedAmount,
    'Ödeme (₺)': m.paidAmount,
    'Kalan İş Tahmini (₺)': m.remainingWorkEstimate,
    'Tahmini Bitiş (EAC) (₺)': m.estimateAtCompletion,
    'Sapma (₺)': m.budgetVariance,
    'Sapma (%)': Number(m.budgetVariancePct.toFixed(2)),
    'Beklenen Gelir (₺)': m.expectedRevenue,
    'Tahmini Kâr (₺)': m.estimatedProfit ?? '',
    'Kâr Marjı (%)': m.profitMarginPct !== null ? Number(m.profitMarginPct.toFixed(2)) : '',
  }));

  const posMap = new Map(metrics.map((m) => [m.position.id, `${m.position.poz_code} – ${m.position.poz_name}`]));
  const entryRows = entries.map((e) => ({
    'Tarih': e.entry_date,
    'Poz': posMap.get(e.budget_position_id) ?? e.budget_position_id,
    'Kaynak Modül': SOURCE_MODULE_LABELS[e.source_module],
    'Finansal Durum': FINANCIAL_STAGE_LABELS[e.financial_stage],
    'Maliyete Dahil': e.is_cost_recognized ? 'Evet' : 'Hayır (Ayrı İzlenir)',
    'Belge No': e.document_no,
    'Firma / Cari': e.party_name,
    'Açıklama': e.description,
    'Miktar': e.quantity,
    'Birim': e.unit,
    'Birim Fiyat (₺)': e.unit_price,
    'Tutar (₺)': e.amount,
    'Onay Durumu': e.approval_status,
  }));

  const wb = XLSX.utils.book_new();
  const wsPos = XLSX.utils.json_to_sheet(posRows);
  const wsEnt = XLSX.utils.json_to_sheet(entryRows);
  XLSX.utils.book_append_sheet(wb, wsPos, 'Poz Bazlı Bütçe');
  XLSX.utils.book_append_sheet(wb, wsEnt, 'Maliyet Hareketleri');

  const safeName = (projectName || 'RAUMOPS').replace(/[^a-zA-Z0-9_-ğüşıöçĞÜŞİÖÇ ]/g, '').trim();
  XLSX.writeFile(wb, `${safeName}_Butce_Maliyet_Raporu.xlsx`);
}
