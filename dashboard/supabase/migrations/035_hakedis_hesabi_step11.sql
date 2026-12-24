-- ============================================================================
-- RAUMOPS ERP — ADIM 11B: HAKEDİŞ HESABI & DEĞİŞMEZ KİLİT TRİGGER'LARI (035 UP)
-- Kapsam:
--   1. hakedis_reports (Arka Kapak A-G, kilitli JSONB snapshot, ihtirazi kayıt,
--      önceki hakediş zinciri, işveren/taşeron ayrımı, RLS + anon kapalı)
--   2. hakedis_lines (Çarşaf satırları, GENERATED cumulative_qty, iş grubu)
--   3. hakedis_deduction_lines (Sıralı, parametreli kesinti/mahsup satırları)
--   4. Sıkı PostgreSQL ERRCODE'lu trigger'lar:
--      - trg_guard_hakedis_reports (kilitli hakediş koruması, durum makinesi,
--        snapshot zorunluluğu, silme yasağı)
--      - trg_guard_hakedis_children (onaylı hakediş satır/kesinti kilidi)
--      - fn_guard_green_book_movements güncellemesi (sözleşme eşleşmesi,
--        ataşman onay kontrolü ve kilitli hakediş dönem koruması)
-- Geri alma: 035_hakedis_hesabi_step11.down.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.hakedis_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE RESTRICT,
  green_book_period_id UUID NOT NULL REFERENCES public.green_book_periods(id) ON DELETE RESTRICT,
  prev_hakedis_id UUID REFERENCES public.hakedis_reports(id) ON DELETE RESTRICT,
  period_no INTEGER NOT NULL CHECK (period_no >= 1),
  period_start DATE,
  period_end DATE,
  ledger_direction TEXT NOT NULL DEFAULT 'isveren'
    CHECK (ledger_direction IN ('isveren', 'taseron')),
  contract_type TEXT NOT NULL DEFAULT 'birim_fiyat'
    CHECK (contract_type IN ('birim_fiyat', 'goturu', 'maliyet_arti_kar', 'karma')),
  currency CHAR(3) NOT NULL DEFAULT 'TRY',
  status TEXT NOT NULL DEFAULT 'taslak'
    CHECK (status IN ('taslak', 'kontrolde', 'iade', 'onayli', 'faturalandi', 'odendi', 'iptal')),

  -- Arka Kapak (docs/SOZLUK.md ile birebir)
  amount_a1_imalat NUMERIC(18, 2) NOT NULL DEFAULT 0,
  amount_a2_ihzarat NUMERIC(18, 2) NOT NULL DEFAULT 0,
  amount_a NUMERIC(18, 2) NOT NULL DEFAULT 0,
  amount_b NUMERIC(18, 2) NOT NULL DEFAULT 0,
  amount_c NUMERIC(18, 2) NOT NULL DEFAULT 0,
  amount_d NUMERIC(18, 2) NOT NULL DEFAULT 0,
  amount_e NUMERIC(18, 2) NOT NULL DEFAULT 0,
  amount_f NUMERIC(18, 2) NOT NULL DEFAULT 0,
  amount_g NUMERIC(18, 2) NOT NULL DEFAULT 0,
  total_deductions NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (total_deductions >= 0),
  net_payable NUMERIC(18, 2) NOT NULL DEFAULT 0,

  is_deductions_draft BOOLEAN NOT NULL DEFAULT true,
  is_negative_payment BOOLEAN NOT NULL DEFAULT false,
  reconciliation_ok BOOLEAN NOT NULL DEFAULT false,
  reservation_note TEXT NOT NULL DEFAULT '',
  locked_snapshot_json JSONB,
  approved_by UUID,
  approved_at TIMESTAMPTZ,
  locked_at TIMESTAMPTZ,
  return_reason TEXT NOT NULL DEFAULT '',
  cancel_reason TEXT NOT NULL DEFAULT '',
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_hakedis_period_dates CHECK (period_end IS NULL OR period_start IS NULL OR period_end >= period_start),
  CONSTRAINT chk_hakedis_approval_snapshot CHECK (
    status NOT IN ('onayli', 'faturalandi', 'odendi')
    OR (locked_snapshot_json IS NOT NULL AND approved_by IS NOT NULL AND approved_at IS NOT NULL)
  )
);

