-- ============================================================================
-- RAUMOPS ERP - AKILLI POZ SERTLESTIRME, UC KATMAN VE ATOMIK YAYIM (016)
-- ============================================================================

-- 1. Arama eklentileri (pg_trgm + unaccent)
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- 2. position_library normalize_kod ve indeksleri
ALTER TABLE public.position_library
  ADD COLUMN IF NOT EXISTS normalize_kod TEXT;

UPDATE public.position_library
SET normalize_kod = UPPER(REGEXP_REPLACE(COALESCE(poz_no, ''), '\s+', '', 'g'))
WHERE normalize_kod IS NULL;

CREATE INDEX IF NOT EXISTS idx_position_library_norm_kod ON public.position_library(normalize_kod);
CREATE INDEX IF NOT EXISTS idx_position_library_name_trgm ON public.position_library USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_position_library_pozno_trgm ON public.position_library USING gin (poz_no gin_trgm_ops);

-- 3. Standart imalat (work_items) -> position_library opsiyonel FK (Bolum 0.3 madde 1)
ALTER TABLE public.work_items
  ADD COLUMN IF NOT EXISTS position_id UUID REFERENCES public.position_library(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_work_items_position_id ON public.work_items(position_id);

-- 4. UC KATMAN KURALI: project_positions (anlik goruntu / snapshot tablosu)
CREATE TABLE IF NOT EXISTS public.project_positions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  position_id UUID NOT NULL REFERENCES public.position_library(id) ON DELETE RESTRICT,
  price_version_id UUID REFERENCES public.position_price_versions(id) ON DELETE RESTRICT,
  analysis_revision_id UUID REFERENCES public.position_analyses(id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  description TEXT NOT NULL,
  unit TEXT NOT NULL,
  unit_price NUMERIC(18,4) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'TRY',
  vat_status TEXT NOT NULL DEFAULT 'haric',
  snapshot_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by TEXT DEFAULT '',
  UNIQUE (project_id, position_id, price_version_id)
);

ALTER TABLE public.project_positions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.project_positions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.project_positions TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'project_positions' AND policyname = 'project_positions_select_active') THEN
    CREATE POLICY project_positions_select_active ON public.project_positions FOR SELECT TO authenticated USING ((SELECT private.has_active_access()));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'project_positions' AND policyname = 'project_positions_insert_active') THEN
    CREATE POLICY project_positions_insert_active ON public.project_positions FOR INSERT TO authenticated WITH CHECK ((SELECT private.has_active_access()));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'project_positions' AND policyname = 'project_positions_update_active') THEN
    CREATE POLICY project_positions_update_active ON public.project_positions FOR UPDATE TO authenticated USING ((SELECT private.has_active_access())) WITH CHECK ((SELECT private.has_active_access()));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'project_positions' AND policyname = 'project_positions_delete_active') THEN
    CREATE POLICY project_positions_delete_active ON public.project_positions FOR DELETE TO authenticated USING ((SELECT private.has_active_access()));
  END IF;
END
$$;

-- 5. DEGISMEZLIK (IMMUTABILITY) TRIGGER'LARI
CREATE OR REPLACE FUNCTION public.prevent_immutable_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Bu kayit degismezdir (immutable): % islemi yasaktir.', TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_immutable_position_price_versions ON public.position_price_versions;
CREATE TRIGGER trg_immutable_position_price_versions
  BEFORE UPDATE OR DELETE ON public.position_price_versions
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_immutable_mutation();

DROP TRIGGER IF EXISTS trg_immutable_position_usage_history ON public.position_usage_history;
CREATE TRIGGER trg_immutable_position_usage_history
  BEFORE UPDATE OR DELETE ON public.position_usage_history
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_immutable_mutation();

-- 6. position_library normalize_kod otomatik senkronizasyonu
CREATE OR REPLACE FUNCTION public.sync_position_normalize_kod()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.normalize_kod := UPPER(REGEXP_REPLACE(COALESCE(NEW.poz_no, ''), '\s+', '', 'g'));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_position_normalize_kod ON public.position_library;
CREATE TRIGGER trg_sync_position_normalize_kod
  BEFORE INSERT OR UPDATE OF poz_no ON public.position_library
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_position_normalize_kod();

