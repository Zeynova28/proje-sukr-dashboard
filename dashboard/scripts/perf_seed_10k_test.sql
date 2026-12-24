-- =============================================================================
-- RaumOps ERP — Poz Yönetimi Performans Seed Betiği (10.000 TEST Pozu)
-- UYARI: SADECE izole test / staging veritabanında çalıştırın.
--        Production veritabanında ASLA çalıştırmayın!
--
-- İçerik:
--   - 4 sentetik kaynak kurum (TEST_CSB, TEST_KGM, TEST_DSI, TEST_TEDAS)
--   - 3 yıllık yayın versiyonu (2024, 2025, 2026) — kaynak başına 3, toplam 12
--   - 10.000 adet "TEST" etiketli poz (position_library)
--   - 30.000 adet yıllık fiyat versiyonu (position_price_versions — her poza 3 yıl)
-- =============================================================================

BEGIN;

-- 1) Sentetik TEST kaynak kurumları
INSERT INTO public.position_sources (code, name, short_name, source_type, adapter_type, connection_status, created_by)
VALUES
  ('TEST_CSB',   'TEST ÇŞİDB Yüksek Fen Kurulu',     'TEST ÇŞİDB', 'resmi', 'file_upload', 'bagli_degil', 'TEST_SEED'),
  ('TEST_KGM',   'TEST Karayolları Genel Müdürlüğü', 'TEST KGM',   'resmi', 'file_upload', 'bagli_degil', 'TEST_SEED'),
  ('TEST_DSI',   'TEST Devlet Su İşleri',            'TEST DSİ',   'resmi', 'file_upload', 'bagli_degil', 'TEST_SEED'),
  ('TEST_TEDAS', 'TEST TEDAŞ (Sentetik)',            'TEST TEDAŞ', 'resmi', 'file_upload', 'lisans_gerekiyor', 'TEST_SEED')
ON CONFLICT (code) DO NOTHING;

-- 2) 3 yıllık yayın versiyonları (2024, 2025, 2026)
INSERT INTO public.source_publication_versions
  (source_id, publication_year, publication_period, publication_label, file_name, status, total_rows, published_by, published_at)
SELECT
  s.id,
  y.yr,
  'yillik',
  'TEST-' || s.code || '-' || y.yr,
  'TEST_seed_' || y.yr || '.xlsx',
  'yayimlandi',
  2500,
  'TEST_SEED',
  make_timestamptz(y.yr, 1, 15, 9, 0, 0, 'Europe/Istanbul')
FROM public.position_sources s
CROSS JOIN (VALUES (2024), (2025), (2026)) AS y(yr)
WHERE s.code IN ('TEST_CSB', 'TEST_KGM', 'TEST_DSI', 'TEST_TEDAS')
  AND NOT EXISTS (
    SELECT 1 FROM public.source_publication_versions v
    WHERE v.source_id = s.id AND v.publication_label = 'TEST-' || s.code || '-' || y.yr
  );

