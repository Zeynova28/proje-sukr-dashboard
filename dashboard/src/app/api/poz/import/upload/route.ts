import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  buildPreviewSummary,
  classifyDiff,
  computeSha256Hex,
  matchSavedTemplate,
  parseSpreadsheetBuffer,
  suggestColumnMapping,
  validateAndNormalizeRows,
  validateColumnMapping,
  type ExistingPozSnapshot,
  type TargetField,
} from '@/lib/pozImportPipeline';
import { requirePozPermission } from '@/lib/pozPermissions';

function createAuthedClient(authHeader: string | null) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) throw new Error('Supabase ortam değişkenleri eksik.');
  return createClient(url, anonKey, {
    global: authHeader ? { headers: { Authorization: authHeader } } : undefined,
  });
}

export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get('authorization');
    const supabase = createAuthedClient(authHeader);

    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) {
      return NextResponse.json({ ok: false, error: 'Oturum gerekli.' }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role, customer_role, plan, plan_status, email')
      .eq('id', userRes.user.id)
      .single();

    const perm = requirePozPermission(profile, 'poz:import_staging');
    if (!perm.allowed) {
      return NextResponse.json({ ok: false, error: perm.reason }, { status: perm.status });
    }

    const formData = await req.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, error: 'Lütfen bir .xlsx veya .csv dosyası yükleyin.' }, { status: 400 });
    }

    const sourceId = String(formData.get('sourceId') || '').trim() || null;
    const companyId = String(formData.get('companyId') || '').trim() || null;
    const sheetName = String(formData.get('sheetName') || '').trim() || undefined;
    const publicationYear = Number(formData.get('publicationYear') || new Date().getFullYear());
    const publicationPeriod = String(formData.get('publicationPeriod') || 'yillik');
    const errorThreshold = Number(formData.get('errorThreshold') || 0.05);
    const saveTemplateName = String(formData.get('saveTemplateName') || '').trim();
    const inspectOnly = String(formData.get('inspectOnly') || '') === '1';
    const manualMappingRaw = String(formData.get('manualMapping') || '').trim();
    let manualMapping: Partial<Record<TargetField, string>> | undefined;
    if (manualMappingRaw) {
      try {
        const parsedJson = JSON.parse(manualMappingRaw);
        if (!parsedJson || typeof parsedJson !== 'object' || Array.isArray(parsedJson)) {
          return NextResponse.json({ ok: false, error: 'Geçersiz manualMapping JSON biçimi.' }, { status: 400 });
        }
        manualMapping = parsedJson as Partial<Record<TargetField, string>>;
      } catch {
        return NextResponse.json({ ok: false, error: 'manualMapping JSON ayrıştırılamadı.' }, { status: 400 });
      }
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const sha256 = computeSha256Hex(bytes);

    // 1) Aynı SHA-256 hash kontrolü
    const { data: dupDoc } = await supabase
      .from('source_documents')
      .select('id, file_name, import_job_id, created_at')
      .eq('content_hash', sha256)
      .limit(1)
      .maybeSingle();

    if (dupDoc) {
      return NextResponse.json({
        ok: true,
        duplicate: true,
        state: 'iptal',
        sha256,
        message: `Bu dosya daha önce işlendi: "${dupDoc.file_name}" (hash: ${sha256.slice(0, 12)}...).`,
        previous_document: dupDoc,
      });
    }

    // 2) Dosyayı ayrıştır (.xlsx / .csv)
    const parsed = parseSpreadsheetBuffer(bytes, file.name, { sheetName });

    // 3) Kayıtlı şablonları kontrol et ve sütun eşleme öner
    const { data: savedTemplates } = await supabase
      .from('position_import_templates')
      .select('id, template_name, mapping_json')
      .order('updated_at', { ascending: false })
      .limit(50);

    const matchedTpl = !manualMapping
      ? matchSavedTemplate(
          parsed.headers,
          ((savedTemplates ?? []) as Array<{ template_name: string; mapping_json: Record<string, string> }>)
        )
      : null;

    const suggestion = suggestColumnMapping(parsed.headers, manualMapping ?? matchedTpl?.mapping_json);

    // Sunucu tarafı katı eşleme doğrulaması (arayüze asla güvenilmez)
    if (manualMapping) {
      const mVal = validateColumnMapping(manualMapping as Record<string, string | undefined>, parsed.headers, {
        requireAllMandatory: true,
      });
      if (!mVal.valid) {
        return NextResponse.json(
          { ok: false, error: 'Geçersiz sütun eşlemesi.', details: mVal.errors },
          { status: 400 }
        );
      }
    }

    if (inspectOnly) {
      return NextResponse.json({
        ok: true,
        inspect_only: true,
        sha256,
        file_format: parsed.fileFormat,
        sheet_names: parsed.sheetNames,
        selected_sheet: parsed.selectedSheet,
        encoding: parsed.encoding,
        delimiter: parsed.delimiter,
        headers: parsed.headers,
        matched_template_name: matchedTpl?.template_name ?? null,
        column_mapping: suggestion,
      });
    }

    // Şablon kaydet (aynı ad varsa güncelle)
    if (saveTemplateName) {
      const existingTpl = (savedTemplates ?? []).find(
        (t) => (t as { template_name: string }).template_name === saveTemplateName
      ) as { id: string } | undefined;
      if (existingTpl) {
        await supabase
          .from('position_import_templates')
          .update({
            mapping_json: suggestion.mapping,
            source_id: sourceId,
            file_format: parsed.fileFormat,
            updated_at: new Date().toISOString(),
          })
          .eq('id', existingTpl.id);
      } else {
        await supabase.from('position_import_templates').insert({
          company_id: companyId,
          source_id: sourceId,
          template_name: saveTemplateName,
          file_format: parsed.fileFormat,
          mapping_json: suggestion.mapping,
          created_by: userRes.user.email || '',
        });
      }
    }

    // Zorunlu alan eşleme kontrolü (otomatik tahmin sonrası da eksikse 400 dön)
    const finalCheck = validateColumnMapping(suggestion.mapping as Record<string, string | undefined>, parsed.headers, {
      requireAllMandatory: true,
    });
    if (!finalCheck.valid) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Zorunlu sütunlar eşlenmedi.',
          details: finalCheck.errors,
          headers: parsed.headers,
          column_mapping: suggestion,
        },
        { status: 400 }
      );
    }

    // 4) Katı doğrulama ve normalizasyon
    const { validRows, errors, duplicateRows } = validateAndNormalizeRows(parsed.rows, suggestion.mapping);

    // 5) Mevcut pozlarla karşılaştırma (canlı tabloya YAZMA YOK)
    const { data: existingData } = await supabase
      .from('position_library')
      .select('id, poz_no, normalize_kod, name, unit, unit_price, main_group, technical_spec, source_id, is_archived')
      .limit(10000);

    const existingSnapshots: ExistingPozSnapshot[] = ((existingData ?? []) as Array<Record<string, unknown>>).map((r) => ({
      id: String(r.id),
      poz_no: String(r.poz_no ?? ''),
      normalize_kod: r.normalize_kod ? String(r.normalize_kod) : null,
      name: String(r.name ?? ''),
      unit: String(r.unit ?? ''),
      unit_price: Number(r.unit_price ?? 0),
      work_group: String(r.main_group ?? ''),
      technical_spec: String(r.technical_spec ?? ''),
      source_id: r.source_id ? String(r.source_id) : null,
      is_archived: Boolean(r.is_archived),
    }));

    const diff = classifyDiff(validRows, duplicateRows, existingSnapshots, {
      sourceId,
      markMissingAsDeleted: Boolean(sourceId),
    });

    const preview = buildPreviewSummary(parsed.rows.length, validRows.length, diff, errors, errorThreshold);

    // 6) Job + source_documents + staging + errors kayıtları
    const { data: job, error: jobErr } = await supabase
      .from('source_import_jobs')
      .insert({
        source_id: sourceId,
        company_id: companyId,
        job_type: parsed.fileFormat === 'csv' ? 'csv_import' : 'excel_import',
        file_name: file.name,
        file_format: parsed.fileFormat,
        content_hash: sha256,
        status: preview.can_publish ? 'onizleme_hazir' : 'hatali',
        total_rows: parsed.rows.length,
        new_count: diff.counts.yeni,
        price_changed_count: diff.counts.fiyat_degisti,
        desc_changed_count: diff.counts.aciklama_degisti,
        unit_changed_count: diff.counts.birim_degisti,
        removed_count: diff.counts.silindi,
        error_count: preview.error_count,
        created_by: userRes.user.email || '',
        summary_note: preview.block_reason || `${diff.counts.yeni} yeni, ${diff.counts.fiyat_degisti} fiyat değişti, ${diff.counts.mukerrer} mükerrer`,
      })
      .select()
      .single();

    if (jobErr) throw jobErr;

    await supabase.from('source_documents').insert({
      source_id: sourceId,
      company_id: companyId,
      import_job_id: job.id,
      file_name: file.name,
      file_format: parsed.fileFormat,
      file_size: file.size,
      content_hash: sha256,
      uploaded_by: userRes.user.email || '',
    });

    if (diff.rows.length > 0) {
      await supabase.from('position_import_staging').insert(
        diff.rows.map((r) => ({
          import_job_id: job.id,
          source_id: sourceId,
          company_id: companyId,
          publication_year: publicationYear,
          publication_period: publicationPeriod,
          poz_no: r.poz_no,
          old_name: r.old_name,
          new_name: r.new_name,
          old_unit: r.old_unit,
          new_unit: r.new_unit,
          old_price: r.old_price,
          new_price: r.new_price,
          price_diff: r.price_diff,
          work_group: r.work_group,
          technical_spec: r.technical_spec,
          change_type: r.change_type,
          existing_position_id: r.existing_position_id,
          review_status: 'bekliyor',
          raw_payload: r.raw_payload,
        }))
      );
    }

    if (errors.length > 0) {
      await supabase.from('position_import_errors').insert(
        errors.map((err) => ({
          import_job_id: job.id,
          source_id: sourceId,
          company_id: companyId,
          row_number: err.row_number,
          poz_no: err.poz_no,
          error_code: err.error_code,
          error_message: `${err.field}: ${err.error_message}`,
          raw_row: { field: err.field, raw_value: err.raw_value, severity: err.severity },
        }))
      );
    }

    return NextResponse.json({
      ok: true,
      duplicate: false,
      job_id: job.id,
      sha256,
      file_format: parsed.fileFormat,
      sheet_names: parsed.sheetNames,
      selected_sheet: parsed.selectedSheet,
      encoding: parsed.encoding,
      delimiter: parsed.delimiter,
      column_mapping: suggestion,
      preview,
    });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
