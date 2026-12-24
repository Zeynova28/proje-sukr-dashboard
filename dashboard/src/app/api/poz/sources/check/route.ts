import { NextResponse } from 'next/server';
import { computeContentHash } from '@/lib/smartPozEngine';
import { requireServerAuth } from '@/lib/serverGuard';

export async function POST(req: Request) {
  try {
    const auth = await requireServerAuth(req, {
      resource: 'position',
      action: 'update',
      entityType: 'position_sources',
    });
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const url = String(body?.url ?? '').trim();
    const requiresLicense = Boolean(body?.requiresLicense);
    const previousHash = String(body?.previousHash ?? '').trim();

    if (requiresLicense) {
      return NextResponse.json({
        ok: true,
        connection_status: 'lisans_gerekiyor',
        message: 'Bu kaynak abonelik/lisans gerektirir. Erişim kontrolü aşılmaz; yalnızca yetkili dosya aktarımı kullanın.',
        discovered_files: [],
        content_hash: '',
        checked_at: new Date().toISOString(),
      });
    }

    if (!url || !/^https?:\/\//i.test(url)) {
      return NextResponse.json(
        {
          ok: false,
          connection_status: 'baglanti_hatasi',
          message: 'Geçerli bir HTTP/HTTPS kaynak adresi tanımlı değil.',
          discovered_files: [],
        },
        { status: 400 }
      );
    }

    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);

    try {
      const res = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'User-Agent': 'RaumOps-ERP-SourceChecker/1.0',
          Accept: 'text/html,application/xml,application/json,*/*;q=0.8',
        },
      });
      clearTimeout(timer);
      const elapsedMs = Date.now() - started;

      if (res.status === 401 || res.status === 403) {
        return NextResponse.json({
          ok: false,
          connection_status: 'lisans_gerekiyor',
          status_code: res.status,
          response_ms: elapsedMs,
          message: `Kaynak erişim kontrolü döndürdü (HTTP ${res.status}). Oturum/lisans olmadan veri çekilmez.`,
          discovered_files: [],
          checked_at: new Date().toISOString(),
        });
      }

      if (!res.ok) {
        return NextResponse.json({
          ok: false,
          connection_status: 'baglanti_hatasi',
          status_code: res.status,
          response_ms: elapsedMs,
          message: `Kaynak HTTP ${res.status} döndürdü.`,
          discovered_files: [],
          checked_at: new Date().toISOString(),
        });
      }

      const contentType = res.headers.get('content-type') || '';
      const rawText = (await res.text()).slice(0, 180000);
      const hash = computeContentHash(rawText);

      // Sayfadaki indirilebilir .xlsx/.xls/.csv/.xml/.pdf bağlantılarını bul
      const linkMatches = Array.from(
        rawText.matchAll(/href=["']([^"']+\.(?:xlsx|xls|csv|xml|pdf))["']/gi)
      ).map((m) => {
        try {
          return new URL(m[1], url).toString();
        } catch {
          return m[1];
        }
      });
      const discoveredFiles = Array.from(new Set(linkMatches)).slice(0, 12);

      // Beklenmedik veri formatı kontrolü
      const isExpectedFormat =
        contentType.includes('html') ||
        contentType.includes('xml') ||
        contentType.includes('json') ||
        contentType.includes('csv') ||
        contentType.includes('text');

      if (!isExpectedFormat) {
        return NextResponse.json({
          ok: false,
          connection_status: 'veri_formati_degismis',
          status_code: res.status,
          response_ms: elapsedMs,
          content_hash: hash,
          message: `Beklenmeyen içerik türü: ${contentType || 'bilinmiyor'}`,
          discovered_files: discoveredFiles,
          checked_at: new Date().toISOString(),
        });
      }

      const changed = Boolean(previousHash && previousHash !== hash);
      return NextResponse.json({
        ok: true,
        connection_status: changed ? 'yeni_yayin_bulundu' : 'son_kontrol_basarili',
        status_code: res.status,
        response_ms: elapsedMs,
        content_hash: hash,
        discovered_files: discoveredFiles,
        message: changed
          ? `Yeni yayın/değişiklik tespit edildi (${discoveredFiles.length} dosya bağlantısı bulundu).`
          : `Kontrol başarılı (${elapsedMs} ms, ${discoveredFiles.length} dosya bağlantısı bulundu).`,
        checked_at: new Date().toISOString(),
      });
    } catch (fetchErr) {
      clearTimeout(timer);
      const message =
        fetchErr instanceof Error
          ? fetchErr.name === 'AbortError'
            ? 'Bağlantı zaman aşımına uğradı (7 sn).'
            : fetchErr.message
          : 'Bağlantı hatası oluştu.';
      return NextResponse.json({
        ok: false,
        connection_status: 'baglanti_hatasi',
        message: `Kaynak erişilemedi: ${message}. Dosya aktarımı yöntemini kullanabilirsiniz.`,
        discovered_files: [],
        checked_at: new Date().toISOString(),
      });
    }
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        connection_status: 'baglanti_hatasi',
        message: (err as Error).message,
      },
      { status: 500 }
    );
  }
}