-- 3) 10.000 sentetik TEST pozu
WITH
  groups(idx, main_group, sub_group, prefix, unit, base_price) AS (
    VALUES
      (0, 'Kaba İnşaat', 'Beton İşleri',       '15.150', 'm³',   2850.00),
      (1, 'Kaba İnşaat', 'Demir İşleri',       '15.160', 'ton', 28400.00),
      (2, 'Kaba İnşaat', 'Kazı ve Dolgu',      '15.120', 'm³',    420.00),
      (3, 'Kaba İnşaat', 'Kalıp İşleri',       '15.180', 'm²',    580.00),
      (4, 'İnce İşler',  'Boya İşleri',        '15.540', 'm²',    245.00),
      (5, 'İnce İşler',  'Sıva İşleri',        '15.275', 'm²',    310.00),
      (6, 'İnce İşler',  'Seramik ve Kaplama', '15.390', 'm²',    960.00),
      (7, 'İnce İşler',  'İzolasyon İşleri',   '15.210', 'm²',    485.00),
      (8, 'Mekanik',     'Sıhhi Tesisat',      '25.110', 'm',     620.00),
      (9, 'Mekanik',     'Isıtma ve Soğutma',  '25.240', 'adet', 8450.00),
     (10, 'Elektrik',    'Kuvvetli Akım',      '35.105', 'm',     340.00),
     (11, 'Elektrik',    'Aydınlatma',         '35.310', 'adet', 1750.00),
     (12, 'Altyapı',     'Yol ve Asfalt',      '45.200', 'm²',    890.00),
     (13, 'Altyapı',     'Peyzaj ve Çevre',    '45.450', 'm²',    510.00)
  ),
  verbs(idx, txt) AS (
    VALUES
      (0,  'hazır beton dökülmesi ve vibratörle sıkıştırılması'),
      (1,  'nervürlü inşaat demiri kesilmesi, bükülmesi ve bağlanması'),
      (2,  'makine ile yumuşak ve sert toprak kazısı yapılması'),
      (3,  'ahşap ve plywood perde-kolon kalıbı yapılması'),
      (4,  'su bazlı silikonlu iç cephe plastik boya yapılması'),
      (5,  'çimento esaslı kaba ve ince sıva yapılması'),
      (6,  'birinci sınıf rektifiyeli porselen seramik kaplama yapılması'),
      (7,  'bitümlü membran ile su yalıtımı yapılması'),
      (8,  'PPRC temiz su borusu döşenmesi ve test edilmesi'),
      (9,  'panel radyatör montajı ve hidrolik dengeleme yapılması'),
     (10,  'NYM antigron kablo çekilmesi ve buat bağlantısı'),
     (11,  'LED etanj armatür temini ve montajı'),
     (12,  'bitümlü sıcak karışım asfalt serilmesi ve silindirlenmesi'),
     (13,  'otomatik sulama sistemi ve rulo çim serilmesi')
  ),
  details(idx, txt) AS (
    VALUES
      (0, 'C30/37 basınç dayanım sınıfında'),
      (1, 'C25/30 basınç dayanım sınıfında'),
      (2, 'S420/B420C kalite sınıfında'),
      (3, 'dış cephe mantolama üzerine'),
      (4, 'bodrum kat temel ve perde duvarlarda'),
      (5, 'ıslak hacim ve banyo zeminlerinde'),
      (6, 'pompa ile basılarak, kür bakımı dahil'),
      (7, 'nakliye, yükleme ve boşaltma dahil'),
      (8, 'iskele kurulumu ve sökümü dahil'),
      (9, 'şantiye içi yatay ve düşey taşıma dahil')
  ),
  src_map(idx, code, inst) AS (
    VALUES
      (0, 'TEST_CSB',   'TEST ÇŞİDB Yüksek Fen Kurulu'),
      (1, 'TEST_KGM',   'TEST Karayolları Genel Müdürlüğü'),
      (2, 'TEST_DSI',   'TEST Devlet Su İşleri'),
      (3, 'TEST_TEDAS', 'TEST TEDAŞ (Sentetik)')
  ),
  gen AS (
    SELECT
      gs AS i,
      (gs % 14) AS g_idx,
      (gs % 4)  AS s_idx,
      (gs % 10) AS d_idx,
      ((gs / 7) % 10) AS d2_idx,
      CASE WHEN gs % 25 = 0 THEN 'pasif' ELSE 'aktif' END AS st,
      CASE WHEN gs % 2 = 0 THEN 'yillik' ELSE 'aylik' END AS per
    FROM generate_series(1, 10000) AS gs
  )
