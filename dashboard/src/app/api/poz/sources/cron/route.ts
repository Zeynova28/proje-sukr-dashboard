import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { computeContentHash } from '@/lib/smartPozEngine';

/**
 * Günlük otomatik kaynak yayın kontrolü (Vercel Cron).
 * Güvenlik: CRON_SECRET tanımlıysa Authorization: Bearer <CRON_SECRET> zorunludur.
 * Otomatik yayımlama yapmaz; yalnızca yeni yayın hash değişimini ve durumu kaydeder.
 */
export async function GET(req: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = req.headers.get('authorization');
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { ok: false, error: 'SUPABASE_SERVICE_ROLE_KEY tanımlı olmadığı için cron çalıştırılamadı.' },
      { status: 500 }
    );
  }

  const admin = createClient(supabaseUrl, serviceKey);
  const { data: sources, error } = await admin
    .from('position_sources')
    .select('id, code, name, official_url, feed_url, requires_license, last_content_hash, last_success_at')
    .eq('is_active', true);

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  const results: Array<{ code: string; status: string; message: string }> = [];

  for (const src of sources ?? []) {
    if (src.requires_license) {
      results.push({ code: src.code, status: 'lisans_gerekiyor', message: 'Lisans gerektiği için atlandı.' });
      continue;
    }

    const targetUrl = src.feed_url || src.official_url;
    if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
      results.push({ code: src.code, status: 'baglanti_hatasi', message: 'Geçersiz URL.' });
      continue;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const res = await fetch(targetUrl, {
        method: 'GET',
        signal: controller.signal,
        headers: { 'User-Agent': 'RaumOps-ERP-DailyCheck/1.0' },
      });
      clearTimeout(timer);

      if (res.status === 401 || res.status === 403) {
        await admin.from('position_sources').update({
          connection_status: 'lisans_gerekiyor',
          last_checked_at: new Date().toISOString(),
          last_error: `HTTP ${res.status}`,
        }).eq('id', src.id);
        results.push({ code: src.code, status: 'lisans_gerekiyor', message: `HTTP ${res.status}` });
        continue;
      }

      if (!res.ok) {
        await admin.from('position_sources').update({
          connection_status: 'baglanti_hatasi',
          last_checked_at: new Date().toISOString(),
          last_error: `HTTP ${res.status}`,
        }).eq('id', src.id);
        results.push({ code: src.code, status: 'baglanti_hatasi', message: `HTTP ${res.status}` });
        continue;
      }

      const raw = (await res.text()).slice(0, 180000);
      const hash = computeContentHash(raw);
      const changed = Boolean(src.last_content_hash && src.last_content_hash !== hash);
      const nextStatus = changed ? 'yeni_yayin_bulundu' : 'son_kontrol_basarili';

      await admin.from('position_sources').update({
        connection_status: nextStatus,
        last_checked_at: new Date().toISOString(),
        last_success_at: new Date().toISOString(),
        last_content_hash: hash,
        last_error: '',
      }).eq('id', src.id);

      await admin.from('source_import_jobs').insert({
        source_id: src.id,
        job_type: 'auto_check',
        status: 'tamamlandi',
        summary_note: changed ? 'Günlük cron: yeni yayın tespit edildi (onay bekleniyor).' : 'Günlük cron: değişiklik yok.',
        completed_at: new Date().toISOString(),
        created_by: 'system_cron',
      });

      results.push({ code: src.code, status: nextStatus, message: changed ? 'Yeni yayın bulundu.' : 'Güncel.' });
    } catch (err) {
      clearTimeout(timer);
      const msg = (err as Error).message;
      await admin.from('position_sources').update({
        connection_status: 'baglanti_hatasi',
        last_checked_at: new Date().toISOString(),
        last_error: msg,
      }).eq('id', src.id);
      results.push({ code: src.code, status: 'baglanti_hatasi', message: msg });
    }
  }

  return NextResponse.json({
    ok: true,
    checked_at: new Date().toISOString(),
    results,
  });
}
