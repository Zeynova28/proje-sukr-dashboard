// ============================================================================
// RAUMOPS ERP — ORTAK DIŞ VERİ SAĞLAYICI BAĞLAYICI KATMANI (ADIM 5)
// - Ortak DataProviderConnector arayüzü
// - Zaman aşımı (timeout), sınırlı retry, TTL önbellek, günlük kota takibi
// - Anahtarı olmayan sağlayıcı "bagli_degil" durumuyla sahte test önizlemesi döner
// - CAPTCHA aşma veya ekran kazıma KESİNLİKLE YOKTUR
// ============================================================================

export type ProviderId =
  | 'tcmb_evds'
  | 'gib_efatura'
  | 'taxpayer_detail'
  | 'tr_provinces'
  | 'osm_nominatim';

export type ProviderConnectionState = 'bagli' | 'bagli_degil' | 'hata' | 'kota_doldu';

export interface ProviderLookupResult<T = Record<string, unknown>> {
  ok: boolean;
  provider: ProviderId;
  connectionState: ProviderConnectionState;
  isMockPreview: boolean;
  fromCache: boolean;
  fetchedAt: string;
  data?: T;
  warning?: string;
  error?: string;
  quotaRemaining?: number;
}

export interface DataProviderConnector<TQuery, TData> {
  id: ProviderId;
  label: string;
  dailyQuota: number;
  cacheTtlMs: number;
  timeoutMs: number;
  maxRetries: number;
  isConfigured: () => boolean;
  lookup: (query: TQuery) => Promise<ProviderLookupResult<TData>>;
}

interface CacheEntry<T> {
  expiresAt: number;
  fetchedAt: string;
  data: T;
}

const cacheStore = new Map<string, CacheEntry<unknown>>();
const quotaStore = new Map<string, { day: string; count: number }>();

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function resetProviderRuntimeState(): void {
  cacheStore.clear();
  quotaStore.clear();
}

export function checkAndConsumeQuota(provider: ProviderId, dailyQuota: number): { allowed: boolean; remaining: number } {
  const day = todayKey();
  const cur = quotaStore.get(provider);
  const count = cur && cur.day === day ? cur.count : 0;
  if (count >= dailyQuota) {
    return { allowed: false, remaining: 0 };
  }
  quotaStore.set(provider, { day, count: count + 1 });
  return { allowed: true, remaining: Math.max(0, dailyQuota - (count + 1)) };
}

export async function fetchWithTimeoutAndRetry(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  maxRetries: number,
  fetchFn: typeof fetch = fetch
): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(url, { ...init, signal: controller.signal });
      clearTimeout(timer);
      if (res.ok || res.status < 500) return res;
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Dış servis zaman aşımı / bağlantı hatası.');
}

