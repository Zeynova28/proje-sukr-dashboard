import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth, resolveSafeCompanyId } from '@/lib/serverGuard';
import {
  canEditMetrajRow,
  computeMetrajLineQty,
  type MeasurementType,
  type MetrajApprovalStatus,
} from '@/lib/metrajAtasmanEngine';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const contractId = url.searchParams.get('contractId');
  const auth = await requireServerAuth(req, {
    resource: 'metraj',
    action: 'view',
    entityType: 'hakedis_metraj_rows',
    entityId: contractId || 'list',
  });
  if (!auth.ok) return auth.response;

  let q = auth.adminClient
    .from('hakedis_metraj_rows')
    .select('*')
    .eq('is_cancelled', false)
    .order('created_at', { ascending: false })
    .limit(500);

  if (auth.companyId) q = q.eq('company_id', auth.companyId);
  if (contractId) q = q.eq('contract_id', contractId);

  const { data, error } = await q;
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, items: data ?? [] });
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    project_id?: string;
    contract_id?: string;
    contract_position_id?: string;
    space_id?: string;
    atasman_id?: string | null;
    measurement_line_key?: string;
    measurement_type?: MeasurementType;
    description?: string;
    adet?: number;
    benzer?: number;
    width?: number;
    length?: number;
    height?: number;
    manual_qty?: number | null;
    is_deduction?: boolean;
    unit?: string;
  };

  const auth = await requireServerAuth(req, {
    resource: 'metraj',
    action: 'create',
    targetProjectId: body.project_id ?? null,
    entityType: 'hakedis_metraj_rows',
  });
  if (!auth.ok) return auth.response;

  if (!body.project_id || !body.contract_id || !body.contract_position_id || !body.space_id || !body.measurement_line_key?.trim()) {
    return NextResponse.json(
      { ok: false, error: 'Proje, sözleşme, sözleşme pozu, mahal ve ölçü satırı anahtarı zorunludur.' },
      { status: 400 }
    );
  }

  const computed_qty = computeMetrajLineQty({
    measurement_type: body.measurement_type || 'alan',
    adet: Number(body.adet ?? 1),
    benzer: Number(body.benzer ?? 1),
    width: Number(body.width ?? 1),
    length: Number(body.length ?? 1),
    height: Number(body.height ?? 1),
    manual_qty: body.manual_qty ?? null,
    is_deduction: Boolean(body.is_deduction),
  });

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);
  const row = {
    company_id: companyId,
    project_id: body.project_id,
    contract_id: body.contract_id,
    contract_position_id: body.contract_position_id,
    space_id: body.space_id,
    atasman_id: body.atasman_id || null,
    measurement_line_key: body.measurement_line_key.trim().toUpperCase(),
    measurement_type: body.measurement_type || 'alan',
    sheet_no: '01',
    description: (body.description || '').trim(),
    adet: Number(body.adet ?? 1),
    benzer: Number(body.benzer ?? 1),
    width: Number(body.width ?? 1),
    length: Number(body.length ?? 1),
    height: Number(body.height ?? 1),
    manual_qty: body.manual_qty ?? null,
    is_deduction: Boolean(body.is_deduction),
    computed_qty,
    unit: body.unit || 'm²',
    approval_status: 'taslak' as MetrajApprovalStatus,
    prepared_by: auth.email,
  };

  const { data, error } = await auth.adminClient.from('hakedis_metraj_rows').insert(row).select().single();
  if (error) {
    const status = error.code === '23505' ? 409 : 400;
    const msg = error.code === '23505'
      ? 'Mükerrer metraj satırı: Aynı poz + mahal + ölçü satırı zaten kayıtlı.'
      : error.message;
    return NextResponse.json({ ok: false, error: msg }, { status });
  }

  await recordAuditLog(auth.adminClient, {
    company_id: auth.companyId,
    project_id: body.project_id,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'hakedis_metraj_rows',
    entity_id: data.id,
    action: 'metraj:create',
    outcome: 'allowed',
    after_data: { measurement_line_key: row.measurement_line_key, computed_qty },
  });

  return NextResponse.json({ ok: true, item: data }, { status: 201 });
}

export async function PATCH(req: Request) {
  const body = (await req.json()) as {
    id?: string;
    approval_status?: MetrajApprovalStatus;
    is_cancelled?: boolean;
    reason?: string;
  };
  const action =
    body.approval_status === 'onaylandi'
      ? 'approve'
      : body.is_cancelled
      ? 'cancel'
      : 'update';

  const auth = await requireServerAuth(req, {
    resource: 'metraj',
    action,
    entityType: 'hakedis_metraj_rows',
    entityId: body.id || 'unknown',
  });
  if (!auth.ok) return auth.response;

  if (!body.id) return NextResponse.json({ ok: false, error: 'Metraj ID zorunludur.' }, { status: 400 });

  const { data: existing } = await auth.adminClient
    .from('hakedis_metraj_rows')
    .select('*')
    .eq('id', body.id)
    .maybeSingle();

  if (!existing) return NextResponse.json({ ok: false, error: 'Metraj satırı bulunamadı.' }, { status: 404 });
  if (auth.companyId && existing.company_id && existing.company_id !== auth.companyId) {
    return NextResponse.json({ ok: false, error: 'Farklı şirket kaydına erişim engellendi.' }, { status: 403 });
  }

  if (!body.approval_status && !canEditMetrajRow(existing)) {
    return NextResponse.json(
      { ok: false, error: 'Onaylı veya yeşil deftere kilitlenmiş metraj satırı değiştirilemez.' },
      { status: 400 }
    );
  }

  const patch: Record<string, unknown> = {};
  if (body.approval_status) patch.approval_status = body.approval_status;
  if (body.approval_status === 'onaylandi') patch.approved_by = auth.email;
  if (body.is_cancelled) patch.is_cancelled = true;

  const { data, error } = await auth.adminClient
    .from('hakedis_metraj_rows')
    .update(patch)
    .eq('id', body.id)
    .select()
    .single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

  await recordAuditLog(auth.adminClient, {
    company_id: auth.companyId,
    project_id: existing.project_id ?? null,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'hakedis_metraj_rows',
    entity_id: data.id,
    action: `metraj:${action}`,
    outcome: 'allowed',
    before_data: { approval_status: existing.approval_status, is_cancelled: existing.is_cancelled },
    after_data: patch,
    reason: body.reason || undefined,
  });

  return NextResponse.json({ ok: true, item: data });
}
