import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth, resolveSafeCompanyId } from '@/lib/serverGuard';
import {
  computeContractPositionTotals,
  evaluateSubcontractorVsEmployerQty,
  redactEmployerPricesForRole,
  type ContractPositionRow,
} from '@/lib/contractPositionsEngine';
import { roundMoney, roundQty } from '@/lib/sozlesmePozCalc';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const contractId = url.searchParams.get('contractId');
  const auth = await requireServerAuth(req, {
    resource: 'contract',
    action: 'view',
    entityType: 'contract_positions',
    entityId: contractId || 'list',
  });
  if (!auth.ok) return auth.response;

  let q = auth.adminClient
    .from('contract_positions')
    .select('*')
    .eq('is_cancelled', false)
    .order('row_no', { ascending: true });

  if (auth.companyId) q = q.eq('company_id', auth.companyId);
  if (contractId) q = q.eq('contract_id', contractId);

  const { data, error } = await q;
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  const rawItems = (data ?? []) as ContractPositionRow[];
  const items = redactEmployerPricesForRole(auth.role, rawItems);
  return NextResponse.json({
    ok: true,
    items,
    summary: computeContractPositionTotals(items),
  });
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    contract_id?: string;
    project_id?: string;
    poz_no?: string;
    name?: string;
    unit?: string;
    contract_qty?: number;
    unit_price?: number;
    position_origin?: ContractPositionRow['position_origin'];
    parent_employer_position_id?: string | null;
    overrun_limit_pct?: number;
  };

  const auth = await requireServerAuth(req, {
    resource: 'contract',
    action: 'create',
    targetProjectId: body.project_id ?? null,
    entityType: 'contract_positions',
  });
  if (!auth.ok) return auth.response;

  if (!body.contract_id || !body.project_id || !body.poz_no?.trim() || !body.name?.trim()) {
    return NextResponse.json({ ok: false, error: 'Sözleşme, proje, poz no ve açıklama zorunludur.' }, { status: 400 });
  }

  const qty = roundQty(Number(body.contract_qty || 0));
  const up = roundQty(Number(body.unit_price || 0));
  const total = roundMoney(qty * up);

  // Taşeron → İşveren poz miktar aşımı uyarısı (varsa)
  let employerWarning: string | undefined;
  if (body.parent_employer_position_id) {
    const [{ data: emp }, { data: subs }] = await Promise.all([
      auth.adminClient
        .from('contract_positions')
        .select('poz_no, contract_qty')
        .eq('id', body.parent_employer_position_id)
        .maybeSingle(),
      auth.adminClient
        .from('contract_positions')
        .select('contract_qty, prev_approved_qty, curr_approved_qty')
        .eq('parent_employer_position_id', body.parent_employer_position_id)
        .eq('is_cancelled', false),
    ]);
    if (emp) {
      const linked = [
        ...(subs ?? []).map((s) => ({
          contract_no: '',
          contract_qty: Number(s.contract_qty || 0),
          cumulative_qty: Number(s.prev_approved_qty || 0) + Number(s.curr_approved_qty || 0),
        })),
        { contract_no: 'YENI', contract_qty: qty, cumulative_qty: 0 },
      ];
      employerWarning = evaluateSubcontractorVsEmployerQty({
        employerPozNo: emp.poz_no,
        employerContractQty: Number(emp.contract_qty || 0),
        linkedSubPositions: linked,
      }).warning;
    }
  }

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);
  const row = {
    company_id: companyId,
    contract_id: body.contract_id,
    project_id: body.project_id,
    poz_no: body.poz_no.trim().toUpperCase(),
    name: body.name.trim(),
    unit: body.unit?.trim() || 'm²',
    contract_qty: qty,
    unit_price: up,
    total_amount: total,
    position_origin: body.position_origin || 'sozlesme',
    parent_employer_position_id: body.parent_employer_position_id || null,
    overrun_limit_pct: Number(body.overrun_limit_pct || 0),
  };

  const { data, error } = await auth.adminClient.from('contract_positions').insert(row).select().single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

  await recordAuditLog(auth.adminClient, {
    company_id: auth.companyId,
    project_id: body.project_id,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'contract_positions',
    entity_id: data.id,
    action: 'contract:create_position',
    outcome: 'allowed',
    after_data: row,
  });

  return NextResponse.json({ ok: true, item: data, warning: employerWarning }, { status: 201 });
}

export async function PATCH(req: Request) {
  const body = (await req.json()) as {
    id?: string;
    poz_no?: string;
    name?: string;
    unit?: string;
    contract_qty?: number;
    unit_price?: number;
    is_cancelled?: boolean;
  };
  const auth = await requireServerAuth(req, {
    resource: 'contract',
    action: body.is_cancelled ? 'cancel' : 'update',
    entityType: 'contract_positions',
    entityId: body.id || 'unknown',
  });
  if (!auth.ok) return auth.response;
  if (!body.id) return NextResponse.json({ ok: false, error: 'Poz ID zorunludur.' }, { status: 400 });

  const { data: existing } = await auth.adminClient.from('contract_positions').select('*').eq('id', body.id).maybeSingle();
  if (!existing) return NextResponse.json({ ok: false, error: 'Poz bulunamadı.' }, { status: 404 });

  const qty = body.contract_qty !== undefined ? roundQty(Number(body.contract_qty)) : Number(existing.contract_qty || 0);
  const up = body.unit_price !== undefined ? roundQty(Number(body.unit_price)) : Number(existing.unit_price || 0);
  const patch: Record<string, unknown> = {
    contract_qty: qty,
    unit_price: up,
    total_amount: roundMoney(qty * up),
  };
  if (body.poz_no !== undefined) patch.poz_no = body.poz_no.trim().toUpperCase();
  if (body.name !== undefined) patch.name = body.name.trim();
  if (body.unit !== undefined) patch.unit = body.unit.trim();
  if (body.is_cancelled !== undefined) patch.is_cancelled = Boolean(body.is_cancelled);

  const { data, error } = await auth.adminClient.from('contract_positions').update(patch).eq('id', body.id).select().single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, item: data });
}
