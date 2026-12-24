import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth } from '@/lib/serverGuard';
import { normalizePozCode, normalizeUnitStrict } from '@/lib/normalize';
import {
  computePositionAnalysis,
  validateCustomPozInput,
  type AnalysisLineInput,
  type CustomPozInput,
} from '@/lib/pozCustomAndAnalysis';

export async function GET(req: Request) {
  const auth = await requireServerAuth(req, {
    resource: 'position',
    action: 'view',
    entityType: 'custom_positions',
  });
  if (!auth.ok) return auth.response;

  let q = auth.adminClient
    .from('position_library')
    .select('*')
    .eq('classification', 'ozel')
    .eq('is_archived', false)
    .order('created_at', { ascending: false })
    .limit(200);
  if (auth.companyId) q = q.eq('company_id', auth.companyId);

  const { data, error } = await q;
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, items: data ?? [] });
}

export async function POST(req: Request) {
  const auth = await requireServerAuth(req, {
    resource: 'position',
    action: 'create',
    entityType: 'custom_positions',
  });
  if (!auth.ok) return auth.response;

  const body = (await req.json()) as CustomPozInput & {
    analysis_items?: AnalysisLineInput[];
    overhead_rate?: number;
    profit_rate?: number;
  };

  let computedPrice = Number(body.unit_price || 0);
  let analysisSummary: ReturnType<typeof computePositionAnalysis> | null = null;
  if (body.price_method === 'detayli_analiz' && Array.isArray(body.analysis_items) && body.analysis_items.length > 0) {
    analysisSummary = computePositionAnalysis(
      body.analysis_items,
      Number(body.overhead_rate ?? 10),
      Number(body.profit_rate ?? 15)
    );
    computedPrice = analysisSummary.calculatedUnitPrice;
  }

  const fieldErrors = validateCustomPozInput({ ...body, unit_price: computedPrice });
  if (Object.keys(fieldErrors).length > 0) {
    const first = Object.values(fieldErrors)[0];
    return NextResponse.json({ ok: false, error: first.error, fieldErrors }, { status: 400 });
  }

  const { normalized: normCode } = normalizePozCode(body.poz_no);
  const normUnit = normalizeUnitStrict(body.unit);
  const year = Number((body.price_date || '').slice(0, 4)) || new Date().getFullYear();

  const row = {
    company_id: auth.companyId,
    poz_no: body.poz_no.trim().toUpperCase(),
    normalize_kod: normCode,
    name: body.name.trim(),
    main_group: body.main_group || 'İnşaat',
    unit: normUnit,
    poz_type: 'ozel',
    classification: 'ozel',
    source_institution: 'Şirket Özel',
    source_year: year,
    unit_price: computedPrice,
    unit_cost: analysisSummary?.directCost ?? computedPrice,
    technical_spec: body.technical_spec.trim(),
    price_method: body.price_method || 'manuel',
    price_date: body.price_date,
    is_vat_included: Boolean(body.is_vat_included),
    status: 'aktif',
    created_by: auth.email,
  };

  const { data, error } = await auth.adminClient.from('position_library').insert(row).select().single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

  await recordAuditLog(auth.adminClient, {
    company_id: auth.companyId,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'position_library',
    entity_id: data.id,
    action: 'position:create',
    outcome: 'allowed',
    after_data: { poz_no: row.poz_no, unit_price: row.unit_price, price_method: row.price_method },
  });

  return NextResponse.json({ ok: true, item: data, analysis: analysisSummary }, { status: 201 });
}
