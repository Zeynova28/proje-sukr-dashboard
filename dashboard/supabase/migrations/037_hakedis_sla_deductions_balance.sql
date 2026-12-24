-- ============================================================================
-- RAUMOPS ERP — HAKEDİŞ SLA, ONAY LOGU, KESİNTİ/MAHSUP BAKİYE DEVRİ &
-- AKTARILMIŞ ATAŞMAN GERİ ALIM ENGELİ (037 UP)
-- Mevcut raumops.com tablolarına hizalıdır (sıfır çift tablo):
--   erp_contracts, contract_positions, metraj_atasman, hakedis_metraj_rows,
--   green_book_periods, green_book_movements, hakedis_reports, hakedis_lines,
--   hakedis_deduction_lines, tax_deduction_parameters, audit_logs.
-- Geri alma: 037_hakedis_sla_deductions_balance.down.sql
-- ============================================================================

-- 1. GREEN_BOOK_MOVEMENTS: NORMAL / MINHA / REVISION_ADJUST İŞ TİPİ
ALTER TABLE public.green_book_movements
  ADD COLUMN IF NOT EXISTS entry_type TEXT NOT NULL DEFAULT 'NORMAL'
    CHECK (entry_type IN ('NORMAL', 'MINHA', 'REVISION_ADJUST'));

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_gb_entry_type_sign') THEN
    ALTER TABLE public.green_book_movements
      ADD CONSTRAINT chk_gb_entry_type_sign
      CHECK (
        (entry_type = 'MINHA' AND quantity < 0)
        OR (entry_type IN ('NORMAL', 'REVISION_ADJUST') AND quantity <> 0)
      );
  END IF;
END $$;

-- 2. YAPILANDIRILABİLİR SLA KURALLARI & TATİL TAKVİMİ (SABİT SİHİRLİ SAYI YOK)
CREATE TABLE IF NOT EXISTS public.sla_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('hakedis_reports', 'metraj_atasman', 'green_book_periods')),
  stage_status TEXT NOT NULL,
  warning_hours NUMERIC(8, 2) NOT NULL CHECK (warning_hours > 0),
  breach_hours NUMERIC(8, 2) NOT NULL CHECK (breach_hours > warning_hours),
  business_days_only BOOLEAN NOT NULL DEFAULT true,
  escalation_role TEXT NOT NULL DEFAULT 'patron',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_sla_rule_company_entity_stage UNIQUE (company_id, entity_type, stage_status)
);

CREATE TABLE IF NOT EXISTS public.sla_holidays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  holiday_date DATE NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_sla_holiday_company_date UNIQUE (company_id, holiday_date)
);

-- 3. DEĞİŞTİRİLEMEZ ONAY & SLA SÜREÇ LOGU (APPROVAL_LOGS)
CREATE TABLE IF NOT EXISTS public.approval_logs (
  id BIGSERIAL PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('hakedis_reports', 'metraj_atasman', 'green_book_periods')),
  entity_id UUID NOT NULL,
  from_status TEXT NOT NULL DEFAULT '',
  to_status TEXT NOT NULL,
  action_type TEXT NOT NULL DEFAULT 'TRANSITION' CHECK (action_type IN ('TRANSITION', 'ESCALATE', 'LOCK')),
  actor_id UUID NOT NULL,
  actor_role TEXT NOT NULL DEFAULT '',
  entered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ,
  sla_rule_id UUID REFERENCES public.sla_rules(id) ON DELETE SET NULL,
  sla_state_at_decision TEXT CHECK (sla_state_at_decision IS NULL OR sla_state_at_decision IN ('ZAMANINDA', 'RISKTE', 'SLA_ASILDI')),
  escalated_to_role TEXT,
  reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_approval_logs_entity
  ON public.approval_logs(company_id, entity_type, entity_id, entered_at DESC);

