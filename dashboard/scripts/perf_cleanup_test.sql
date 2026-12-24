-- =============================================================================
-- RaumOps ERP — Poz Yönetimi TEST Seed Temizleme Betiği
-- Yalnızca created_by = 'TEST_SEED' / published_by = 'TEST_SEED' ve 'TEST-%'
-- etiketli sentetik seed verilerini siler; diğer hiçbir veriye dokunmaz.
--
-- UYARI: position_price_versions üzerinde immutability trigger vardır.
--        Bu betiği SADECE izole test veritabanında çalıştırın!
-- =============================================================================

BEGIN;

-- 1) İmmutability trigger'ı yalnızca bu transaction içinde devre dışı bırak
ALTER TABLE public.position_price_versions DISABLE TRIGGER trg_immutable_position_price_versions;

-- 2) Yalnızca TEST_SEED fiyat versiyonlarını sil
DELETE FROM public.position_price_versions
WHERE created_by = 'TEST_SEED'
  AND source_note LIKE 'TEST %';

-- 3) Trigger'ı hemen tekrar etkinleştir
ALTER TABLE public.position_price_versions ENABLE TRIGGER trg_immutable_position_price_versions;

-- 4) Yalnızca TEST_SEED pozlarını sil
DELETE FROM public.position_library
WHERE created_by = 'TEST_SEED'
  AND poz_no LIKE 'TEST-%';

-- 5) Yalnızca TEST_SEED yayın versiyonlarını sil
DELETE FROM public.source_publication_versions
WHERE published_by = 'TEST_SEED'
  AND publication_label LIKE 'TEST-%';

-- 6) Yalnızca TEST_SEED kaynak kurumlarını sil
DELETE FROM public.position_sources
WHERE created_by = 'TEST_SEED'
  AND code LIKE 'TEST_%';

COMMIT;

-- Doğrulama çıktısı: Kalan TEST kayıtları (0 olmalı) ve korunmuş diğer kayıtlar
SELECT 'Kalan TEST position_sources' AS kontrol, count(*) AS adet FROM public.position_sources WHERE created_by = 'TEST_SEED'
UNION ALL
SELECT 'Kalan TEST source_publication_versions', count(*) FROM public.source_publication_versions WHERE published_by = 'TEST_SEED'
UNION ALL
SELECT 'Kalan TEST position_library', count(*) FROM public.position_library WHERE created_by = 'TEST_SEED'
UNION ALL
SELECT 'Kalan TEST position_price_versions', count(*) FROM public.position_price_versions WHERE created_by = 'TEST_SEED'
UNION ALL
SELECT 'Korunan (non-TEST) position_library', count(*) FROM public.position_library WHERE coalesce(created_by, '') <> 'TEST_SEED'
UNION ALL
SELECT 'Korunan (non-TEST) position_price_versions', count(*) FROM public.position_price_versions WHERE coalesce(created_by, '') <> 'TEST_SEED';