-- Aynı kapalı yeşil defter dönemi iki aktif hakedişe bağlanamaz
CREATE UNIQUE INDEX IF NOT EXISTS uq_hakedis_green_book_period
  ON public.hakedis_reports(green_book_period_id)
  WHERE status <> 'iptal';

-- Aynı sözleşme + dönem + taraf için tek aktif hakediş
CREATE UNIQUE INDEX IF NOT EXISTS uq_hakedis_contract_period_dir
  ON public.hakedis_reports(contract_id, period_no, ledger_direction)
  WHERE status <> 'iptal';

CREATE INDEX IF NOT EXISTS idx_hakedis_reports_lookup
  ON public.hakedis_reports(company_id, project_id, contract_id, period_no);

CREATE TABLE IF NOT EXISTS public.hakedis_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  hakedis_id UUID NOT NULL REFERENCES public.hakedis_reports(id) ON DELETE CASCADE,
  contract_position_id UUID NOT NULL REFERENCES public.contract_positions(id) ON DELETE RESTRICT,
  work_group TEXT NOT NULL DEFAULT 'Genel',
  poz_code TEXT NOT NULL,
  description TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'm²',
  line_calc_type TEXT NOT NULL DEFAULT 'birim_fiyat'
    CHECK (line_calc_type IN ('birim_fiyat', 'goturu', 'maliyet_arti_kar')),
  is_new_unit_price BOOLEAN NOT NULL DEFAULT false,
  is_free_item BOOLEAN NOT NULL DEFAULT false,
  contract_qty NUMERIC(18, 4) NOT NULL DEFAULT 0,
  prev_qty NUMERIC(18, 4) NOT NULL DEFAULT 0,
  current_qty NUMERIC(18, 4) NOT NULL DEFAULT 0,
  cumulative_qty NUMERIC(18, 4) GENERATED ALWAYS AS (prev_qty + current_qty) STORED,
  unit_price NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  pursantaj_prev_pct NUMERIC(8, 4) NOT NULL DEFAULT 0,
  pursantaj_cum_pct NUMERIC(8, 4) NOT NULL DEFAULT 0,
  prev_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  cumulative_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  current_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
  ihzarat_gelen NUMERIC(18, 4) NOT NULL DEFAULT 0,
  ihzarat_odenen NUMERIC(18, 4) NOT NULL DEFAULT 0,
  ihzarat_ise_giren NUMERIC(18, 4) NOT NULL DEFAULT 0,
  ihzarat_kalan NUMERIC(18, 4) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_hakedis_line_pos UNIQUE (hakedis_id, contract_position_id),
  CONSTRAINT chk_hakedis_line_birim_rounding CHECK (
    line_calc_type <> 'birim_fiyat'
    OR cumulative_amount = ROUND((prev_qty + current_qty) * unit_price, 2)
  )
);

CREATE INDEX IF NOT EXISTS idx_hakedis_lines_report
  ON public.hakedis_lines(hakedis_id, work_group);