-- 4. DÖNEMLİK BAKİYE DEVİRLİ KESİNTİ & MAHSUP HAREKET TABLOLARI
CREATE TABLE IF NOT EXISTS public.contract_advance_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE RESTRICT,
  hakedis_id UUID REFERENCES public.hakedis_reports(id) ON DELETE RESTRICT,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('acilis', 'verilen', 'mahsup', 'iade')),
  amount NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
  movement_date DATE NOT NULL DEFAULT CURRENT_DATE,
  evidence_ref TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_advance_mahsup_per_hakedis
  ON public.contract_advance_movements(hakedis_id)
  WHERE movement_type = 'mahsup' AND hakedis_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.contract_bond_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE RESTRICT,
  bond_id UUID REFERENCES public.contract_bonds(id) ON DELETE SET NULL,
  hakedis_id UUID REFERENCES public.hakedis_reports(id) ON DELETE RESTRICT,
  bond_kind TEXT NOT NULL DEFAULT 'nakit_teminat' CHECK (bond_kind IN ('nakit_teminat', 'teminat_mektubu')),
  movement_type TEXT NOT NULL CHECK (movement_type IN ('acilis', 'tutulan', 'mahsup', 'iade', 'irad')),
  amount NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
  movement_date DATE NOT NULL DEFAULT CURRENT_DATE,
  evidence_ref TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.contract_material_offsets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE RESTRICT,
  hakedis_id UUID NOT NULL REFERENCES public.hakedis_reports(id) ON DELETE RESTRICT,
  dispatch_doc_no TEXT NOT NULL CHECK (length(trim(dispatch_doc_no)) >= 3),
  material_name TEXT NOT NULL,
  quantity NUMERIC(18, 4) NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL DEFAULT 'adet',
  unit_price NUMERIC(18, 4) NOT NULL CHECK (unit_price >= 0),
  total_amount NUMERIC(18, 2) GENERATED ALWAYS AS (ROUND(quantity * unit_price, 2)) STORED,
  evidence_file_url TEXT NOT NULL DEFAULT '',
  is_reversed BOOLEAN NOT NULL DEFAULT false,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Mükerrer malzeme/irsaliye mahsubu DB düzeyinde engellenir
CREATE UNIQUE INDEX IF NOT EXISTS uq_material_offset_dispatch_once
  ON public.contract_material_offsets(company_id, contract_id, dispatch_doc_no)
  WHERE NOT is_reversed;

-- 5. TRIGGER: YEŞİL DEFTERE AKTARILMIŞ ATAŞMAN & METRAJ GERİ ALINAMAZ / SİLİNEMEZ
CREATE OR REPLACE FUNCTION public.fn_block_transferred_atasman_revert()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_ref_count INT := 0;
BEGIN
  IF TG_TABLE_NAME = 'metraj_atasman' THEN
    SELECT count(*) INTO v_ref_count
    FROM public.green_book_movements
    WHERE atasman_id = OLD.id AND NOT is_reversed;

    IF v_ref_count > 0 THEN
      IF TG_OP = 'DELETE'
         OR NEW.status <> OLD.status
         OR NEW.is_cancelled = true
         OR NEW.contract_id IS DISTINCT FROM OLD.contract_id
         OR NEW.space_id IS DISTINCT FROM OLD.space_id
      THEN
        RAISE EXCEPTION 'AKTARILMIS_ATASMAN_GERI_ALINAMAZ: Yeşil deftere aktarılmış ataşman (id=%) geri alınamaz, değiştirilemez veya silinemez.', OLD.id
          USING ERRCODE = 'restrict_violation';
      END IF;
    END IF;
  ELSIF TG_TABLE_NAME = 'hakedis_metraj_rows' THEN
    SELECT count(*) INTO v_ref_count
    FROM public.green_book_movements
    WHERE metraj_row_id = OLD.id AND NOT is_reversed;

    IF v_ref_count > 0 THEN
      IF TG_OP = 'DELETE'
         OR NEW.approval_status <> OLD.approval_status
         OR NEW.is_cancelled = true
         OR NEW.computed_qty IS DISTINCT FROM OLD.computed_qty
         OR NEW.contract_position_id IS DISTINCT FROM OLD.contract_position_id
      THEN
        RAISE EXCEPTION 'AKTARILMIS_METRAJ_GERI_ALINAMAZ: Yeşil deftere aktarılmış metraj satırı (id=%) geri alınamaz, değiştirilemez veya silinemez.', OLD.id
          USING ERRCODE = 'restrict_violation';
      END IF;
    END IF;
  END IF;

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DROP TRIGGER IF EXISTS trg_block_transferred_atasman_revert ON public.metraj_atasman;
CREATE TRIGGER trg_block_transferred_atasman_revert
  BEFORE UPDATE OR DELETE ON public.metraj_atasman
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_block_transferred_atasman_revert();

DROP TRIGGER IF EXISTS trg_block_transferred_metraj_revert ON public.hakedis_metraj_rows;
CREATE TRIGGER trg_block_transferred_metraj_revert
  BEFORE UPDATE OR DELETE ON public.hakedis_metraj_rows
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_block_transferred_atasman_revert();

