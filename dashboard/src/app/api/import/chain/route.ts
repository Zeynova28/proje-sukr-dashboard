// ============================================================================
// RAUMOPS ERP — IMPORT STAGING, DRY-RUN DOĞRULAMA & ONAYLI AKTARIM API
// Yalnızca BOQ_IMPORT | OPENING_IMPORT | ACCOUNTING_STATEMENT kapsamlarına açık.
// Onaylı/kilitli dönemlere dışarıdan import engellenir; her commit audit_logs'a düşer.
// ============================================================================

import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { recordAuditLog, requireServerAuth, resolveSafeCompanyId } from '@/lib/serverGuard';
import {
  validateImportBatch,
  type ImportScope,
  type ImportStagingInputRow,
} from '@/lib/siteChainEngine';

const ALLOWED_SCOPES = new Set<ImportScope>(['BOQ_IMPORT', 'OPENING_IMPORT', 'ACCOUNTING_STATEMENT']);

export async function POST(req: Request) {
  const body = (await req.json()) as {
    action?: 'dry_run' | 'commit';
    project_id?: string;
    contract_id?: string;
    import_scope?: ImportScope;
    target_period_no?: number | null;
    file_name?: string;
    file_sha256?: string;
    rows?: ImportStagingInputRow[];
  };

  const auth = await requireServerAuth(req, {
    resource: 'position',
    action: 'create',
    targetProjectId: body.project_id ?? null,
    entityType: 'erp_import_batches',
    entityId: body.contract_id || 'import',
  });
  if (!auth.ok) return auth.response;

  const scope = body.import_scope;
  if (!scope || !ALLOWED_SCOPES.has(scope)) {
    return NextResponse.json(
      { ok: false, error: 'Geçersiz import kapsamı. Yalnızca BOQ_IMPORT, OPENING_IMPORT veya ACCOUNTING_STATEMENT kabul edilir.' },
      { status: 400 }
    );
  }

  const rows = Array.isArray(body.rows) ? body.rows : [];
  if (rows.length === 0) {
    return NextResponse.json({ ok: false, error: 'İçe aktarılacak en az 1 satır gönderilmelidir.' }, { status: 400 });
  }

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);

  const [posRes, lockedHakRes] = await Promise.all([
    body.contract_id
      ? auth.adminClient
          .from('contract_positions')
          .select('poz_no, unit')
          .eq('contract_id', body.contract_id)
          .eq('is_cancelled', false)
      : Promise.resolve({ data: [], error: null }),
    body.contract_id
      ? auth.adminClient
          .from('hakedis_reports')
          .select('period_no')
          .eq('contract_id', body.contract_id)
          .in('status', ['onayli', 'faturalandi', 'odendi'])
      : Promise.resolve({ data: [], error: null }),
  ]);

  const knownPositions = new Map<string, { unit: string }>();
  for (const p of (posRes.data ?? []) as Array<{ poz_no: string; unit: string }>) {
    knownPositions.set(String(p.poz_no || '').trim().toUpperCase(), { unit: String(p.unit || '') });
  }
  const lockedPeriodNos = new Set<number>(
    ((lockedHakRes.data ?? []) as Array<{ period_no: number }>).map((h) => Number(h.period_no))
  );

  const dryRun = validateImportBatch({
    scope,
    rows,
    knownPositions,
    lockedPeriodNos,
    targetPeriodNo: body.target_period_no ?? null,
  });

  if (body.action !== 'commit') {
    return NextResponse.json({ ok: true, mode: 'dry_run', result: dryRun });
  }

  if (!dryRun.can_commit) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Doğrulama hataları veya kapalı dönem engeli nedeniyle aktarım reddedildi.',
        result: dryRun,
      },
      { status: 422 }
    );
  }

  const fileSha =
    body.file_sha256 && /^[0-9a-fA-F]{64}$/.test(body.file_sha256)
      ? body.file_sha256.toLowerCase()
      : createHash('sha256').update(JSON.stringify(rows)).digest('hex');

  const { data: batch, error: bErr } = await auth.adminClient
    .from('erp_import_batches')
    .insert({
      company_id: companyId,
      project_id: body.project_id ?? null,
      contract_id: body.contract_id ?? null,
      import_scope: scope,
      target_period_no: body.target_period_no ?? null,
      file_name: body.file_name || `${scope.toLowerCase()}.xlsx`,
      file_sha256: fileSha,
      status: 'COMMITTED',
      total_rows: dryRun.total_rows,
      valid_rows: dryRun.valid_rows,
      error_rows: 0,
      created_by: auth.userId,
      committed_by: auth.userId,
      committed_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (bErr || !batch) {
    const status = bErr?.code === '23505' ? 409 : 400;
    return NextResponse.json(
      { ok: false, error: bErr?.code === '23505' ? 'Bu dosya (SHA-256) daha önce içe aktarılmış.' : bErr?.message },
      { status }
    );
  }

  await auth.adminClient.from('erp_import_staging_rows').insert(
    dryRun.rows.map((r) => ({
      company_id: companyId,
      batch_id: batch.id,
      row_no: r.row_no,
      boq_item_code: r.boq_item_code,
      description: r.description || '',
      unit: r.unit,
      qty: r.qty,
      unit_price: r.unit_price,
      period_no: r.period_no ?? body.target_period_no ?? null,
      raw_json: r,
      validation_status: r.validation_status,
      error_codes: r.error_codes,
      error_message: r.error_message,
    }))
  );

  await recordAuditLog(auth.adminClient, {
    company_id: companyId,
    project_id: body.project_id ?? null,
    actor_id: auth.userId,
    actor_email: auth.email,
    actor_role: auth.role,
    entity_type: 'erp_import_batches',
    entity_id: String(batch.id),
    action: 'IMPORT_COMMITTED',
    outcome: 'allowed',
    after_data: { source: 'IMPORT', scope, file_sha256: fileSha, committed_rows: dryRun.valid_rows },
  });

  return NextResponse.json({ ok: true, mode: 'commit', batch, committed_rows: dryRun.valid_rows }, { status: 201 });
}
