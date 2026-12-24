import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth } from '@/lib/serverGuard';
import { validatePartyInput, type PartyInput } from '@/lib/masterCards';

export async function GET(req: Request) {
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'view',
    entityType: 'parties',
  });
  if (!auth.ok) return auth.response;

  let query = auth.adminClient
    .from('parties')
    .select('*')
    .eq('is_cancelled', false)
    .order('name', { ascending: true });

  if (auth.companyId) query = query.eq('company_id', auth.companyId);
  if (auth.ownOnly && auth.partyId) query = query.eq('id', auth.partyId);

  const { data, error } = await query;
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, items: data ?? [] });
}

export async function POST(req: Request) {
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action: 'create',
    entityType: 'parties',
  });
  if (!auth.ok) return auth.response;

  const body = (await req.json()) as PartyInput;
  const errors = validatePartyInput(body);
  if (Object.keys(errors).length > 0) {
    const first = Object.values(errors)[0];
    return NextResponse.json({ ok: false, error: first.error, fieldErrors: errors }, { status: 400 });
  }

  const row = {
    company_id: auth.companyId,
    party_code: body.party_code.trim().toUpperCase(),
    party_type: body.party_type || 'tedarikci',
    name: body.name.trim(),
    tax_no: (body.tax_no || '').replace(/\s+/g, ''),
    tax_office: (body.tax_office || '').trim(),
    buyer_tax_category: body.buyer_tax_category || 'kdv_mukellefi',
    iban: (body.iban || '').replace(/\s+/g, '').toUpperCase(),
    email: (body.email || '').trim(),
    payment_term_days: Number(body.payment_term_days ?? 30),
    created_by: auth.email,
  };

  const { data, error } = await auth.adminClient.from('parties').insert(row).select().single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

  await recordAuditLog(auth.adminClient, {
    company_id: auth.companyId,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'parties',
    entity_id: data.id,
    action: 'project_party:create',
    outcome: 'allowed',
    after_data: row,
  });

  return NextResponse.json({ ok: true, item: data }, { status: 201 });
}

export async function PATCH(req: Request) {
  const body = (await req.json()) as Partial<PartyInput> & {
    id?: string;
    is_cancelled?: boolean;
    cancel_reason?: string;
  };
  const action = body.is_cancelled ? 'cancel' : 'update';
  const auth = await requireServerAuth(req, {
    resource: 'project_party',
    action,
    entityType: 'parties',
    entityId: body.id || 'unknown',
  });
  if (!auth.ok) return auth.response;

  if (!body.id) return NextResponse.json({ ok: false, error: 'Cari ID zorunludur.' }, { status: 400 });

  if (body.is_cancelled) {
    const reason = (body.cancel_reason || '').trim();
    if (reason.length < 3) {
      return NextResponse.json(
        { ok: false, error: 'Cari iptalinde en az 3 karakterli gerekçe zorunludur.' },
        { status: 400 }
      );
    }
    const { data, error } = await auth.adminClient
      .from('parties')
      .update({ is_cancelled: true, is_active: false, cancel_reason: reason, updated_at: new Date().toISOString() })
      .eq('id', body.id)
      .select()
      .single();
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

    await recordAuditLog(auth.adminClient, {
      company_id: auth.companyId,
      actor_id: auth.userId,
      actor_email: auth.email,
      actor_role: auth.role,
      entity_type: 'parties',
      entity_id: body.id,
      action: 'project_party:cancel',
      outcome: 'allowed',
      reason,
    });
    return NextResponse.json({ ok: true, item: data });
  }

  const { data, error } = await auth.adminClient
    .from('parties')
    .update({
      name: body.name?.trim(),
      tax_no: body.tax_no !== undefined ? body.tax_no.replace(/\s+/g, '') : undefined,
      tax_office: body.tax_office?.trim(),
      buyer_tax_category: body.buyer_tax_category,
      iban: body.iban !== undefined ? body.iban.replace(/\s+/g, '').toUpperCase() : undefined,
      email: body.email?.trim(),
      payment_term_days: body.payment_term_days,
      updated_at: new Date().toISOString(),
    })
    .eq('id', body.id)
    .select()
    .single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

  await recordAuditLog(auth.adminClient, {
    company_id: auth.companyId,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'parties',
    entity_id: body.id,
    action: 'project_party:update',
    outcome: 'allowed',
    after_data: body,
  });

  return NextResponse.json({ ok: true, item: data });
}
