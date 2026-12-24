-- ============================================================================
-- RAUMOPS ERP — ADIM 10B: YEŞİL DEFTER KAYIT MOTORU (033 UP)
-- Kapsam:
--   1. green_book_periods: sözleşme + dönem + taraf (isveren/taseron) başlığı,
--      durum akışı (acik > kontrolde > onayli > hakediste > kilitli)
--   2. green_book_movements: yalnızca onaylı metrajdan beslenen değişmez
--      hareket defteri (elle imalat girişi yok, silme yok)
--   3. DB Değişmezleri:
--      - Çift aktarım kilidi: UQ(metraj_row_id) WHERE NOT is_reversed
--      - Aynı dönem iki hakedişe bağlanamaz: UQ(hakedis_report_id)
--      - Onaysız metraj aktarılamaz (trigger)
--      - Kapalı dönem değiştirilemez (trigger)
--      - Gerekçesiz yeniden açma engeli (trigger)
--      - RLS zorunlu, anon tamamen kapalı
-- Geri alma: 033_green_book_step10.down.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.green_book_periods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE CASCADE,
  period_no INTEGER NOT NULL CHECK (period_no >= 1),
  period_label TEXT NOT NULL DEFAULT '',
  period_start DATE,
  period_end DATE,
  ledger_direction TEXT NOT NULL DEFAULT 'isveren'
    CHECK (ledger_direction IN ('isveren', 'taseron')),
  status TEXT NOT NULL DEFAULT 'acik'
    CHECK (status IN ('acik', 'kontrolde', 'onayli', 'hakediste', 'kilitli')),
  hakedis_report_id UUID,
  submitted_by UUID,
  submitted_at TIMESTAMPTZ,
  approved_by UUID,
  approved_at TIMESTAMPTZ,
  locked_by UUID,
  locked_at TIMESTAMPTZ,
  reopen_reason TEXT NOT NULL DEFAULT '',
  reopened_by UUID,
  reopened_at TIMESTAMPTZ,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_green_book_contract_period_dir UNIQUE (contract_id, period_no, ledger_direction)
);

-- Aynı dönem iki farklı hakedişe bağlanamaz
CREATE UNIQUE INDEX IF NOT EXISTS uq_green_book_period_hakedis
  ON public.green_book_periods(hakedis_report_id)
  WHERE hakedis_report_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_green_book_periods_lookup
  ON public.green_book_periods(company_id, project_id, contract_id, period_no);

CREATE TABLE IF NOT EXISTS public.green_book_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE CASCADE,
  period_id UUID NOT NULL REFERENCES public.green_book_periods(id) ON DELETE RESTRICT,
  contract_position_id UUID NOT NULL REFERENCES public.contract_positions(id) ON DELETE RESTRICT,
  space_id UUID REFERENCES public.spaces(id) ON DELETE RESTRICT,
  metraj_row_id UUID REFERENCES public.hakedis_metraj_rows(id) ON DELETE RESTRICT,
  atasman_id UUID REFERENCES public.metraj_atasman(id) ON DELETE SET NULL,
  movement_kind TEXT NOT NULL
    CHECK (movement_kind IN ('imalat', 'ihzarat_gelen', 'ihzarat_odenen', 'ihzarat_ise_giren', 'duzeltme')),
  quantity NUMERIC(18,4) NOT NULL,
  pursantaj_pct NUMERIC(8,4),
  unit TEXT NOT NULL DEFAULT 'm²',
  effective_date DATE NOT NULL DEFAULT CURRENT_DATE,
  approved_by TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  is_reversed BOOLEAN NOT NULL DEFAULT false,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_green_book_imalat_requires_metraj
    CHECK (movement_kind <> 'imalat' OR metraj_row_id IS NOT NULL),
  CONSTRAINT chk_green_book_duzeltme_requires_reason
    CHECK (movement_kind <> 'duzeltme' OR length(trim(reason)) >= 5)
);

-- Bir onaylı metraj satırı yalnızca BİR KEZ yeşil deftere aktarılabilir
CREATE UNIQUE INDEX IF NOT EXISTS uq_green_book_metraj_once
  ON public.green_book_movements(metraj_row_id)
  WHERE metraj_row_id IS NOT NULL AND NOT is_reversed;

CREATE INDEX IF NOT EXISTS idx_green_book_movements_summary
  ON public.green_book_movements(company_id, contract_id, period_id, contract_position_id);

CREATE INDEX IF NOT EXISTS idx_green_book_movements_space
  ON public.green_book_movements(contract_id, space_id, contract_position_id);