-- 6. TRIGGER: APPROVAL_LOGS DEĞİŞTİRİLEMEZ (SALT-OKUNUR DENETİM İZİ)
CREATE OR REPLACE FUNCTION public.fn_guard_approval_logs()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'APPROVAL_LOGS_DEGISTIRILEMEZ: Onay ve SLA geçmişi değiştirilemez veya silinemez.'
    USING ERRCODE = 'restrict_violation';
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_approval_logs ON public.approval_logs;
CREATE TRIGGER trg_guard_approval_logs
  BEFORE UPDATE OR DELETE ON public.approval_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_guard_approval_logs();

-- 7. TRIGGER: KEŞİF AŞIMI ONAY KİLİDİ (allow_qty_overrun = false İSE ONAY ENGELLENİR)
CREATE OR REPLACE FUNCTION public.fn_guard_hakedis_overrun_lock()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_allow_overrun BOOLEAN := false;
  v_overrun_count INT := 0;
BEGIN
  IF NEW.status IN ('kontrolde', 'onayli') AND OLD.status IS DISTINCT FROM NEW.status THEN
    SELECT COALESCE(allow_qty_overrun, false) INTO v_allow_overrun
    FROM public.erp_contracts
    WHERE id = NEW.contract_id;

    IF NOT v_allow_overrun THEN
      SELECT count(*) INTO v_overrun_count
      FROM public.hakedis_lines
      WHERE hakedis_id = NEW.id
        AND line_calc_type <> 'goturu'
        AND contract_qty > 0
        AND cumulative_qty > contract_qty;

      IF v_overrun_count > 0 THEN
        RAISE EXCEPTION 'KESIF_ASIMI_ONAY_KILIDI: % pozda keşif aşımı var ve sözleşmede aşım izni (allow_qty_overrun) kapalı. Ek protokol olmadan onaya gönderilemez/onaylanamaz.', v_overrun_count
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_hakedis_overrun_lock ON public.hakedis_reports;
CREATE TRIGGER trg_guard_hakedis_overrun_lock
  BEFORE UPDATE ON public.hakedis_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_guard_hakedis_overrun_lock();

