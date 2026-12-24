-- ============================================================================
-- RAUMOPS ERP — IMPORT STAGING, ŞANTİYE GÜNLÜĞÜ, PRE-SIGNED/OFFLINE ATAŞMAN &
-- İRSALİYE EŞLEŞTİRME (039 UP)
-- Mevcut raumops.com şemasına hizalıdır (sıfır çift tablo).
-- Geri alma: 039_import_daily_log_waybill_offline.down.sql
-- ============================================================================

-- A) IMPORT MOTORU (YALNIZCA BOQ_IMPORT, OPENING_IMPORT, ACCOUNTING_STATEMENT)
CREATE TABLE IF NOT EXISTS public.erp_import_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  contract_id UUID REFERENCES public.erp_contracts(id) ON DELETE CASCADE,
  import_scope TEXT NOT NULL
    CHECK (import_scope IN ('BOQ_CONTRACT', 'BOQ_IMPORT', 'OPENING_BALANCE', 'OPENING_IMPORT', 'ACCOUNTING_STATEMENT')),
  target_period_no INTEGER,
  file_name TEXT NOT NULL,
  file_sha256 CHAR(64) NOT NULL CHECK (file_sha256 ~ '^[0-9a-fA-F]{64}$'),
  status TEXT NOT NULL DEFAULT 'UPLOADED'
    CHECK (status IN ('UPLOADED', 'STAGED', 'VALIDATED', 'COMMITTED', 'FAILED')),
  total_rows INTEGER NOT NULL DEFAULT 0 CHECK (total_rows >= 0),
  valid_rows INTEGER NOT NULL DEFAULT 0 CHECK (valid_rows >= 0),
  error_rows INTEGER NOT NULL DEFAULT 0 CHECK (error_rows >= 0),
  created_by UUID,
  committed_by UUID,
  committed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_erp_import_batch_hash UNIQUE (company_id, file_sha256)
);

CREATE TABLE IF NOT EXISTS public.erp_import_staging_rows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  batch_id UUID NOT NULL REFERENCES public.erp_import_batches(id) ON DELETE CASCADE,
  row_no INTEGER NOT NULL CHECK (row_no >= 1),
  boq_item_code TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  qty NUMERIC(18, 4),
  unit_price NUMERIC(18, 4),
  period_id UUID REFERENCES public.green_book_periods(id) ON DELETE SET NULL,
  period_no INTEGER,
  external_ref TEXT NOT NULL DEFAULT '',
  raw_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  validation_status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (validation_status IN ('PENDING', 'VALID', 'ERROR', 'DUPLICATE')),
  error_codes TEXT[] NOT NULL DEFAULT '{}',
  error_message TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_erp_import_staging_row UNIQUE (batch_id, row_no)
);

-- A2) ŞANTİYE GÜNLÜĞÜ / MOBİL SYNC AKTARIM PARTİLERİ VE HATA ÇÖZÜM KUYRUĞU
CREATE TABLE IF NOT EXISTS public.site_daily_import_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  source_system TEXT NOT NULL CHECK (source_system IN ('CSV', 'ERP', 'MOBILE_SYNC')),
  file_name TEXT,
  total_rows INTEGER NOT NULL DEFAULT 0 CHECK (total_rows >= 0),
  inserted_rows INTEGER NOT NULL DEFAULT 0 CHECK (inserted_rows >= 0),
  skipped_duplicates INTEGER NOT NULL DEFAULT 0 CHECK (skipped_duplicates >= 0),
  error_rows INTEGER NOT NULL DEFAULT 0 CHECK (error_rows >= 0),
  uploaded_by UUID NOT NULL,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_daily_import_batches_project
  ON public.site_daily_import_batches(company_id, project_id, uploaded_at DESC);

CREATE TABLE IF NOT EXISTS public.site_daily_import_errors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  batch_id UUID NOT NULL REFERENCES public.site_daily_import_batches(id) ON DELETE CASCADE,
  row_number INTEGER NOT NULL CHECK (row_number >= 1),
  external_ref_id TEXT,
  error_code TEXT NOT NULL,
  error_detail TEXT NOT NULL,
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  resolution_status TEXT NOT NULL DEFAULT 'OPEN'
    CHECK (resolution_status IN ('OPEN', 'REPROCESSED', 'IGNORED')),
  resolved_by UUID,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_daily_import_err_batch_status
  ON public.site_daily_import_errors(batch_id, resolution_status);