-- ============================================================================
-- TRIGGER 1: YEŞİL DEFTER HAREKET KORUMASI
--   - Kapalı dönemde (onayli, hakediste, kilitli) INSERT / UPDATE / DELETE yasak
--   - Silme her durumda yasak (append-only; düzeltme açık döneme +/- hareketle)
--   - metraj_row_id bağlıysa metraj satırı mutlaka onaylandi ve iptal edilmemiş olmalı
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_guard_green_book_movements()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_period_status TEXT;
  v_metraj_status TEXT;
  v_metraj_cancelled BOOLEAN;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'SILME_YASAK: Yeşil defter hareketi silinemez; açık döneme +/- düzeltme hareketi girin.';
  END IF;

  SELECT status INTO v_period_status
  FROM public.green_book_periods
  WHERE id = NEW.period_id;

  IF v_period_status IS NULL THEN
    RAISE EXCEPTION 'DONEM_BULUNAMADI: Geçersiz green_book_periods.id';
  END IF;

  IF v_period_status IN ('onayli', 'hakediste', 'kilitli') THEN
    RAISE EXCEPTION 'KAPALI_DONEM_DEGISMEZ: % durumundaki döneme hareket eklenemez veya değiştirilemez.', v_period_status;
  END IF;

  IF TG_OP = 'INSERT' AND NEW.metraj_row_id IS NOT NULL THEN
    SELECT approval_status, is_cancelled
      INTO v_metraj_status, v_metraj_cancelled
    FROM public.hakedis_metraj_rows
    WHERE id = NEW.metraj_row_id;

    IF v_metraj_status IS NULL THEN
      RAISE EXCEPTION 'METRAJ_BULUNAMADI: Bağlı metraj satırı bulunamadı.';
    END IF;

    IF v_metraj_cancelled = true OR v_metraj_status <> 'onaylandi' THEN
      RAISE EXCEPTION 'ONAYSIZ_METRAJ_AKTARILAMAZ: Yalnızca onaylı ve iptal edilmemiş metraj satırları aktarılabilir (durum=%).', v_metraj_status;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_green_book_movements ON public.green_book_movements;
CREATE TRIGGER trg_guard_green_book_movements
  BEFORE INSERT OR UPDATE OR DELETE ON public.green_book_movements
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_guard_green_book_movements();

-- ============================================================================
-- TRIGGER 2: YEŞİL DEFTER DÖNEM KORUMASI
--   - Dönem silinemez
--   - Kilitli dönem açılamaz
--   - hakediste -> onayli geri dönüşünde en az 5 karakter gerekçe zorunlu
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_guard_green_book_periods()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'SILME_YASAK: Yeşil defter dönemi silinemez.';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'kilitli' AND NEW.status <> 'kilitli' THEN
      RAISE EXCEPTION 'KILITLI_DONEM_ACILAMAZ: Kilitli dönem değiştirilemez; düzeltme yeni açık döneme +/- hareketle yapılır.';
    END IF;

    IF OLD.status = 'hakediste' AND NEW.status = 'onayli' THEN
      IF length(trim(COALESCE(NEW.reopen_reason, ''))) < 5 THEN
        RAISE EXCEPTION 'GEREKCE_ZORUNLU: Hakediş iptalinde dönemi geri açmak için en az 5 karakter gerekçe zorunludur.';
      END IF;
    END IF;

    NEW.updated_at := now();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_green_book_periods ON public.green_book_periods;
CREATE TRIGGER trg_guard_green_book_periods
  BEFORE UPDATE OR DELETE ON public.green_book_periods
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_guard_green_book_periods();

-- ============================================================================
-- RLS VE YETKİLER (ANON TAMAMEN KAPALI)
-- ============================================================================
ALTER TABLE public.green_book_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.green_book_movements ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.green_book_periods FROM anon;
REVOKE ALL ON TABLE public.green_book_movements FROM anon;

GRANT SELECT, INSERT, UPDATE ON TABLE public.green_book_periods TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.green_book_movements TO authenticated;

DROP POLICY IF EXISTS green_book_periods_company_isolation ON public.green_book_periods;
CREATE POLICY green_book_periods_company_isolation
  ON public.green_book_periods
  FOR ALL
  TO authenticated
  USING (company_id = (auth.jwt() ->> 'company_id')::uuid)
  WITH CHECK (company_id = (auth.jwt() ->> 'company_id')::uuid);

DROP POLICY IF EXISTS green_book_movements_company_isolation ON public.green_book_movements;
CREATE POLICY green_book_movements_company_isolation
  ON public.green_book_movements
  FOR ALL
  TO authenticated
  USING (company_id = (auth.jwt() ->> 'company_id')::uuid)
  WITH CHECK (company_id = (auth.jwt() ->> 'company_id')::uuid);

NOTIFY pgrst, 'reload schema';
