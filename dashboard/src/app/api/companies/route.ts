import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth } from '@/lib/serverGuard';
import { validateTurkishTaxId } from '@/lib/masterCards';

export async function GET(req: Request) {
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'view',
    entityType: 'companies',
  });
  if (!auth.ok) return auth.response;

  let query = auth.adminClient.from('companies').select('*').order('created_at', { ascending: true });
  if (auth.companyId) query = query.eq('id', auth.companyId);

  const { data, error } = await query;
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, items: data ?? [] });
}

export async function POST(req: Request) {
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'create',
    entityType: 'companies',
  });
  if (!auth.ok) return auth.response;

  const body = (await req.json()) as {
    code?: string;
    name?: string;
    tax_no?: string;
    tax_office?: string;
    default_currency?: 'TRY' | 'USD' | 'EUR';
    phone?: string;
    email?: string;
    address?: string;
  };

  if (!body.code?.trim() || !body.name?.trim()) {
    return NextResponse.json({ ok: false, error: 'Firma kodu ve unvanı zorunludur.' }, { status: 400 });
  }
  const taxCheck = validateTurkishTaxId(body.tax_no || '');
  if (!taxCheck.valid) {
    return NextResponse.json({ ok: false, error: taxCheck.error }, { status: 400 });
  }

  const row = {
    code: body.code.trim().toUpperCase(),
    name: body.name.trim(),
    tax_no: (body.tax_no || '').replace(/\s+/g, ''),
    tax_office: (body.tax_office || '').trim(),
    default_currency: body.default_currency || 'TRY',
    phone: (body.phone || '').trim(),
    email: (body.email || '').trim(),
    address: (body.address || '').trim(),
  };

  const { data, error } = await auth.adminClient.from('companies').insert(row).select().single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

  await recordAuditLog(auth.adminClient, {
    company_id: data.id,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'companies',
    entity_id: data.id,
    action: 'project_party:create',
    outcome: 'allowed',
    after_data: row,
  });

  return NextResponse.json({ ok: true, item: data }, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'update',
    entityType: 'companies',
  });
  if (!auth.ok) return auth.response;

  const body = (await req.json()) as {
    id?: string;
    name?: string;
    tax_no?: string;
    tax_office?: string;
    default_currency?: 'TRY' | 'USD' | 'EUR';
    phone?: string;
    email?: string;
    address?: string;
  };

  if (!body.id) return NextResponse.json({ ok: false, error: 'Firma ID zorunludur.' }, { status: 400 });
  const taxCheck = validateTurkishTaxId(body.tax_no || '');
  if (!taxCheck.valid) return NextResponse.json({ ok: false, error: taxCheck.error }, { status: 400 });

  const patch = {
    name: body.name?.trim(),
    tax_no: body.tax_no !== undefined ? body.tax_no.replace(/\s+/g, '') : undefined,
    tax_office: body.tax_office?.trim(),
    default_currency: body.default_currency,
    phone: body.phone?.trim(),
    email: body.email?.trim(),
    address: body.address?.trim(),
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await auth.adminClient
    .from('companies')
    .update(patch)
    .eq('id', body.id)
    .select()
    .single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

  await recordAuditLog(auth.adminClient, {
    company_id: body.id,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'companies',
    entity_id: body.id,
    action: 'project_party:update',
    outcome: 'allowed',
    after_data: patch,
  });

  return NextResponse.json({ ok: true, item: data });
}