export async function runConnectorLookup<TQuery, TData>(
  opts: {
    provider: ProviderId;
    cacheKey: string;
    dailyQuota: number;
    cacheTtlMs: number;
    isConfigured: boolean;
    mockData: TData;
    liveFetcher: () => Promise<TData>;
  }
): Promise<ProviderLookupResult<TData>> {
  const nowIso = new Date().toISOString();

  // 1) Önbellek kontrolü
  const cached = cacheStore.get(`${opts.provider}:${opts.cacheKey}`) as CacheEntry<TData> | undefined;
  if (cached && cached.expiresAt > Date.now()) {
    return {
      ok: true,
      provider: opts.provider,
      connectionState: opts.isConfigured ? 'bagli' : 'bagli_degil',
      isMockPreview: !opts.isConfigured,
      fromCache: true,
      fetchedAt: cached.fetchedAt,
      data: cached.data,
    };
  }

  // 2) Anahtar yoksa: "bağlı değil" + sahte test önizlemesi (kullanıcı onayı olmadan üzerine yazılmaz)
  if (!opts.isConfigured) {
    return {
      ok: true,
      provider: opts.provider,
      connectionState: 'bagli_degil',
      isMockPreview: true,
      fromCache: false,
      fetchedAt: nowIso,
      data: opts.mockData,
      warning: 'Sağlayıcı API anahtarı tanımlı değil (Bağlı değil). Test önizlemesi gösteriliyor; elle giriş yapabilirsiniz.',
    };
  }

  // 3) Günlük kota kontrolü
  const q = checkAndConsumeQuota(opts.provider, opts.dailyQuota);
  if (!q.allowed) {
    return {
      ok: false,
      provider: opts.provider,
      connectionState: 'kota_doldu',
      isMockPreview: false,
      fromCache: false,
      fetchedAt: nowIso,
      error: 'Günlük dış servis sorgu kotası doldu. Elle giriş ile devam edebilirsiniz.',
      quotaRemaining: 0,
    };
  }

  // 4) Canlı çağrı
  try {
    const data = await opts.liveFetcher();
    cacheStore.set(`${opts.provider}:${opts.cacheKey}`, {
      expiresAt: Date.now() + opts.cacheTtlMs,
      fetchedAt: nowIso,
      data,
    });
    return {
      ok: true,
      provider: opts.provider,
      connectionState: 'bagli',
      isMockPreview: false,
      fromCache: false,
      fetchedAt: nowIso,
      data,
      quotaRemaining: q.remaining,
    };
  } catch (err) {
    return {
      ok: false,
      provider: opts.provider,
      connectionState: 'hata',
      isMockPreview: false,
      fromCache: false,
      fetchedAt: nowIso,
      error: `Dış servis yanıt vermedi: ${(err as Error).message}. Elle giriş ile devam edebilirsiniz.`,
      quotaRemaining: q.remaining,
    };
  }
}

export const TR_PROVINCES: Array<{ code: string; name: string; districts: string[] }> = [
  { code: '06', name: 'Ankara', districts: ['Çankaya', 'Keçiören', 'Yenimahalle', 'Etimesgut', 'Gölbaşı', 'Mamak'] },
  { code: '34', name: 'İstanbul', districts: ['Kadıköy', 'Beşiktaş', 'Şişli', 'Ümraniye', 'Ataşehir', 'Başakşehir', 'Sarıyer', 'Kartal'] },
  { code: '35', name: 'İzmir', districts: ['Konak', 'Karşıyaka', 'Bornova', 'Bayraklı', 'Çiğli', 'Urla'] },
  { code: '16', name: 'Bursa', districts: ['Nilüfer', 'Osmangazi', 'Yıldırım', 'Mudanya'] },
  { code: '07', name: 'Antalya', districts: ['Muratpaşa', 'Konyaaltı', 'Kepez', 'Alanya'] },
  { code: '41', name: 'Kocaeli', districts: ['İzmit', 'Gebze', 'Başiskele', 'Çayırova'] },
];

