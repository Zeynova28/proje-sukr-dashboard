-- ============================================================================
-- RAUMOPS ERP — ADIM 10D: KANIT DOSYALARI (SHA-256 + GPS) & ŞEMA SERTLEŞTİRME
-- Çift tablo açmadan mevcut company_id + RLS şemasını güçlendirir:
--   1. metraj_atasman_files (DWG/PDF/PHOTO/XLSX + GPS + SHA-256, RLS + anon kapalı)
--   2. metraj_atasman onay tutarlılık CHECK (onaylandi iken approved_by + approved_at zorunlu)
--   3. erp_contracts.allow_qty_overrun BOOLEAN
--   4. green_book_movements.is_minha + negatif işaret CHECK
--   5. audit_logs.ip_address INET
-- Geri alma: 034_green_book_evidence_and_hardening_10d.down.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.metraj_atasman_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  atasman_id UUID NOT NULL REFERENCES public.metraj_atasman(id) ON DELETE CASCADE,
  metraj_row_id UUID REFERENCES public.hakedis_metraj_rows(id) ON DELETE SET NULL,
  file_url TEXT NOT NULL,
  file_type TEXT NOT NULL CHECK (file_type IN ('DWG', 'PDF', 'PHOTO', 'XLSX')),
  caption TEXT NOT NULL DEFAULT '',
  gps_lat NUMERIC(9, 6),
  gps_lng NUMERIC(9, 6),
  captured_at TIMESTAMPTZ,
  sha256_hash CHAR(64) NOT NULL CHECK (sha256_hash ~ '^[0-9a-fA-F]{64}$'),
  uploaded_by UUID,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_atasman_file_gps_pair CHECK (
    (gps_lat IS NULL AND gps_lng IS NULL)
    OR (
      gps_lat IS NOT NULL
      AND gps_lng IS NOT NULL
      AND gps_lat BETWEEN -90 AND 90
      AND gps_lng BETWEEN -180 AND 180
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_metraj_atasman_files_lookup
  ON public.metraj_atasman_files(company_id, atasman_id, file_type);

ALTER TABLE public.metraj_atasman_files ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.metraj_atasman_files FROM anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.metraj_atasman_files TO authenticated;

DROP POLICY IF EXISTS metraj_atasman_files_company_isolation ON public.metraj_atasman_files;
CREATE POLICY metraj_atasman_files_company_isolation
  ON public.metraj_atasman_files
  FOR ALL
  TO authenticated
  USING (company_id = (auth.jwt() ->> 'company_id')::uuid)
  WITH CHECK (company_id = (auth.jwt() ->> 'company_id')::uuid);

-- Mevcut tablolara hedefli sertleştirme (sıfır çift tablo)
ALTER TABLE public.erp_contracts
  ADD COLUMN IF NOT EXISTS allow_qty_overrun BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.green_book_movements
  ADD COLUMN IF NOT EXISTS is_minha BOOLEAN NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_green_book_minha_sign'
  ) THEN
    ALTER TABLE public.green_book_movements
      ADD CONSTRAINT chk_green_book_minha_sign
      CHECK (NOT is_minha OR quantity < 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_metraj_atasman_approval'
  ) THEN
    ALTER TABLE public.metraj_atasman
      ADD CONSTRAINT chk_metraj_atasman_approval
      CHECK (
        status <> 'onaylandi'
        OR (approved_by IS NOT NULL AND approved_at IS NOT NULL)
      ) NOT VALID;
  END IF;
END $$;

ALTER TABLE public.audit_logs
  ADD COLUMN IF NOT EXISTS ip_address INET;

NOTIFY pgrst, 'reload schema';