CREATE TABLE IF NOT EXISTS public.hakedis_deduction_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  hakedis_id UUID NOT NULL REFERENCES public.hakedis_reports(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 1,
  deduction_code TEXT NOT NULL
    CHECK (deduction_code IN (
      'kdv_tevkifat', 'stopaj', 'damga', 'avans_mahsup',
      'teminat', 'revize_fiyat', 'malzeme_mahsup', 'ceza', 'diger'
    )),
  label TEXT NOT NULL,
  ref_module_id UUID,
  base_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (base_amount >= 0),
  rate NUMERIC(10, 6) NOT NULL DEFAULT 0 CHECK (rate >= 0 AND rate <= 1),
  amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  legal_basis TEXT NOT NULL DEFAULT '',
  param_version TEXT NOT NULL DEFAULT 'TASLAK',
  is_draft BOOLEAN NOT NULL DEFAULT true,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hakedis_deductions_report
  ON public.hakedis_deduction_lines(hakedis_id, sort_order);

-- ============================================================================
-- TRIGGER 1: HAKEDIS_REPORTS — KİLİT, DURUM MAKİNESİ VE SNAPSHOT KORUMASI
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_guard_hakedis_reports()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_allowed_next BOOLEAN := false;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Hakediş kaydı (period_no=%, contract_id=%) silinemez; silme yerine iptal kullanın.',
      OLD.period_no, OLD.contract_id
      USING ERRCODE = 'restrict_violation';
  END IF;

  -- Onaylı / Faturalandı / Ödendi hakedişte finansal ve kimlik sütunları kilitlidir
  IF OLD.status IN ('onayli', 'faturalandi', 'odendi') THEN
    IF NEW.contract_id IS DISTINCT FROM OLD.contract_id
       OR NEW.green_book_period_id IS DISTINCT FROM OLD.green_book_period_id
       OR NEW.period_no IS DISTINCT FROM OLD.period_no
       OR NEW.prev_hakedis_id IS DISTINCT FROM OLD.prev_hakedis_id
       OR NEW.amount_a1_imalat IS DISTINCT FROM OLD.amount_a1_imalat
       OR NEW.amount_a2_ihzarat IS DISTINCT FROM OLD.amount_a2_ihzarat
       OR NEW.amount_a IS DISTINCT FROM OLD.amount_a
       OR NEW.amount_b IS DISTINCT FROM OLD.amount_b
       OR NEW.amount_c IS DISTINCT FROM OLD.amount_c
       OR NEW.amount_d IS DISTINCT FROM OLD.amount_d
       OR NEW.amount_e IS DISTINCT FROM OLD.amount_e
       OR NEW.amount_f IS DISTINCT FROM OLD.amount_f
       OR NEW.amount_g IS DISTINCT FROM OLD.amount_g
       OR NEW.total_deductions IS DISTINCT FROM OLD.total_deductions
       OR NEW.net_payable IS DISTINCT FROM OLD.net_payable
       OR NEW.locked_snapshot_json IS DISTINCT FROM OLD.locked_snapshot_json
    THEN
      RAISE EXCEPTION 'Onaylı/kilitli hakediş (period_no=%, contract_id=%) güncellenemez; düzeltme sonraki hakedişte yapılır.',
        OLD.period_no, OLD.contract_id
        USING ERRCODE = 'restrict_violation';
    END IF;
  END IF;

  -- Durum geçiş makinesi
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    v_allowed_next := CASE OLD.status
      WHEN 'taslak'      THEN NEW.status IN ('kontrolde', 'iptal')
      WHEN 'kontrolde'   THEN NEW.status IN ('onayli', 'iade')
      WHEN 'iade'        THEN NEW.status IN ('kontrolde', 'taslak', 'iptal')
      WHEN 'onayli'      THEN NEW.status IN ('faturalandi')
      WHEN 'faturalandi' THEN NEW.status IN ('odendi')
      ELSE false
    END;

    IF NOT v_allowed_next THEN
      RAISE EXCEPTION 'Geçersiz hakediş durum geçişi: % -> %',
        OLD.status, NEW.status
        USING ERRCODE = 'check_violation';
    END IF;

    IF NEW.status = 'onayli' THEN
      IF NEW.locked_snapshot_json IS NULL OR NEW.approved_by IS NULL OR NEW.approved_at IS NULL THEN
        RAISE EXCEPTION 'Hakediş onaylanırken locked_snapshot_json, approved_by ve approved_at zorunludur.'
          USING ERRCODE = 'not_null_violation';
      END IF;
      IF NEW.locked_at IS NULL THEN
        NEW.locked_at := now();
      END IF;
    END IF;

    IF NEW.status = 'iade' AND length(trim(COALESCE(NEW.return_reason, ''))) < 5 THEN
      RAISE EXCEPTION 'Hakediş iade edilirken en az 5 karakter gerekçe zorunludur.'
        USING ERRCODE = 'check_violation';
    END IF;

    IF NEW.status = 'iptal' AND length(trim(COALESCE(NEW.cancel_reason, ''))) < 5 THEN
      RAISE EXCEPTION 'Hakediş iptal edilirken en az 5 karakter gerekçe zorunludur.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_hakedis_reports ON public.hakedis_reports;
CREATE TRIGGER trg_guard_hakedis_reports
  BEFORE UPDATE OR DELETE ON public.hakedis_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_guard_hakedis_reports();

-- ============================================================================
-- TRIGGER 2: HAKEDIS_LINES & HAKEDIS_DEDUCTION_LINES — ONAYLI HAKEDİŞ KİLİDİ
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_guard_hakedis_children()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_hakedis_id UUID;
  v_status TEXT;
BEGIN
  v_hakedis_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.hakedis_id ELSE NEW.hakedis_id END;
  SELECT status INTO v_status FROM public.hakedis_reports WHERE id = v_hakedis_id;

  IF v_status IN ('onayli', 'faturalandi', 'odendi') THEN
    RAISE EXCEPTION 'Onaylı/kilitli hakedişin (%) satır veya kesinti kayıtları değiştirilemez/silinemez.',
      v_status
      USING ERRCODE = 'restrict_violation';
  END IF;

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_hakedis_lines ON public.hakedis_lines;
CREATE TRIGGER trg_guard_hakedis_lines
  BEFORE INSERT OR UPDATE OR DELETE ON public.hakedis_lines
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_guard_hakedis_children();

DROP TRIGGER IF EXISTS trg_guard_hakedis_deduction_lines ON public.hakedis_deduction_lines;
CREATE TRIGGER trg_guard_hakedis_deduction_lines
  BEFORE INSERT OR UPDATE OR DELETE ON public.hakedis_deduction_lines
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_guard_hakedis_children();

-- ============================================================================
-- TRIGGER 3: GREEN_BOOK_MOVEMENTS GÜÇLENDİRME
--   - Sözleşme eşleşmesi (metraj.contract_id = movement.contract_id)
--   - Ataşman bağlıysa atasman.status = 'onaylandi' ve sözleşme eşleşmesi
--   - Bağlı hakediş onaylı/kilitliyse yeşil defter hareketi yazılamaz
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_guard_green_book_movements()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_period_status TEXT;
  v_metraj_status TEXT;
  v_metraj_cancelled BOOLEAN;
  v_metraj_contract_id UUID;
  v_att_status TEXT;
  v_att_contract_id UUID;
  v_locked_hak_count INT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'SILME_YASAK: Yeşil defter hareketi silinemez; açık döneme +/- düzeltme hareketi girin.'
      USING ERRCODE = 'restrict_violation';
  END IF;

  SELECT status INTO v_period_status
  FROM public.green_book_periods
  WHERE id = NEW.period_id;

  IF v_period_status IS NULL THEN
    RAISE EXCEPTION 'DONEM_BULUNAMADI: Geçersiz green_book_periods.id'
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF v_period_status IN ('onayli', 'hakediste', 'kilitli') THEN
    RAISE EXCEPTION 'KAPALI_DONEM_DEGISMEZ: % durumundaki döneme hareket eklenemez veya değiştirilemez.', v_period_status
      USING ERRCODE = 'restrict_violation';
  END IF;

  SELECT count(*) INTO v_locked_hak_count
  FROM public.hakedis_reports
  WHERE green_book_period_id = NEW.period_id
    AND status IN ('onayli', 'faturalandi', 'odendi');

  IF v_locked_hak_count > 0 THEN
    RAISE EXCEPTION 'KILITLI_HAKEDIS_DONEMI: Onaylı/kilitli hakedişe bağlı yeşil defter dönemine kayıt yazılamaz.'
      USING ERRCODE = 'restrict_violation';
  END IF;

  IF TG_OP = 'INSERT' AND NEW.metraj_row_id IS NOT NULL THEN
    SELECT approval_status, is_cancelled, contract_id
      INTO v_metraj_status, v_metraj_cancelled, v_metraj_contract_id
    FROM public.hakedis_metraj_rows
    WHERE id = NEW.metraj_row_id;

    IF v_metraj_status IS NULL THEN
      RAISE EXCEPTION 'METRAJ_BULUNAMADI: Bağlı metraj satırı bulunamadı.'
        USING ERRCODE = 'foreign_key_violation';
    END IF;

    IF v_metraj_contract_id IS DISTINCT FROM NEW.contract_id THEN
      RAISE EXCEPTION 'SOZLESME_UYUSMAZLIGI: Yeşil defter sözleşmesi ile metraj sözleşmesi uyuşmuyor.'
        USING ERRCODE = 'check_violation';
    END IF;

    IF v_metraj_cancelled = true OR v_metraj_status <> 'onaylandi' THEN
      RAISE EXCEPTION 'ONAYSIZ_METRAJ_AKTARILAMAZ: Yalnızca onaylı ve iptal edilmemiş metraj satırları aktarılabilir (durum=%).', v_metraj_status
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF TG_OP = 'INSERT' AND NEW.atasman_id IS NOT NULL THEN
    SELECT status, contract_id
      INTO v_att_status, v_att_contract_id
    FROM public.metraj_atasman
    WHERE id = NEW.atasman_id;

    IF v_att_status IS NULL THEN
      RAISE EXCEPTION 'ATASMAN_BULUNAMADI: Bağlı ataşman bulunamadı.'
        USING ERRCODE = 'foreign_key_violation';
    END IF;

    IF v_att_contract_id IS DISTINCT FROM NEW.contract_id THEN
      RAISE EXCEPTION 'SOZLESME_UYUSMAZLIGI: Yeşil defter sözleşmesi ile ataşman sözleşmesi uyuşmuyor.'
        USING ERRCODE = 'check_violation';
    END IF;

    IF v_att_status <> 'onaylandi' THEN
      RAISE EXCEPTION 'ONAYSIZ_ATASMAN_AKTARILAMAZ: Onaylanmamış ataşman (durum=%) yeşil deftere aktarılamaz.', v_att_status
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- ============================================================================
-- RLS VE YETKİLER (ANON TAMAMEN KAPALI)
-- ============================================================================
ALTER TABLE public.hakedis_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hakedis_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hakedis_deduction_lines ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.hakedis_reports FROM anon;
REVOKE ALL ON TABLE public.hakedis_lines FROM anon;
REVOKE ALL ON TABLE public.hakedis_deduction_lines FROM anon;

GRANT SELECT, INSERT, UPDATE ON TABLE public.hakedis_reports TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.hakedis_lines TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.hakedis_deduction_lines TO authenticated;

DROP POLICY IF EXISTS hakedis_reports_company_isolation ON public.hakedis_reports;
CREATE POLICY hakedis_reports_company_isolation
  ON public.hakedis_reports FOR ALL TO authenticated
  USING (company_id = (auth.jwt() ->> 'company_id')::uuid)
  WITH CHECK (company_id = (auth.jwt() ->> 'company_id')::uuid);

DROP POLICY IF EXISTS hakedis_lines_company_isolation ON public.hakedis_lines;
CREATE POLICY hakedis_lines_company_isolation
  ON public.hakedis_lines FOR ALL TO authenticated
  USING (company_id = (auth.jwt() ->> 'company_id')::uuid)
  WITH CHECK (company_id = (auth.jwt() ->> 'company_id')::uuid);

DROP POLICY IF EXISTS hakedis_deduction_lines_company_isolation ON public.hakedis_deduction_lines;
CREATE POLICY hakedis_deduction_lines_company_isolation
  ON public.hakedis_deduction_lines FOR ALL TO authenticated
  USING (company_id = (auth.jwt() ->> 'company_id')::uuid)
  WITH CHECK (company_id = (auth.jwt() ->> 'company_id')::uuid);

NOTIFY pgrst, 'reload schema';
