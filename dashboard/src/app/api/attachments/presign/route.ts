// ============================================================================
// RAUMOPS ERP — PRE-SIGNED URL, OFFLINE IDEMPOTENT ATAŞMAN & İRSALİYE EŞLEŞTİRME
// POST action='presign'      -> Storage pre-signed upload key & URL üretir
// POST action='register'     -> client_uuid idempotent ataçman kaydı (SHA-256 + GPS)
// POST action='link_waybill' -> work_item_waybill_links (MATCHED/PARTIAL/DISPUTED)
// ============================================================================

import { NextResponse } from 'next/server';
import { recordAuditLog, requireServerAuth, resolveSafeCompanyId } from '@/lib/serverGuard';
import { evaluateWaybillMatch } from '@/lib/siteChainEngine';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/acad',
  'image/vnd.dwg',
  'application/octet-stream',
]);
const SHA256_RE = /^[0-9a-fA-F]{64}$/;
const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024; // 25 MB

export async function POST(req: Request) {
  const body = (await req.json()) as {
    action?: 'presign' | 'register' | 'link_waybill';
    project_id?: string | number;
    atasman_id?: string;
    work_item_id?: string | null;
    daily_work_item_id?: string | number | null;
    boq_item_code?: string;
    file_name?: string;
    content_type?: string;
    file_size_bytes?: number;
    attachment_type?: 'PHOTO' | 'TUTANAK' | 'OLCUM_FISI' | 'IRSALIYE' | 'DWG' | 'PDF' | 'XLSX';
    storage_key?: string;
    file_url?: string;
    sha256_hash?: string;
    client_uuid?: string;
    gps_lat?: number | null;
    gps_lng?: number | null;
    captured_at?: string | null;
    caption?: string;
    dispatch_doc_no?: string;
    waybill_id?: string | number;
    delivered_qty?: number;
    used_qty?: number;
    matched_qty?: number;
    match_status?: 'MATCHED' | 'PARTIAL' | 'DISPUTED';
    notes?: string;
    unit?: string;
    tolerance_pct?: number;
    is_subcontractor_offset?: boolean;
  };

  const action = body.action || 'presign';
  const projectIdStr = body.project_id != null ? String(body.project_id) : '';
  const workItemIdStr =
    body.work_item_id != null
      ? String(body.work_item_id)
      : body.daily_work_item_id != null
        ? String(body.daily_work_item_id)
        : null;

  const auth = await requireServerAuth(req, {
    resource: 'metraj',
    action: 'create',
    targetProjectId: projectIdStr || null,
    entityType: 'metraj_atasman_files',
    entityId: body.atasman_id || workItemIdStr || 'attachment',
  });
  if (!auth.ok) return auth.response;

  const companyId = await resolveSafeCompanyId(auth.adminClient, auth.companyId);

  if (action === 'presign') {
    if (!projectIdStr || !body.file_name) {
      return NextResponse.json({ ok: false, error: 'project_id ve file_name zorunludur.' }, { status: 400 });
    }
    if (body.content_type && !ALLOWED_MIME_TYPES.has(body.content_type)) {
      return NextResponse.json({ ok: false, error: `Desteklenmeyen content_type: ${body.content_type}` }, { status: 400 });
    }
    if (body.file_size_bytes != null && (!Number.isFinite(body.file_size_bytes) || body.file_size_bytes <= 0 || body.file_size_bytes > MAX_ATTACHMENT_BYTES)) {
      return NextResponse.json({ ok: false, error: 'Dosya boyutu 1 byte ile 25 MB arasında olmalıdır.' }, { status: 400 });
    }
    if (body.sha256_hash && !SHA256_RE.test(body.sha256_hash)) {
      return NextResponse.json({ ok: false, error: 'sha256_hash 64 karakterlik hex dizesi olmalıdır.' }, { status: 400 });
    }
    if ((body.gps_lat != null) !== (body.gps_lng != null)) {
      return NextResponse.json({ ok: false, error: 'gps_lat ve gps_lng birlikte verilmelidir.' }, { status: 400 });
    }

    const safeName = body.file_name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const ext = safeName.includes('.') ? safeName.slice(safeName.lastIndexOf('.')).toLowerCase() : '';
    const attachmentId = body.client_uuid || crypto.randomUUID();
    const dateSegment = new Date().toISOString().slice(0, 10);
    const expiresInSeconds = Number(process.env.PRESIGN_EXPIRES_SECONDS || 300);
    const storageKey = `${companyId || 'default'}/p${projectIdStr}/${dateSegment}/${attachmentId}${ext}`;
    const { data: signed, error: sErr } = await auth.adminClient.storage
      .from('site-attachments')
      .createSignedUploadUrl(storageKey);

    return NextResponse.json({
      ok: true,
      attachment_id: attachmentId,
      upload_url: signed?.signedUrl ?? null,
      signed_url: signed?.signedUrl ?? null,
      storage_key: storageKey,
      expires_in_seconds: expiresInSeconds,
      token: signed?.token ?? null,
      client_uuid: body.client_uuid ?? null,
      boq_item_code: body.boq_item_code ?? null,
      daily_work_item_id: workItemIdStr,
      sha256_hash: body.sha256_hash ?? null,
      storage_ready: !sErr,
      note: sErr ? 'Storage bucket yapılandırılmadıysa yerel/alternatif URL ile register adımı çalışır.' : 'Hazır',
    });
  }

  if (action === 'register') {
    if (!projectIdStr || !body.atasman_id || !body.file_url || !body.sha256_hash) {
      return NextResponse.json(
        { ok: false, error: 'project_id, atasman_id, file_url ve sha256_hash (64 hex) zorunludur.' },
        { status: 400 }
      );
    }

    const legacyType =
      body.attachment_type === 'DWG' || body.attachment_type === 'PDF' || body.attachment_type === 'XLSX'
        ? body.attachment_type
        : 'PHOTO';

    const { data, error } = await auth.adminClient
      .from('metraj_atasman_files')
      .insert({
        company_id: companyId,
        project_id: projectIdStr,
        atasman_id: body.atasman_id,
        work_item_id: workItemIdStr,
        file_url: body.file_url,
        file_type: legacyType,
        attachment_type: body.attachment_type || 'PHOTO',
        storage_key: body.storage_key || '',
        client_uuid: body.client_uuid || null,
        caption: body.caption || '',
        gps_lat: body.gps_lat ?? null,
        gps_lng: body.gps_lng ?? null,
        captured_at: body.captured_at ?? null,
        sha256_hash: body.sha256_hash,
        uploaded_by: auth.userId,
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505' && body.client_uuid) {
        return NextResponse.json({ ok: true, idempotent_replay: true, client_uuid: body.client_uuid });
      }
      return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    }

    await recordAuditLog(auth.adminClient, {
      company_id: companyId,
      project_id: projectIdStr,
      actor_id: auth.userId,
      actor_email: auth.email,
      actor_role: auth.role,
      entity_type: 'metraj_atasman_files',
      entity_id: String(data.id),
      action: 'register_attachment',
      outcome: 'allowed',
      after_data: { attachment_type: body.attachment_type, sha256_hash: body.sha256_hash, client_uuid: body.client_uuid },
    });
    return NextResponse.json({ ok: true, file: data }, { status: 201 });
  }

  if (action === 'link_waybill') {
    const docNo = (body.dispatch_doc_no || (body.waybill_id != null ? `WB-${body.waybill_id}` : '')).trim().toUpperCase();
    const delivered = body.delivered_qty != null ? Number(body.delivered_qty) : Number(body.matched_qty ?? 0);
    const used = body.used_qty != null ? Number(body.used_qty) : Number(body.matched_qty ?? 0);

    if (!workItemIdStr || !docNo || !Number.isFinite(delivered) || delivered <= 0 || !Number.isFinite(used) || used < 0) {
      return NextResponse.json(
        { ok: false, error: 'work_item_id, dispatch_doc_no (veya waybill_id) ve geçerli miktar (matched_qty / delivered_qty) zorunludur.' },
        { status: 400 }
      );
    }

    const match = evaluateWaybillMatch({
      deliveredQty: delivered,
      usedQty: used,
      tolerancePct: Number(body.tolerance_pct ?? 2),
    });
    const finalStatus =
      body.match_status && ['MATCHED', 'PARTIAL', 'DISPUTED'].includes(body.match_status)
        ? body.match_status
        : match.match_status;

    const { data, error } = await auth.adminClient
      .from('work_item_waybill_links')
      .insert({
        company_id: companyId,
        work_item_id: workItemIdStr,
        dispatch_doc_no: docNo,
        delivered_qty: delivered,
        used_qty: used,
        unit: body.unit || 'adet',
        match_status: finalStatus,
        is_subcontractor_offset: Boolean(body.is_subcontractor_offset),
        notes: (body.notes || '').trim(),
        created_by: auth.userId,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { ok: false, error: error.code === '23505' ? 'Bu irsaliye aynı imalat satırına zaten bağlı.' : error.message },
        { status: error.code === '23505' ? 409 : 400 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        waybill_id: body.waybill_id ?? data.id,
        matched_qty: used,
        match_status: finalStatus,
        notes: (body.notes || '').trim(),
        link: data,
        match,
      },
      { status: 201 }
    );
  }

  return NextResponse.json({ ok: false, error: 'Desteklenmeyen action.' }, { status: 400 });
}