INSERT INTO public.position_library (
  poz_no,
  normalize_kod,
  name,
  short_name,
  main_group,
  sub_group,
  unit,
  poz_type,
  source_institution,
  source_year,
  source_document,
  unit_price,
  unit_cost,
  currency,
  technical_spec,
  source_id,
  publication_version_id,
  publication_period,
  price_date,
  classification,
  status,
  is_active,
  is_archived,
  created_by
)
SELECT
  'TEST-' || g.prefix || '.' || lpad(gen.i::text, 5, '0') AS poz_no,
  'TEST' || replace(g.prefix, '.', '') || lpad(gen.i::text, 5, '0') AS normalize_kod,
  '[TEST] ' || g.sub_group || ' - ' || d.txt || ' ' || v.txt || ' (Tip #' || (gen.i % 200) || ')' AS name,
  'TEST ' || g.sub_group || ' #' || gen.i AS short_name,
  g.main_group,
  g.sub_group,
  g.unit,
  'standart',
  sm.inst,
  2026,
  'TEST',
  round((g.base_price * (0.65 + ((gen.i * 37) % 100) / 100.0))::numeric, 2) AS unit_price,
  round((g.base_price * (0.50 + ((gen.i * 37) % 100) / 100.0))::numeric, 2) AS unit_cost,
  'TRY',
  'TEST teknik tarif: ' || d2.txt || ', ' || g.sub_group || ' standartlarına uygun imalat.',
  ps.id,
  spv.id,
  gen.per,
  DATE '2026-01-15',
  'resmi',
  gen.st,
  (gen.st = 'aktif'),
  false,
  'TEST_SEED'
FROM gen
JOIN groups g   ON g.idx = gen.g_idx
JOIN verbs v    ON v.idx = gen.g_idx
JOIN details d  ON d.idx = gen.d_idx
JOIN details d2 ON d2.idx = gen.d2_idx
JOIN src_map sm ON sm.idx = gen.s_idx
JOIN public.position_sources ps ON ps.code = sm.code
JOIN public.source_publication_versions spv
  ON spv.source_id = ps.id
 AND spv.publication_label = 'TEST-' || sm.code || '-2026'
ON CONFLICT (poz_no, source_year) DO NOTHING;

-- 4) 30.000 fiyat versiyonu (her TEST pozuna 2024, 2025, 2026 yılları)
INSERT INTO public.position_price_versions (
  position_id,
  price_year,
  effective_date,
  unit_price,
  currency,
  source_note,
  created_by,
  source_id,
  publication_version_id,
  publication_period,
  previous_price,
  change_type
)
SELECT
  pl.id,
  y.yr,
  make_date(y.yr, 1, 15),
  round((pl.unit_price * y.factor)::numeric, 2),
  'TRY',
  'TEST yıllık fiyat versiyonu ' || y.yr,
  'TEST_SEED',
  pl.source_id,
  spv.id,
  pl.publication_period,
  CASE WHEN y.yr = 2024 THEN NULL ELSE round((pl.unit_price * y.prev_factor)::numeric, 2) END,
  CASE WHEN y.yr = 2024 THEN 'yeni' ELSE 'fiyat_degisti' END
FROM public.position_library pl
JOIN public.position_sources ps ON ps.id = pl.source_id
CROSS JOIN (VALUES
  (2024, 0.58::numeric, NULL::numeric),
  (2025, 0.78::numeric, 0.58::numeric),
  (2026, 1.00::numeric, 0.78::numeric)
) AS y(yr, factor, prev_factor)
JOIN public.source_publication_versions spv
  ON spv.source_id = pl.source_id
 AND spv.publication_label = 'TEST-' || ps.code || '-' || y.yr
WHERE pl.created_by = 'TEST_SEED'
  AND pl.poz_no LIKE 'TEST-%';

ANALYZE public.position_library;
ANALYZE public.position_price_versions;

COMMIT;

-- Doğrulama özeti
SELECT 'position_sources (TEST)' AS tablo, count(*) AS adet FROM public.position_sources WHERE created_by = 'TEST_SEED'
UNION ALL
SELECT 'source_publication_versions (TEST)', count(*) FROM public.source_publication_versions WHERE published_by = 'TEST_SEED'
UNION ALL
SELECT 'position_library (TEST)', count(*) FROM public.position_library WHERE created_by = 'TEST_SEED'
UNION ALL
SELECT 'position_price_versions (TEST)', count(*) FROM public.position_price_versions WHERE created_by = 'TEST_SEED';