-- 7. ATOMIK YAYIM RPC (Tek Transaction + %5 Hata Esigi + Mapping Uyarisi)
CREATE OR REPLACE FUNCTION public.publish_staging_updates(
  p_job_id UUID,
  p_staging_ids UUID[],
  p_publisher TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_job RECORD;
  v_err_ratio NUMERIC := 0;
  v_row RECORD;
  v_pub_id UUID;
  v_new_pos_id UUID;
  v_applied INT := 0;
  v_new_count INT := 0;
  v_updated_count INT := 0;
BEGIN
  IF NOT private.has_active_access() THEN
    RAISE EXCEPTION 'Yetkisiz erisim.';
  END IF;

  SELECT * INTO v_job FROM public.source_import_jobs WHERE id = p_job_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Aktarim isi bulunamadi: %', p_job_id;
  END IF;

  IF COALESCE(v_job.total_rows, 0) > 0 THEN
    v_err_ratio := COALESCE(v_job.error_count, 0)::numeric / v_job.total_rows::numeric;
    IF v_err_ratio > 0.05 THEN
      RAISE EXCEPTION 'Hata orani %%5 esigini asti (%%%): yayim engellendi.', ROUND(v_err_ratio * 100, 1);
    END IF;
  END IF;

  IF v_job.source_id IS NOT NULL THEN
    INSERT INTO public.source_publication_versions (
      source_id, publication_year, publication_period, publication_label,
      content_hash, file_name, file_format, total_rows, status, published_by, published_at
    ) VALUES (
      v_job.source_id,
      EXTRACT(YEAR FROM now())::int,
      'yillik',
      COALESCE(NULLIF(v_job.file_name, ''), 'Yayim ' || TO_CHAR(now(), 'YYYY-MM-DD')),
      COALESCE(v_job.content_hash, ''),
      COALESCE(v_job.file_name, ''),
      COALESCE(v_job.file_format, 'xlsx'),
      COALESCE(v_job.total_rows, 0),
      'yayimlandi',
      p_publisher,
      now()
    ) RETURNING id INTO v_pub_id;
  END IF;

  FOR v_row IN
    SELECT * FROM public.position_import_staging
    WHERE import_job_id = p_job_id
      AND review_status <> 'uygulandi'
      AND (p_staging_ids IS NULL OR id = ANY(p_staging_ids))
    FOR UPDATE
  LOOP
    IF v_row.change_type = 'yeni' THEN
      INSERT INTO public.position_library (
        poz_no, name, main_group, unit, poz_type, classification, status,
        price_method, source_id, source_year, publication_period,
        unit_price, unit_cost, technical_spec, created_by
      ) VALUES (
        v_row.poz_no, v_row.new_name, COALESCE(NULLIF(v_row.work_group, ''), 'İnşaat'),
        COALESCE(NULLIF(v_row.new_unit, ''), 'adet'), 'standart', 'resmi', 'aktif',
        'resmi_kaynak', v_row.source_id, v_row.publication_year, v_row.publication_period,
        COALESCE(v_row.new_price, 0), COALESCE(v_row.new_price, 0),
        COALESCE(v_row.technical_spec, ''), p_publisher
      ) RETURNING id INTO v_new_pos_id;

      INSERT INTO public.position_price_versions (
        position_id, source_id, publication_version_id, price_year, publication_period,
        effective_date, unit_price, change_type, source_note, created_by
      ) VALUES (
        v_new_pos_id, v_row.source_id, v_pub_id, v_row.publication_year, v_row.publication_period,
        CURRENT_DATE, COALESCE(v_row.new_price, 0), 'yeni', 'Atomik yayim', p_publisher
      );

      v_new_count := v_new_count + 1;
      v_applied := v_applied + 1;
    ELSIF v_row.existing_position_id IS NOT NULL
      AND v_row.change_type IN ('fiyat_degisti', 'aciklama_degisti', 'birim_degisti')
    THEN
      INSERT INTO public.position_price_versions (
        position_id, source_id, publication_version_id, price_year, publication_period,
        effective_date, previous_price, unit_price, change_type, source_note, created_by
      ) VALUES (
        v_row.existing_position_id, v_row.source_id, v_pub_id, v_row.publication_year,
        v_row.publication_period, CURRENT_DATE, v_row.old_price,
        COALESCE(v_row.new_price, 0), v_row.change_type, 'Atomik yayim', p_publisher
      );

      UPDATE public.position_library
      SET name = COALESCE(NULLIF(v_row.new_name, ''), name),
          unit = COALESCE(NULLIF(v_row.new_unit, ''), unit),
          unit_price = COALESCE(v_row.new_price, unit_price),
          source_year = v_row.publication_year,
          publication_period = v_row.publication_period,
          updated_at = now()
      WHERE id = v_row.existing_position_id;

      UPDATE public.position_mappings
      SET has_source_change_alert = true,
          source_change_note = v_row.poz_no || ' kaynak pozu guncellendi (' || v_row.change_type || ')',
          updated_at = now()
      WHERE official_position_id = v_row.existing_position_id;

      v_updated_count := v_updated_count + 1;
      v_applied := v_applied + 1;
    END IF;

    UPDATE public.position_import_staging
    SET review_status = 'uygulandi'
    WHERE id = v_row.id;

    INSERT INTO public.position_change_logs (
      position_id, source_id, poz_no, action, change_summary, old_value, new_value, changed_by
    ) VALUES (
      COALESCE(v_row.existing_position_id, v_new_pos_id),
      v_row.source_id,
      v_row.poz_no,
      'publish_' || v_row.change_type,
      'Atomik transaction ile yayimlandi (onayli butceler degistirilmedi).',
      jsonb_build_object('name', v_row.old_name, 'unit', v_row.old_unit, 'price', v_row.old_price),
      jsonb_build_object('name', v_row.new_name, 'unit', v_row.new_unit, 'price', v_row.new_price),
      p_publisher
    );
  END LOOP;

  IF v_pub_id IS NOT NULL THEN
    UPDATE public.source_publication_versions
    SET new_count = v_new_count, updated_count = v_updated_count
    WHERE id = v_pub_id;
  END IF;

  UPDATE public.source_import_jobs
  SET status = 'tamamlandi', completed_at = now()
  WHERE id = p_job_id;

  RETURN jsonb_build_object(
    'success', true,
    'publication_version_id', v_pub_id,
    'applied', v_applied,
    'new_count', v_new_count,
    'updated_count', v_updated_count
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.publish_staging_updates(UUID, UUID[], TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_staging_updates(UUID, UUID[], TEXT) TO authenticated;