export async function lookupProvider(
  provider: ProviderId,
  query: Record<string, string>,
  fetchFn: typeof fetch = fetch
): Promise<ProviderLookupResult> {
  if (provider === 'tr_provinces') {
    const q = (query.q || '').trim().toLocaleLowerCase('tr-TR');
    const list = q
      ? TR_PROVINCES.filter((p) => p.name.toLocaleLowerCase('tr-TR').includes(q))
      : TR_PROVINCES;
    return {
      ok: true,
      provider: 'tr_provinces',
      connectionState: 'bagli',
      isMockPreview: false,
      fromCache: true,
      fetchedAt: new Date().toISOString(),
      data: { provinces: list },
    };
  }

  if (provider === 'tcmb_evds') {
    const apiKey = process.env.TCMB_EVDS_API_KEY || '';
    const currency = (query.currency || 'USD').toUpperCase();
    return runConnectorLookup({
      provider: 'tcmb_evds',
      cacheKey: `${currency}:${query.date || todayKey()}`,
      dailyQuota: 200,
      cacheTtlMs: 6 * 60 * 60 * 1000,
      isConfigured: Boolean(apiKey),
      mockData: {
        currency,
        forex_buying: currency === 'EUR' ? 38.45 : 35.12,
        published_date: todayKey(),
        note: 'TEST_MOCK — TCMB_EVDS_API_KEY tanımlı değil',
      },
      liveFetcher: async () => {
        const series = currency === 'EUR' ? 'TP.DK.EUR.A.YTL' : 'TP.DK.USD.A.YTL';
        const d = (query.date || todayKey()).split('-').reverse().join('-');
        const url = `https://evds3.tcmb.gov.tr/service/evds/series=${series}&startDate=${d}&endDate=${d}&type=json`;
        const res = await fetchWithTimeoutAndRetry(url, { headers: { key: apiKey } }, 6000, 1, fetchFn);
        if (!res.ok) throw new Error(`EVDS HTTP ${res.status}`);
        return (await res.json()) as Record<string, unknown>;
      },
    });
  }

  if (provider === 'gib_efatura') {
    const url = process.env.EFATURA_API_URL || '';
    const key = process.env.EFATURA_API_KEY || '';
    const taxNo = (query.tax_no || '').replace(/\s+/g, '');
    return runConnectorLookup({
      provider: 'gib_efatura',
      cacheKey: taxNo,
      dailyQuota: 500,
      cacheTtlMs: 24 * 60 * 60 * 1000,
      isConfigured: Boolean(url && key),
      mockData: {
        tax_no: taxNo,
        is_efatura_taxpayer: true,
        suggested_title: `[TEST ÖNİZLEME] Örnek İnşaat A.Ş. (${taxNo || 'VKN'})`,
        note: 'TEST_MOCK — Özel entegratör anahtarı tanımlı değil',
      },
      liveFetcher: async () => {
        const res = await fetchWithTimeoutAndRetry(
          `${url}?vkn=${encodeURIComponent(taxNo)}`,
          { headers: { Authorization: `Bearer ${key}` } },
          6000,
          1,
          fetchFn
        );
        if (!res.ok) throw new Error(`e-Fatura HTTP ${res.status}`);
        return (await res.json()) as Record<string, unknown>;
      },
    });
  }

  if (provider === 'taxpayer_detail') {
    const url = process.env.TAXPAYER_API_URL || '';
    const key = process.env.TAXPAYER_API_KEY || '';
    const taxNo = (query.tax_no || '').replace(/\s+/g, '');
    return runConnectorLookup({
      provider: 'taxpayer_detail',
      cacheKey: taxNo,
      dailyQuota: 200,
      cacheTtlMs: 24 * 60 * 60 * 1000,
      isConfigured: Boolean(url && key),
      mockData: {
        tax_no: taxNo,
        tax_office: 'TEST Vergi Dairesi',
        status: 'Aktif (Test Önizleme)',
      },
      liveFetcher: async () => {
        const res = await fetchWithTimeoutAndRetry(
          `${url}?vkn=${encodeURIComponent(taxNo)}`,
          { headers: { Authorization: `Bearer ${key}` } },
          6000,
          1,
          fetchFn
        );
        if (!res.ok) throw new Error(`Mükellef API HTTP ${res.status}`);
        return (await res.json()) as Record<string, unknown>;
      },
    });
  }

  // osm_nominatim (Ücretsiz, 1 istek/sn politikası, önbellekli)
  const address = (query.address || '').trim();
  const osmEnabled = process.env.OSM_NOMINATIM_ENABLED === 'true';
  return runConnectorLookup<Record<string, string>, Record<string, unknown>>({
    provider: 'osm_nominatim',
    cacheKey: address.toLowerCase(),
    dailyQuota: 300,
    cacheTtlMs: 7 * 24 * 60 * 60 * 1000,
    isConfigured: osmEnabled && address.length >= 3,
    mockData: {
      address,
      lat: 41.0082,
      lng: 28.9784,
      note: 'TEST_MOCK — OSM_NOMINATIM_ENABLED=true yapınca canlı geocoding açılır',
    },
    liveFetcher: async () => {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(address)}`;
      const res = await fetchWithTimeoutAndRetry(
        url,
        { headers: { 'User-Agent': 'RaumOps-ERP/1.0 (contact@raumops.com)' } },
        6000,
        1,
        fetchFn
      );
      if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
      const arr = (await res.json()) as Array<{ lat: string; lon: string; display_name: string }>;
      return arr[0] ? { lat: Number(arr[0].lat), lng: Number(arr[0].lon), display_name: arr[0].display_name } : { notFound: true };
    },
  });
}