-- B) İMALAT / ŞANTİYE GÜNLÜĞÜ (PROJE/BLOK/KAT/MAHAL + VARDİYA + DIŞ KAYNAK İZİ)
CREATE TABLE IF NOT EXISTS public.site_daily_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  block_id UUID,
  floor_id UUID REFERENCES public.floors(id) ON DELETE RESTRICT,
  space_id UUID REFERENCES public.spaces(id) ON DELETE RESTRICT,
  log_date DATE NOT NULL,
  shift_code TEXT NOT NULL DEFAULT 'DAY' CHECK (shift_code IN ('DAY', 'NIGHT', 'EXT')),
  weather TEXT NOT NULL DEFAULT 'CLEAR',
  temperature_c NUMERIC(5, 2),
  delay_reason_code TEXT NOT NULL DEFAULT '',
  safety_incident BOOLEAN NOT NULL DEFAULT false,
  hse_incident_count INTEGER NOT NULL DEFAULT 0 CHECK (hse_incident_count >= 0),
  hse_notes TEXT NOT NULL DEFAULT '',
  summary_note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'LOCKED')),
  locked_hakedis_id UUID REFERENCES public.hakedis_reports(id) ON DELETE RESTRICT,
  locked_at TIMESTAMPTZ,
  source_system TEXT NOT NULL DEFAULT 'WEB' CHECK (source_system IN ('WEB', 'MOBILE', 'CSV', 'ERP')),
  external_ref_id TEXT,
  imported_at TIMESTAMPTZ,
  created_by UUID,
  approved_by UUID,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_site_daily_log_scope UNIQUE NULLS NOT DISTINCT (project_id, block_id, floor_id, space_id, log_date, shift_code)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_site_daily_log_ext_ref
  ON public.site_daily_logs(company_id, source_system, external_ref_id)
  WHERE external_ref_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.site_daily_labor (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  daily_log_id UUID NOT NULL REFERENCES public.site_daily_logs(id) ON DELETE CASCADE,
  contractor_party_id UUID REFERENCES public.parties(id) ON DELETE SET NULL,
  trade_name TEXT NOT NULL,
  worker_count INTEGER NOT NULL CHECK (worker_count >= 0),
  hours_worked NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (hours_worked >= 0),
  overtime_hours NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (overtime_hours >= 0),
  total_hours NUMERIC(10, 2) GENERATED ALWAYS AS (worker_count * (hours_worked + overtime_hours)) STORED,
  presence_verified BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.site_daily_equipment (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  daily_log_id UUID NOT NULL REFERENCES public.site_daily_logs(id) ON DELETE CASCADE,
  equipment_id UUID,
  contract_id UUID REFERENCES public.erp_contracts(id) ON DELETE SET NULL,
  equipment_name TEXT NOT NULL,
  hours_active NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (hours_active >= 0),
  idle_hours NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (idle_hours >= 0),
  fuel_liters NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (fuel_liters >= 0),
  breakdown_reason TEXT NOT NULL DEFAULT '',
  equipment_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (equipment_status IN ('ACTIVE', 'IDLE', 'MAINTENANCE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.site_daily_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  daily_log_id UUID NOT NULL REFERENCES public.site_daily_logs(id) ON DELETE CASCADE,
  material_id UUID,
  warehouse_id UUID,
  material_name TEXT NOT NULL,
  quantity NUMERIC(18, 4) NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL DEFAULT 'adet',
  dispatch_doc_no TEXT NOT NULL DEFAULT '',
  supplier_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.site_daily_work_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  daily_log_id UUID NOT NULL REFERENCES public.site_daily_logs(id) ON DELETE RESTRICT,
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE RESTRICT,
  contract_position_id UUID NOT NULL REFERENCES public.contract_positions(id) ON DELETE RESTRICT,
  space_id UUID REFERENCES public.spaces(id) ON DELETE RESTRICT,
  atasman_id UUID REFERENCES public.metraj_atasman(id) ON DELETE RESTRICT,
  entry_type TEXT NOT NULL DEFAULT 'NORMAL' CHECK (entry_type IN ('NORMAL', 'MINHA', 'REVISION_ADJUST')),
  quantity NUMERIC(18, 4) NOT NULL CHECK (quantity <> 0),
  unit TEXT NOT NULL DEFAULT 'm²',
  green_book_status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (green_book_status IN ('DRAFT', 'PENDING', 'OVERRUN_HOLD', 'REJECTED', 'TRANSFERRED', 'LOCKED')),
  green_book_movement_id UUID REFERENCES public.green_book_movements(id) ON DELETE RESTRICT,
  revision_ref_id UUID,
  reject_reason TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_work_item_transferred_requires_evidence CHECK (
    green_book_status NOT IN ('TRANSFERRED', 'LOCKED')
    OR (atasman_id IS NOT NULL AND green_book_movement_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_site_daily_work_items_lookup
  ON public.site_daily_work_items(company_id, contract_id, contract_position_id, green_book_status);

-- Panel, SLA ve JOIN sorguları için performans & kısmi indeksler
CREATE INDEX IF NOT EXISTS idx_daily_logs_scope_date
  ON public.site_daily_logs(project_id, block_id, log_date DESC, status);

CREATE INDEX IF NOT EXISTS idx_daily_logs_status_sla
  ON public.site_daily_logs(status, log_date)
  WHERE status IN ('DRAFT', 'SUBMITTED');

CREATE INDEX IF NOT EXISTS idx_daily_logs_locked_hakedis
  ON public.site_daily_logs(locked_hakedis_id)
  WHERE locked_hakedis_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_daily_labor_log_sub
  ON public.site_daily_labor(daily_log_id, contractor_party_id);

CREATE INDEX IF NOT EXISTS idx_daily_equip_log_eq
  ON public.site_daily_equipment(daily_log_id, equipment_id);

CREATE INDEX IF NOT EXISTS idx_daily_work_boq_gb
  ON public.site_daily_work_items(daily_log_id, contract_position_id, green_book_movement_id);

CREATE INDEX IF NOT EXISTS idx_daily_mat_log_mat
  ON public.site_daily_materials(daily_log_id, material_id);

-- C) PRE-SIGNED / OFFLINE IDEMPOTENT ATAŞMAN EKLEMELERİ & İRSALİYE EŞLEŞTİRME
ALTER TABLE public.metraj_atasman_files
  ADD COLUMN IF NOT EXISTS storage_key TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS client_uuid UUID,
  ADD COLUMN IF NOT EXISTS work_item_id UUID REFERENCES public.site_daily_work_items(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS attachment_type TEXT NOT NULL DEFAULT 'PHOTO'
    CHECK (attachment_type IN ('PHOTO', 'TUTANAK', 'OLCUM_FISI', 'IRSALIYE', 'DWG', 'PDF', 'XLSX'));

CREATE UNIQUE INDEX IF NOT EXISTS uq_atasman_files_client_uuid
  ON public.metraj_atasman_files(company_id, client_uuid)
  WHERE client_uuid IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.site_daily_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  daily_log_id UUID NOT NULL REFERENCES public.site_daily_logs(id) ON DELETE CASCADE,
  attachment_id UUID NOT NULL REFERENCES public.metraj_atasman_files(id) ON DELETE RESTRICT,
  transferred_to_gb BOOLEAN NOT NULL DEFAULT false,
  linked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_site_daily_attachment UNIQUE (daily_log_id, attachment_id)
);

CREATE INDEX IF NOT EXISTS idx_daily_att_locked
  ON public.site_daily_attachments(attachment_id)
  WHERE transferred_to_gb = true;

CREATE OR REPLACE FUNCTION public.fn_guard_site_daily_attachments()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.transferred_to_gb = true THEN
    IF TG_OP = 'DELETE'
       OR NEW.transferred_to_gb IS DISTINCT FROM true
       OR NEW.attachment_id IS DISTINCT FROM OLD.attachment_id
       OR NEW.daily_log_id IS DISTINCT FROM OLD.daily_log_id
    THEN
      RAISE EXCEPTION 'AKTARILMIS_GUNLUK_ATACMAN_KILITLI: Yeşil deftere aktarılmış günlük ataçmanı (id=%) silinemez veya geri alınamaz.', OLD.id
        USING ERRCODE = 'restrict_violation';
    END IF;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_site_daily_attachments ON public.site_daily_attachments;
CREATE TRIGGER trg_guard_site_daily_attachments
  BEFORE UPDATE OR DELETE ON public.site_daily_attachments
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_guard_site_daily_attachments();

CREATE TABLE IF NOT EXISTS public.work_item_waybill_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  work_item_id UUID NOT NULL REFERENCES public.site_daily_work_items(id) ON DELETE RESTRICT,
  material_offset_id UUID REFERENCES public.contract_material_offsets(id) ON DELETE SET NULL,
  evidence_file_id UUID REFERENCES public.metraj_atasman_files(id) ON DELETE SET NULL,
  dispatch_doc_no TEXT NOT NULL CHECK (length(trim(dispatch_doc_no)) >= 3),
  delivered_qty NUMERIC(18, 4) NOT NULL CHECK (delivered_qty > 0),
  used_qty NUMERIC(18, 4) NOT NULL CHECK (used_qty >= 0),
  unit TEXT NOT NULL DEFAULT 'adet',
  match_status TEXT NOT NULL DEFAULT 'MATCHED'
    CHECK (match_status IN ('MATCHED', 'PARTIAL', 'DISPUTED')),
  is_subcontractor_offset BOOLEAN NOT NULL DEFAULT false,
  notes TEXT NOT NULL DEFAULT '',
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_waybill_work_item_doc UNIQUE (company_id, work_item_id, dispatch_doc_no)
);

-- ============================================================================
-- TRIGGER 0A: SITE_DAILY_LOGS DURUM MAKİNESİ & KİLİT KORUMASI
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_guard_site_daily_logs()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_allowed BOOLEAN := false;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status IN ('APPROVED', 'LOCKED') OR OLD.locked_hakedis_id IS NOT NULL THEN
      RAISE EXCEPTION 'Onaylı veya kilitli şantiye günlüğü silinemez (id=%).', OLD.id
        USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.status = 'LOCKED' THEN
    IF NEW IS DISTINCT FROM OLD THEN
      RAISE EXCEPTION 'LOCKED durumundaki şantiye günlüğü değiştirilemez (id=%).', OLD.id
        USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.locked_hakedis_id IS NOT NULL AND (
    NEW.project_id IS DISTINCT FROM OLD.project_id OR
    NEW.block_id IS DISTINCT FROM OLD.block_id OR
    NEW.floor_id IS DISTINCT FROM OLD.floor_id OR
    NEW.space_id IS DISTINCT FROM OLD.space_id OR
    NEW.log_date IS DISTINCT FROM OLD.log_date
  ) THEN
    RAISE EXCEPTION 'Kilitli hakedişe bağlı günlüğün kapsamı/tarihi değiştirilemez (id=%).', OLD.id
      USING ERRCODE = 'restrict_violation';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    v_allowed := (
      (OLD.status = 'DRAFT' AND NEW.status = 'SUBMITTED') OR
      (OLD.status = 'SUBMITTED' AND NEW.status IN ('APPROVED', 'DRAFT')) OR
      (OLD.status = 'APPROVED' AND NEW.status = 'LOCKED')
    );
    IF NOT v_allowed THEN
      RAISE EXCEPTION 'Geçersiz günlük durum geçişi: % -> %', OLD.status, NEW.status
        USING ERRCODE = 'check_violation';
    END IF;

    IF NEW.status = 'APPROVED' AND NEW.approved_at IS NULL THEN
      NEW.approved_at := now();
    END IF;
    IF NEW.status = 'LOCKED' AND NEW.locked_at IS NULL THEN
      NEW.locked_at := now();
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_site_daily_logs_lock ON public.site_daily_logs;
CREATE TRIGGER trg_site_daily_logs_lock
  BEFORE UPDATE OR DELETE ON public.site_daily_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_guard_site_daily_logs();

-- ============================================================================
-- TRIGGER 0B: GÜNLÜK ALT TABLOLARI (İŞÇİLİK, EKİPMAN, METRAJ, MALZEME) KİLİDİ
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_guard_daily_child_lock()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_log_id UUID;
  v_status TEXT;
  v_hak_id UUID;
BEGIN
  v_log_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.daily_log_id ELSE NEW.daily_log_id END;
  SELECT status, locked_hakedis_id INTO v_status, v_hak_id
  FROM public.site_daily_logs
  WHERE id = v_log_id;

  IF v_status = 'LOCKED' OR v_hak_id IS NOT NULL THEN
    RAISE EXCEPTION 'Kilitli/hakedişe bağlı günlüğe ait alt kayıt eklenemez, güncellenemez veya silinemez (daily_log_id=%).', v_log_id
      USING ERRCODE = 'restrict_violation';
  END IF;

  IF v_status = 'APPROVED' THEN
    -- Onaylı günlükte yalnızca site_daily_work_items'ın Yeşil Defter aktarım durumu güncellenebilir; miktar/poz/ekleme/silme yasak
    IF TG_TABLE_NAME = 'site_daily_work_items' AND TG_OP = 'UPDATE' THEN
      IF (to_jsonb(NEW) ->> 'quantity') IS NOT DISTINCT FROM (to_jsonb(OLD) ->> 'quantity')
         AND (to_jsonb(NEW) ->> 'contract_position_id') IS NOT DISTINCT FROM (to_jsonb(OLD) ->> 'contract_position_id')
         AND (to_jsonb(NEW) ->> 'space_id') IS NOT DISTINCT FROM (to_jsonb(OLD) ->> 'space_id')
         AND (to_jsonb(NEW) ->> 'atasman_id') IS NOT DISTINCT FROM (to_jsonb(OLD) ->> 'atasman_id')
      THEN
        RETURN NEW;
      END IF;
    END IF;

    RAISE EXCEPTION 'Onaylı günlüğe ait alt kayıt eklenemez, güncellenemez veya silinemez (daily_log_id=%).', v_log_id
      USING ERRCODE = 'restrict_violation';
  END IF;

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DROP TRIGGER IF EXISTS trg_daily_labor_lock ON public.site_daily_labor;
CREATE TRIGGER trg_daily_labor_lock
  BEFORE INSERT OR UPDATE OR DELETE ON public.site_daily_labor
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_daily_child_lock();

DROP TRIGGER IF EXISTS trg_daily_equipment_lock ON public.site_daily_equipment;
CREATE TRIGGER trg_daily_equipment_lock
  BEFORE INSERT OR UPDATE OR DELETE ON public.site_daily_equipment
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_daily_child_lock();

DROP TRIGGER IF EXISTS trg_daily_work_items_lock ON public.site_daily_work_items;
CREATE TRIGGER trg_daily_work_items_lock
  BEFORE INSERT OR UPDATE OR DELETE ON public.site_daily_work_items
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_daily_child_lock();

DROP TRIGGER IF EXISTS trg_daily_materials_lock ON public.site_daily_materials;
CREATE TRIGGER trg_daily_materials_lock
  BEFORE INSERT OR UPDATE OR DELETE ON public.site_daily_materials
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_daily_child_lock();

-- ============================================================================
-- TRIGGER 1: SITE_DAILY_WORK_ITEMS — OVERRUN_HOLD & TRANSFERRED/LOCKED KİLİDİ
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_guard_site_daily_work_items()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.green_book_status IN ('TRANSFERRED', 'LOCKED') THEN
      RAISE EXCEPTION 'AKTARILMIS_IMALAT_SILINEMEZ: Yeşil deftere aktarılmış/kilitli imalat satırı (id=%) silinemez.', OLD.id
        USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.green_book_status IN ('TRANSFERRED', 'LOCKED') THEN
      IF NEW.green_book_status <> 'LOCKED'
         OR NEW.quantity IS DISTINCT FROM OLD.quantity
         OR NEW.contract_position_id IS DISTINCT FROM OLD.contract_position_id
         OR NEW.atasman_id IS DISTINCT FROM OLD.atasman_id
      THEN
        RAISE EXCEPTION 'AKTARILMIS_IMALAT_DEGISTIRILEMEZ: Yeşil deftere aktarılmış/kilitli imalat satırı (id=%) değiştirilemez veya geri alınamaz.', OLD.id
          USING ERRCODE = 'restrict_violation';
      END IF;
    END IF;

    IF OLD.green_book_status = 'OVERRUN_HOLD' AND NEW.green_book_status = 'TRANSFERRED' AND NEW.revision_ref_id IS NULL THEN
      RAISE EXCEPTION 'OVERRUN_HOLD_ZEYIL_ZORUNLU: Keşif aşımı bekleyen satır (id=%) zeyil/revizyon bağlanmadan aktarılamaz.', OLD.id
        USING ERRCODE = 'check_violation';
    END IF;

    NEW.updated_at := now();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_site_daily_work_items ON public.site_daily_work_items;
CREATE TRIGGER trg_guard_site_daily_work_items
  BEFORE UPDATE OR DELETE ON public.site_daily_work_items
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_guard_site_daily_work_items();

-- ============================================================================
-- TRIGGER 2: TRANSFERRED/LOCKED İMALATA BAĞLI ATAŞMAN DOSYASI SİLİNEMEZ/DEĞİŞTİRİLEMEZ
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_block_transferred_file_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_status TEXT;
  v_target_id UUID;
BEGIN
  v_target_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.work_item_id ELSE COALESCE(OLD.work_item_id, NEW.work_item_id) END;
  IF v_target_id IS NULL THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;

  SELECT green_book_status INTO v_status FROM public.site_daily_work_items WHERE id = v_target_id;
  IF v_status IN ('TRANSFERRED', 'LOCKED') THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'AKTARILMIS_KANIT_SILINEMEZ: Yeşil deftere aktarılmış/kilitli imalat satırına (id: %) bağlı ataçman silinemez.', v_target_id
        USING ERRCODE = 'restrict_violation';
    END IF;

    IF TG_OP = 'UPDATE' AND (
      NEW.work_item_id IS DISTINCT FROM OLD.work_item_id OR
      NEW.storage_key IS DISTINCT FROM OLD.storage_key OR
      NEW.sha256_hash IS DISTINCT FROM OLD.sha256_hash OR
      NEW.attachment_type IS DISTINCT FROM OLD.attachment_type
    ) THEN
      RAISE EXCEPTION 'AKTARILMIS_KANIT_DEGISTIRILEMEZ: Yeşil deftere aktarılmış/kilitli imalat satırına (id: %) bağlı ataçman değiştirilemez.', v_target_id
        USING ERRCODE = 'restrict_violation';
    END IF;
  END IF;

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DROP TRIGGER IF EXISTS trg_block_transferred_file_delete ON public.metraj_atasman_files;
CREATE TRIGGER trg_block_transferred_file_delete
  BEFORE UPDATE OR DELETE ON public.metraj_atasman_files
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_block_transferred_file_delete();

-- ============================================================================
-- TRIGGER 3: IMPORT GÜVENLİK KİLİDİ — APPROVED / LOCKED DÖNEME IMPORT YASAK
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_guard_import_closed_period()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_locked_count INT := 0;
BEGIN
  IF NEW.status = 'COMMITTED' AND NEW.contract_id IS NOT NULL AND NEW.target_period_no IS NOT NULL THEN
    SELECT count(*) INTO v_locked_count
    FROM public.hakedis_reports
    WHERE contract_id = NEW.contract_id
      AND period_no = NEW.target_period_no
      AND status IN ('onayli', 'faturalandi', 'odendi');

    IF v_locked_count > 0 THEN
      RAISE EXCEPTION 'KAPALI_DONEME_IMPORT_YASAK: Onaylı/kilitli döneme (period_no=%) dışarıdan import yapılamaz.', NEW.target_period_no
        USING ERRCODE = 'restrict_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_import_closed_period ON public.erp_import_batches;
CREATE TRIGGER trg_guard_import_closed_period
  BEFORE INSERT OR UPDATE ON public.erp_import_batches
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_guard_import_closed_period();

-- ============================================================================
-- RLS VE YETKİLER (ANON TAMAMEN KAPALI)
-- ============================================================================
ALTER TABLE public.erp_import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_import_staging_rows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_daily_import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_daily_import_errors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_daily_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_daily_labor ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_daily_equipment ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_daily_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_daily_work_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_daily_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_item_waybill_links ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.erp_import_batches, public.erp_import_staging_rows,
  public.site_daily_import_batches, public.site_daily_import_errors,
  public.site_daily_logs, public.site_daily_labor, public.site_daily_equipment,
  public.site_daily_materials, public.site_daily_work_items, public.site_daily_attachments,
  public.work_item_waybill_links FROM anon;

GRANT SELECT, INSERT, UPDATE ON TABLE public.erp_import_batches, public.erp_import_staging_rows,
  public.site_daily_import_batches, public.site_daily_import_errors,
  public.site_daily_logs, public.site_daily_labor, public.site_daily_equipment,
  public.site_daily_materials, public.site_daily_work_items, public.site_daily_attachments,
  public.work_item_waybill_links TO authenticated;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'erp_import_batches','erp_import_staging_rows',
    'site_daily_import_batches','site_daily_import_errors',
    'site_daily_logs','site_daily_labor',
    'site_daily_equipment','site_daily_materials','site_daily_work_items','site_daily_attachments',
    'work_item_waybill_links'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I_company_isolation ON public.%I', t, t);
    EXECUTE format(
      'CREATE POLICY %I_company_isolation ON public.%I FOR ALL TO authenticated USING (company_id = (auth.jwt() ->> ''company_id'')::uuid) WITH CHECK (company_id = (auth.jwt() ->> ''company_id'')::uuid)',
      t, t
    );
  END LOOP;
END $$;

-- ============================================================================
-- RPC: TOPLU VE ATOMİK İMALAT -> YEŞİL DEFTER AKTARIMI (FOR UPDATE KİLİTLİ)
--   - Satır bazında FOR UPDATE kilidi (eşzamanlı çift aktarım engeli)
--   - En az 1 kanıt dosyası (metraj_atasman_files) veya onaylı ataşman zorunlu
--   - Kümülatif kontrolü p.period_no <= v_target_period_no (aynı dönem dahil!)
--   - Keşif aşımında OVERRUN_HOLD kilidi (zeyil/revision_ref_id yoksa durur)
--   - Append-only green_book_movements kaydı (tam izlenebilirlik)
-- ============================================================================
ALTER TABLE public.site_daily_work_items
  ADD COLUMN IF NOT EXISTS overrun_flag BOOLEAN NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.fn_transfer_work_items_to_green_book(
  p_company_id UUID,
  p_project_id UUID,
  p_contract_id UUID,
  p_period_id UUID,
  p_work_item_ids UUID[],
  p_actor_id UUID,
  p_tolerance_pct NUMERIC(6, 2) DEFAULT 0.00
)
RETURNS TABLE (
  work_item_id UUID,
  poz_code TEXT,
  result_status TEXT,
  reason TEXT
)
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_period_no INTEGER;
  v_period_status TEXT;
  v_item RECORD;
  v_boq RECORD;
  v_cum_qty NUMERIC(18, 4);
  v_new_cum_qty NUMERIC(18, 4);
  v_max_allowed_qty NUMERIC(18, 4);
  v_has_evidence BOOLEAN;
  v_mov_id UUID;
BEGIN
  IF p_work_item_ids IS NULL OR array_length(p_work_item_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'Aktarılacak imalat satırı listesi boş olamaz.' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  SELECT period_no, status INTO v_period_no, v_period_status
  FROM public.green_book_periods
  WHERE id = p_period_id AND company_id = p_company_id AND contract_id = p_contract_id;

  IF v_period_no IS NULL THEN
    RAISE EXCEPTION 'Hedef yeşil defter dönemi bulunamadı.' USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF v_period_status IN ('onayli', 'hakediste', 'kilitli') THEN
    RAISE EXCEPTION 'Kapalı yeşil defter dönemine (%) aktarım yapılamaz.', v_period_status USING ERRCODE = 'restrict_violation';
  END IF;

  FOR v_item IN
    SELECT w.*
    FROM public.site_daily_work_items w
    WHERE w.company_id = p_company_id
      AND w.project_id = p_project_id
      AND w.contract_id = p_contract_id
      AND w.id = ANY(p_work_item_ids)
    FOR UPDATE OF w
  LOOP
    SELECT cp.id, cp.poz_no, cp.unit, cp.contract_qty
      INTO v_boq
    FROM public.contract_positions cp
    WHERE cp.id = v_item.contract_position_id
      AND cp.contract_id = p_contract_id
      AND NOT cp.is_cancelled;

    IF v_item.green_book_status IN ('TRANSFERRED', 'LOCKED') THEN
      work_item_id := v_item.id;
      poz_code := COALESCE(v_boq.poz_no, '');
      result_status := v_item.green_book_status;
      reason := 'Satır zaten yeşil deftere aktarılmış veya kilitlenmiş.';
      RETURN NEXT;
      CONTINUE;
    END IF;

    IF v_boq.id IS NULL THEN
      UPDATE public.site_daily_work_items SET green_book_status = 'REJECTED' WHERE id = v_item.id;
      work_item_id := v_item.id;
      poz_code := '';
      result_status := 'REJECTED';
      reason := 'Sözleşme keşif listesinde eşleşen aktif poz bulunamadı.';
      RETURN NEXT;
      CONTINUE;
    END IF;

    -- En az 1 ataşman + kanıt dosyası kontrolü
    SELECT (
      v_item.atasman_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.metraj_atasman_files f
        WHERE f.work_item_id = v_item.id OR f.atasman_id = v_item.atasman_id
      )
    ) INTO v_has_evidence;

    IF NOT v_has_evidence THEN
      UPDATE public.site_daily_work_items SET green_book_status = 'REJECTED' WHERE id = v_item.id;
      work_item_id := v_item.id;
      poz_code := v_boq.poz_no;
      result_status := 'REJECTED';
      reason := 'Bağlı ataçman veya kanıt dosyası (fotoğraf/tutanak/irsaliye) bulunamadı.';
      RETURN NEXT;
      CONTINUE;
    END IF;

    -- Önceki dönemler + mevcut dönem içi daha önceki aktarımlar dahil kümülatif toplam
    SELECT COALESCE(SUM(m.quantity), 0)::NUMERIC(18, 4)
      INTO v_cum_qty
    FROM public.green_book_movements m
    JOIN public.green_book_periods p ON p.id = m.period_id
    WHERE m.contract_id = p_contract_id
      AND m.contract_position_id = v_boq.id
      AND p.period_no <= v_period_no
      AND m.movement_kind IN ('imalat', 'duzeltme')
      AND NOT m.is_reversed;

    v_new_cum_qty := v_cum_qty + v_item.quantity;
    v_max_allowed_qty := v_boq.contract_qty * (1 + (COALESCE(p_tolerance_pct, 0) / 100.0));

    IF v_item.entry_type = 'NORMAL' AND v_boq.contract_qty > 0 AND v_new_cum_qty > v_max_allowed_qty AND v_item.revision_ref_id IS NULL THEN
      UPDATE public.site_daily_work_items
         SET green_book_status = 'OVERRUN_HOLD',
             overrun_flag = true
       WHERE id = v_item.id;

      work_item_id := v_item.id;
      poz_code := v_boq.poz_no;
      result_status := 'OVERRUN_HOLD';
      reason := format('Keşif aşımı: Yeni kümülatif (%s) > İzin verilen limit (%s). Zeyil/revizyon gerekli.', v_new_cum_qty, v_max_allowed_qty);
      RETURN NEXT;
      CONTINUE;
    END IF;

    -- Append-only yeşil defter hareketi oluştur (tam izlenebilirlik)
    INSERT INTO public.green_book_movements (
      company_id, project_id, contract_id, period_id, contract_position_id,
      space_id, atasman_id, movement_kind, entry_type, quantity, unit,
      approved_by, reason, created_by
    )
    VALUES (
      p_company_id, p_project_id, p_contract_id, p_period_id, v_boq.id,
      v_item.space_id, v_item.atasman_id, 'duzeltme', v_item.entry_type, v_item.quantity, v_boq.unit,
      p_actor_id::TEXT, format('Günlük imalat aktarımı (work_item=%s)', v_item.id), p_actor_id
    )
    RETURNING id INTO v_mov_id;

    UPDATE public.site_daily_work_items
       SET green_book_status = 'TRANSFERRED',
           green_book_movement_id = v_mov_id,
           overrun_flag = false
     WHERE id = v_item.id;

    work_item_id := v_item.id;
    poz_code := v_boq.poz_no;
    result_status := 'TRANSFERRED';
    reason := format('Yeşil deftere aktarıldı (Yeni kümülatif: %s).', v_new_cum_qty);
    RETURN NEXT;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.fn_transfer_work_items_to_green_book(UUID, UUID, UUID, UUID, UUID[], UUID, NUMERIC) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_transfer_work_items_to_green_book(UUID, UUID, UUID, UUID, UUID[], UUID, NUMERIC) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_transfer_work_items_to_green_book(UUID, UUID, UUID, UUID, UUID[], UUID, NUMERIC) TO authenticated;

-- ============================================================================
-- VIEW: ŞANTİYE GÜNLÜĞÜ ÖZET ROLLUP (SECURITY INVOKER — RLS KORUMALI)
-- ============================================================================
CREATE OR REPLACE VIEW public.v_site_daily_log_rollups
WITH (security_invoker = true) AS
SELECT
  l.id AS daily_log_id,
  l.company_id,
  l.project_id,
  l.block_id,
  l.floor_id,
  l.space_id,
  l.log_date,
  l.shift_code,
  l.status,
  l.locked_hakedis_id,
  COALESCE(lb.total_labor_hours, 0)     AS total_labor_hours,
  COALESCE(eq.total_equipment_hours, 0) AS total_equipment_hours,
  COALESCE(wi.total_work_qty, 0)        AS total_work_qty,
  COALESCE(wi.overrun_item_count, 0)    AS overrun_item_count,
  COALESCE(mt.total_material_qty, 0)    AS total_material_qty,
  COALESCE(at.attachment_count, 0)      AS attachment_count
FROM public.site_daily_logs l
LEFT JOIN (
  SELECT daily_log_id, SUM(total_hours) AS total_labor_hours
  FROM public.site_daily_labor
  GROUP BY daily_log_id
) lb ON lb.daily_log_id = l.id
LEFT JOIN (
  SELECT daily_log_id, SUM(hours_active) AS total_equipment_hours
  FROM public.site_daily_equipment
  GROUP BY daily_log_id
) eq ON eq.daily_log_id = l.id
LEFT JOIN (
  SELECT daily_log_id,
         SUM(quantity) AS total_work_qty,
         COUNT(*) FILTER (WHERE overrun_flag) AS overrun_item_count
  FROM public.site_daily_work_items
  GROUP BY daily_log_id
) wi ON wi.daily_log_id = l.id
LEFT JOIN (
  SELECT daily_log_id, SUM(quantity) AS total_material_qty
  FROM public.site_daily_materials
  GROUP BY daily_log_id
) mt ON mt.daily_log_id = l.id
LEFT JOIN (
  SELECT daily_log_id, COUNT(*) AS attachment_count
  FROM public.site_daily_attachments
  GROUP BY daily_log_id
) at ON at.daily_log_id = l.id;

REVOKE ALL ON public.v_site_daily_log_rollups FROM PUBLIC;
REVOKE ALL ON public.v_site_daily_log_rollups FROM anon;
GRANT SELECT ON public.v_site_daily_log_rollups TO authenticated;

-- ============================================================================
-- RPC: SAHA GÜNLÜĞÜ vs ONAYLI HAKEDİŞ POZ BAZLI MUTABAKAT & KEŞİF AŞIM RAPORU
--   - Satır çoğalmasını (fan-out) önlemek için daily_rollups poz bazında gruplanır
--   - Kritik aşım eşiği koda gömülmez; p_critical_overrun_pct parametresinden okunur
--   - SECURITY INVOKER ile company_id RLS izolasyonu korunur
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_get_project_daily_vs_hakedis_reconciliation(
  p_project_id UUID,
  p_target_period_no INTEGER,
  p_contract_id UUID DEFAULT NULL,
  p_critical_overrun_pct NUMERIC(6, 2) DEFAULT NULL
)
RETURNS TABLE (
  project_id UUID,
  contract_id UUID,
  contract_position_id UUID,
  poz_code TEXT,
  description TEXT,
  unit TEXT,
  contracted_qty NUMERIC(18, 4),
  unit_price NUMERIC(18, 4),
  saha_normal_metraj NUMERIC(18, 4),
  saha_revizyon_metraj NUMERIC(18, 4),
  kum_normal_qty NUMERIC(18, 4),
  kum_minha_qty NUMERIC(18, 4),
  kum_rev_adj_qty NUMERIC(18, 4),
  kum_net_qty NUMERIC(18, 4),
  donem_net_qty NUMERIC(18, 4),
  kum_net_tutar NUMERIC(18, 2),
  kesif_asim_durumu TEXT,
  gunluk_asim_uyari_sayisi BIGINT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
  WITH daily_rollups AS (
    SELECT
      wi.contract_position_id,
      dl.project_id,
      COALESCE(SUM(wi.quantity) FILTER (WHERE wi.revision_ref_id IS NULL), 0)::NUMERIC(18, 4)     AS reported_normal_qty,
      COALESCE(SUM(wi.quantity) FILTER (WHERE wi.revision_ref_id IS NOT NULL), 0)::NUMERIC(18, 4) AS reported_adj_qty,
      COUNT(*) FILTER (WHERE wi.overrun_flag)                                                     AS daily_overrun_hits
    FROM public.site_daily_work_items wi
    JOIN public.site_daily_logs dl ON dl.id = wi.daily_log_id
    WHERE dl.project_id = p_project_id
      AND dl.status IN ('APPROVED', 'LOCKED')
      AND (p_contract_id IS NULL OR wi.contract_id = p_contract_id)
    GROUP BY wi.contract_position_id, dl.project_id
  ),
  pp_cumulative AS (
    SELECT
      m.contract_position_id,
      COALESCE(SUM(m.quantity) FILTER (WHERE m.entry_type = 'NORMAL'), 0)::NUMERIC(18, 4)          AS cum_normal_qty,
      COALESCE(SUM(m.quantity) FILTER (WHERE m.entry_type = 'MINHA'), 0)::NUMERIC(18, 4)           AS cum_minha_qty,
      COALESCE(SUM(m.quantity) FILTER (WHERE m.entry_type = 'REVISION_ADJUST'), 0)::NUMERIC(18, 4) AS cum_rev_adj_qty,
      COALESCE(SUM(m.quantity), 0)::NUMERIC(18, 4)                                                 AS cum_net_qty,
      COALESCE(SUM(m.quantity) FILTER (WHERE p.period_no = p_target_period_no), 0)::NUMERIC(18, 4) AS period_net_qty
    FROM public.green_book_movements m
    JOIN public.green_book_periods p ON p.id = m.period_id
    JOIN public.hakedis_reports hr ON hr.green_book_period_id = p.id
    WHERE m.project_id = p_project_id
      AND (p_contract_id IS NULL OR m.contract_id = p_contract_id)
      AND p.period_no <= p_target_period_no
      AND m.movement_kind IN ('imalat', 'duzeltme')
      AND NOT m.is_reversed
      AND hr.status IN ('onayli', 'faturalandi', 'odendi')
    GROUP BY m.contract_position_id
  )
  SELECT
    ec.project_id,
    cp.contract_id,
    cp.id AS contract_position_id,
    cp.poz_no::TEXT AS poz_code,
    cp.name::TEXT AS description,
    cp.unit::TEXT AS unit,
    cp.contract_qty::NUMERIC(18, 4) AS contracted_qty,
    cp.unit_price::NUMERIC(18, 4) AS unit_price,
    COALESCE(dr.reported_normal_qty, 0)::NUMERIC(18, 4) AS saha_normal_metraj,
    COALESCE(dr.reported_adj_qty, 0)::NUMERIC(18, 4)    AS saha_revizyon_metraj,
    COALESCE(pp.cum_normal_qty, 0)::NUMERIC(18, 4)      AS kum_normal_qty,
    COALESCE(pp.cum_minha_qty, 0)::NUMERIC(18, 4)       AS kum_minha_qty,
    COALESCE(pp.cum_rev_adj_qty, 0)::NUMERIC(18, 4)     AS kum_rev_adj_qty,
    COALESCE(pp.cum_net_qty, 0)::NUMERIC(18, 4)         AS kum_net_qty,
    COALESCE(pp.period_net_qty, 0)::NUMERIC(18, 4)      AS donem_net_qty,
    ROUND(COALESCE(pp.cum_net_qty, 0) * cp.unit_price, 2)::NUMERIC(18, 2) AS kum_net_tutar,
    CASE
      WHEN p_critical_overrun_pct IS NOT NULL
           AND cp.contract_qty > 0
           AND COALESCE(pp.cum_net_qty, 0) > cp.contract_qty * (1 + (p_critical_overrun_pct / 100.0))
        THEN 'CRITICAL_OVERRUN'
      WHEN COALESCE(pp.cum_net_qty, 0) > cp.contract_qty
        THEN 'OVERRUN_FLAG'
      ELSE 'OK'
    END AS kesif_asim_durumu,
    COALESCE(dr.daily_overrun_hits, 0) AS gunluk_asim_uyari_sayisi
  FROM public.contract_positions cp
  JOIN public.erp_contracts ec ON ec.id = cp.contract_id
  LEFT JOIN daily_rollups dr ON dr.contract_position_id = cp.id
  LEFT JOIN pp_cumulative pp ON pp.contract_position_id = cp.id
  WHERE ec.project_id = p_project_id
    AND (p_contract_id IS NULL OR cp.contract_id = p_contract_id)
    AND NOT cp.is_cancelled
  ORDER BY
    CASE
      WHEN p_critical_overrun_pct IS NOT NULL
           AND cp.contract_qty > 0
           AND COALESCE(pp.cum_net_qty, 0) > cp.contract_qty * (1 + (p_critical_overrun_pct / 100.0))
        THEN 1
      WHEN COALESCE(pp.cum_net_qty, 0) > cp.contract_qty
        THEN 2
      ELSE 3
    END,
    cp.poz_no;
$$;

REVOKE ALL ON FUNCTION public.fn_get_project_daily_vs_hakedis_reconciliation(UUID, INTEGER, UUID, NUMERIC) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_get_project_daily_vs_hakedis_reconciliation(UUID, INTEGER, UUID, NUMERIC) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_get_project_daily_vs_hakedis_reconciliation(UUID, INTEGER, UUID, NUMERIC) TO authenticated;

-- ============================================================================
-- DENETİM İZİ (APPEND-ONLY PUBLIC.AUDIT_LOGS ENTEGRASYONU — ÇİFT TABLO YOK)
--   - Mevcut public.audit_logs tablosuna changed_fields TEXT[] kolonu eklenir
--   - Şantiye günlüğü başlık ve 5 alt tablosundaki her INSERT/UPDATE/DELETE
--     otomatik olarak public.audit_logs'a yazılır (app.current_user_id -> auth.uid())
-- ============================================================================
ALTER TABLE public.audit_logs
  ADD COLUMN IF NOT EXISTS project_id UUID,
  ADD COLUMN IF NOT EXISTS actor_id UUID,
  ADD COLUMN IF NOT EXISTS changed_fields TEXT[];

CREATE OR REPLACE FUNCTION public.fn_write_site_daily_audit_log()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old_json   JSONB := CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE NULL END;
  v_new_json   JSONB := CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE NULL END;
  v_pk_col     TEXT  := COALESCE(NULLIF(TG_ARGV[0], ''), 'id');
  v_pk_text    TEXT;
  v_company_id UUID;
  v_project_id UUID;
  v_actor      UUID;
  v_diff_key   TEXT;
  v_diff_arr   TEXT[] := ARRAY[]::TEXT[];
BEGIN
  BEGIN
    v_actor := COALESCE(
      NULLIF(current_setting('app.current_user_id', true), '')::UUID,
      auth.uid()
    );
  EXCEPTION WHEN OTHERS THEN
    v_actor := NULL;
  END;

  v_pk_text := COALESCE(
    v_new_json ->> v_pk_col,
    v_old_json ->> v_pk_col,
    'unknown'
  );

  v_company_id := NULLIF(COALESCE(v_new_json ->> 'company_id', v_old_json ->> 'company_id'), '')::UUID;
  v_project_id := NULLIF(COALESCE(v_new_json ->> 'project_id', v_old_json ->> 'project_id'), '')::UUID;

  IF TG_OP = 'UPDATE' THEN
    FOR v_diff_key IN
      SELECT key
      FROM jsonb_each(v_old_json) o
      FULL OUTER JOIN jsonb_each(v_new_json) n USING (key)
      WHERE o.value IS DISTINCT FROM n.value
    LOOP
      v_diff_arr := array_append(v_diff_arr, v_diff_key);
    END LOOP;
  END IF;

  INSERT INTO public.audit_logs (
    company_id, project_id, actor_id, entity_type, entity_id,
    action, outcome, before_data, after_data, changed_fields
  ) VALUES (
    v_company_id, v_project_id, v_actor, TG_TABLE_NAME, v_pk_text,
    TG_OP, 'allowed', v_old_json, v_new_json,
    CASE WHEN TG_OP = 'UPDATE' THEN v_diff_arr ELSE NULL END
  );

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_site_daily_logs ON public.site_daily_logs;
CREATE TRIGGER trg_audit_site_daily_logs
  AFTER INSERT OR UPDATE OR DELETE ON public.site_daily_logs
  FOR EACH ROW EXECUTE FUNCTION public.fn_write_site_daily_audit_log('id');

DROP TRIGGER IF EXISTS trg_audit_site_daily_labor ON public.site_daily_labor;
CREATE TRIGGER trg_audit_site_daily_labor
  AFTER INSERT OR UPDATE OR DELETE ON public.site_daily_labor
  FOR EACH ROW EXECUTE FUNCTION public.fn_write_site_daily_audit_log('id');

DROP TRIGGER IF EXISTS trg_audit_site_daily_equipment ON public.site_daily_equipment;
CREATE TRIGGER trg_audit_site_daily_equipment
  AFTER INSERT OR UPDATE OR DELETE ON public.site_daily_equipment
  FOR EACH ROW EXECUTE FUNCTION public.fn_write_site_daily_audit_log('id');

DROP TRIGGER IF EXISTS trg_audit_site_daily_work_items ON public.site_daily_work_items;
CREATE TRIGGER trg_audit_site_daily_work_items
  AFTER INSERT OR UPDATE OR DELETE ON public.site_daily_work_items
  FOR EACH ROW EXECUTE FUNCTION public.fn_write_site_daily_audit_log('id');

DROP TRIGGER IF EXISTS trg_audit_site_daily_materials ON public.site_daily_materials;
CREATE TRIGGER trg_audit_site_daily_materials
  AFTER INSERT OR UPDATE OR DELETE ON public.site_daily_materials
  FOR EACH ROW EXECUTE FUNCTION public.fn_write_site_daily_audit_log('id');

DROP TRIGGER IF EXISTS trg_audit_site_daily_attachments ON public.site_daily_attachments;
CREATE TRIGGER trg_audit_site_daily_attachments
  AFTER INSERT OR UPDATE OR DELETE ON public.site_daily_attachments
  FOR EACH ROW EXECUTE FUNCTION public.fn_write_site_daily_audit_log('id');

NOTIFY pgrst, 'reload schema';