-- 8. SLA & KONTROL KULESİ KUYRUK FONKSİYONU (BEKLENEN ONAYLAR & SLA)
CREATE OR REPLACE FUNCTION public.fn_get_sla_control_queue(
  p_company_id UUID,
  p_project_id UUID DEFAULT NULL,
  p_now TIMESTAMPTZ DEFAULT now()
)
RETURNS TABLE (
  hakedis_id UUID,
  project_id UUID,
  contract_id UUID,
  contract_no TEXT,
  period_no INTEGER,
  status TEXT,
  net_payable NUMERIC(18, 2),
  entered_at TIMESTAMPTZ,
  elapsed_hours NUMERIC(10, 2),
  warning_hours NUMERIC(8, 2),
  breach_hours NUMERIC(8, 2),
  sla_state TEXT,
  escalation_role TEXT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
  WITH latest_enter AS (
    SELECT DISTINCT ON (al.entity_id)
      al.entity_id,
      al.entered_at
    FROM public.approval_logs al
    WHERE al.company_id = p_company_id
      AND al.entity_type = 'hakedis_reports'
    ORDER BY al.entity_id, al.entered_at DESC
  ),
  base AS (
    SELECT
      hr.id AS hakedis_id,
      hr.project_id,
      hr.contract_id,
      ec.contract_no::TEXT AS contract_no,
      hr.period_no,
      hr.status::TEXT AS status,
      hr.net_payable,
      COALESCE(le.entered_at, hr.updated_at, hr.created_at) AS entered_at,
      ROUND(EXTRACT(EPOCH FROM (p_now - COALESCE(le.entered_at, hr.updated_at, hr.created_at))) / 3600.0, 2)::NUMERIC(10, 2) AS elapsed_hours,
      sr.warning_hours,
      sr.breach_hours,
      COALESCE(sr.escalation_role, 'patron')::TEXT AS escalation_role
    FROM public.hakedis_reports hr
    JOIN public.erp_contracts ec ON ec.id = hr.contract_id
    LEFT JOIN latest_enter le ON le.entity_id = hr.id
    LEFT JOIN public.sla_rules sr
      ON sr.company_id = hr.company_id
     AND sr.entity_type = 'hakedis_reports'
     AND sr.stage_status = hr.status
     AND sr.is_active = true
    WHERE hr.company_id = p_company_id
      AND hr.status IN ('kontrolde', 'iade')
      AND (p_project_id IS NULL OR hr.project_id = p_project_id)
  )
  SELECT
    b.hakedis_id,
    b.project_id,
    b.contract_id,
    b.contract_no,
    b.period_no,
    b.status,
    b.net_payable,
    b.entered_at,
    b.elapsed_hours,
    b.warning_hours,
    b.breach_hours,
    CASE
      WHEN b.breach_hours IS NULL OR b.warning_hours IS NULL THEN 'SLA_KURALI_YOK'
      WHEN b.elapsed_hours >= b.breach_hours THEN 'SLA_ASILDI'
      WHEN b.elapsed_hours >= b.warning_hours THEN 'RISKTE'
      ELSE 'ZAMANINDA'
    END AS sla_state,
    b.escalation_role
  FROM base b
  ORDER BY
    CASE
      WHEN b.breach_hours IS NOT NULL AND b.elapsed_hours >= b.breach_hours THEN 1
      WHEN b.warning_hours IS NOT NULL AND b.elapsed_hours >= b.warning_hours THEN 2
      ELSE 3
    END,
    b.entered_at ASC;
$$;

-- 9. RLS VE YETKİLER (ANON TAMAMEN KAPALI)
ALTER TABLE public.sla_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sla_holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contract_advance_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contract_bond_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contract_material_offsets ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.sla_rules FROM anon;
REVOKE ALL ON TABLE public.sla_holidays FROM anon;
REVOKE ALL ON TABLE public.approval_logs FROM anon;
REVOKE ALL ON TABLE public.contract_advance_movements FROM anon;
REVOKE ALL ON TABLE public.contract_bond_movements FROM anon;
REVOKE ALL ON TABLE public.contract_material_offsets FROM anon;
REVOKE ALL ON FUNCTION public.fn_get_sla_control_queue(UUID, UUID, TIMESTAMPTZ) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_get_sla_control_queue(UUID, UUID, TIMESTAMPTZ) FROM anon;

GRANT SELECT, INSERT, UPDATE ON TABLE public.sla_rules TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.sla_holidays TO authenticated;
GRANT SELECT, INSERT ON TABLE public.approval_logs TO authenticated;
GRANT SELECT, INSERT ON TABLE public.contract_advance_movements TO authenticated;
GRANT SELECT, INSERT ON TABLE public.contract_bond_movements TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.contract_material_offsets TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_get_sla_control_queue(UUID, UUID, TIMESTAMPTZ) TO authenticated;

DROP POLICY IF EXISTS sla_rules_company_isolation ON public.sla_rules;
CREATE POLICY sla_rules_company_isolation ON public.sla_rules FOR ALL TO authenticated
  USING (company_id = (auth.jwt() ->> 'company_id')::uuid)
  WITH CHECK (company_id = (auth.jwt() ->> 'company_id')::uuid);

DROP POLICY IF EXISTS sla_holidays_company_isolation ON public.sla_holidays;
CREATE POLICY sla_holidays_company_isolation ON public.sla_holidays FOR ALL TO authenticated
  USING (company_id = (auth.jwt() ->> 'company_id')::uuid)
  WITH CHECK (company_id = (auth.jwt() ->> 'company_id')::uuid);

DROP POLICY IF EXISTS approval_logs_company_isolation ON public.approval_logs;
CREATE POLICY approval_logs_company_isolation ON public.approval_logs FOR ALL TO authenticated
  USING (company_id = (auth.jwt() ->> 'company_id')::uuid)
  WITH CHECK (company_id = (auth.jwt() ->> 'company_id')::uuid);

DROP POLICY IF EXISTS contract_advance_movements_company_isolation ON public.contract_advance_movements;
CREATE POLICY contract_advance_movements_company_isolation ON public.contract_advance_movements FOR ALL TO authenticated
  USING (company_id = (auth.jwt() ->> 'company_id')::uuid)
  WITH CHECK (company_id = (auth.jwt() ->> 'company_id')::uuid);

DROP POLICY IF EXISTS contract_bond_movements_company_isolation ON public.contract_bond_movements;
CREATE POLICY contract_bond_movements_company_isolation ON public.contract_bond_movements FOR ALL TO authenticated
  USING (company_id = (auth.jwt() ->> 'company_id')::uuid)
  WITH CHECK (company_id = (auth.jwt() ->> 'company_id')::uuid);

DROP POLICY IF EXISTS contract_material_offsets_company_isolation ON public.contract_material_offsets;
CREATE POLICY contract_material_offsets_company_isolation ON public.contract_material_offsets FOR ALL TO authenticated
  USING (company_id = (auth.jwt() ->> 'company_id')::uuid)
  WITH CHECK (company_id = (auth.jwt() ->> 'company_id')::uuid);

NOTIFY pgrst, 'reload schema';
