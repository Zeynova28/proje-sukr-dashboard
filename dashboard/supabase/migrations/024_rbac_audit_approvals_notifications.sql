-- ============================================================================
-- RAUMOPS ERP — ADIM 4: ROL, YETKİ, İŞLEM GEÇMİŞİ, ONAY VE BİLDİRİM (024 UP)
-- Kapsam:
--   1. 9 birleşik rol + şirket/proje üyelikleri + son yönetici koruma trigger'ı
--   2. profiles: is_active, session_version (oturum sonlandırma), party_id (taşeron kapsamı)
--   3. companies: allow_self_approval (varsayılan false)
--   4. role_permission_overrides (yetki yönetimi paneli matrisi)
--   5. audit_logs (append-only, UPDATE/DELETE trigger engelli)
--   6. approval_requests & approval_events (taslak > onayda > onayli | iade | iptal)
--   7. notifications (uygulama içi bildirimler & Bekleyen İşlerim)
-- Geri alma: 024_rbac_audit_approvals_notifications.down.sql
-- ============================================================================

-- 1. Şirket ayarı: kendi kaydını onaylama (varsayılan kapalı)
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS allow_self_approval BOOLEAN NOT NULL DEFAULT false;

-- 2. Profil alanları: aktiflik, oturum sürümü (yetki kalkınca kesinti) ve taşeron cari bağı
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS session_version INT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS unified_role TEXT DEFAULT 'izleyici',
  ADD COLUMN IF NOT EXISTS default_company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS party_id UUID;

-- 3. company_members 9 birleşik rol kısıtı
ALTER TABLE public.company_members DROP CONSTRAINT IF EXISTS company_members_company_role_check;
ALTER TABLE public.company_members
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.company_members
  ADD CONSTRAINT company_members_company_role_check
  CHECK (company_role IN (
    'sistem_yoneticisi', 'patron', 'proje_muduru', 'saha_muhendisi',
    'hakedis_sorumlusu', 'muhasebe', 'satin_alma', 'taseron', 'izleyici',
    'okuyucu', 'teknik_personel', 'maliyet_uzmani', 'yetkili_mudur', 'sirket_yoneticisi'
  ));

-- 4. Proje bazlı rol ataması
CREATE TABLE IF NOT EXISTS public.project_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  project_role TEXT NOT NULL CHECK (project_role IN (
    'sistem_yoneticisi', 'patron', 'proje_muduru', 'saha_muhendisi',
    'hakedis_sorumlusu', 'muhasebe', 'satin_alma', 'taseron', 'izleyici'
  )),
  is_active BOOLEAN NOT NULL DEFAULT true,
  assigned_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_project_members_company_user ON public.project_members(company_id, user_id);

-- 5. Rol yetki matrisi özelleştirmeleri
CREATE TABLE IF NOT EXISTS public.role_permission_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  role_key TEXT NOT NULL,
  resource_key TEXT NOT NULL,
  action_key TEXT NOT NULL CHECK (action_key IN ('view', 'create', 'update', 'approve', 'cancel', 'export')),
  allowed BOOLEAN NOT NULL,
  own_only BOOLEAN NOT NULL DEFAULT false,
  updated_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, role_key, resource_key, action_key)
);

-- 6. Merkezi değişmez işlem geçmişi (append-only audit_logs)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
  project_id UUID,
  actor_id UUID,
  actor_email TEXT DEFAULT '',
  actor_role TEXT DEFAULT '',
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  outcome TEXT NOT NULL DEFAULT 'allowed' CHECK (outcome IN ('allowed', 'denied')),
  before_data JSONB,
  after_data JSONB,
  reason TEXT DEFAULT '',
  ip_address TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_company_time ON public.audit_logs(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs kayıtları değiştirilemez veya silinemez (append-only)';
END;
$$;

DROP TRIGGER IF EXISTS trg_immutable_audit_logs ON public.audit_logs;
CREATE TRIGGER trg_immutable_audit_logs
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- 7. Son aktif sistem yöneticisini koruma trigger'ı
CREATE OR REPLACE FUNCTION public.prevent_last_admin_removal()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  remaining INT;
BEGIN
  IF (TG_OP = 'DELETE' AND OLD.company_role = 'sistem_yoneticisi' AND OLD.is_active = true)
     OR (TG_OP = 'UPDATE' AND OLD.company_role = 'sistem_yoneticisi' AND OLD.is_active = true
         AND (NEW.company_role <> 'sistem_yoneticisi' OR NEW.is_active = false)) THEN
    SELECT count(*) INTO remaining
    FROM public.company_members
    WHERE company_id = OLD.company_id
      AND company_role = 'sistem_yoneticisi'
      AND is_active = true
      AND id <> OLD.id;
    IF remaining = 0 THEN
      RAISE EXCEPTION 'Son aktif sistem yöneticisi silinemez veya pasifleştirilemez.';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_last_admin_removal ON public.company_members;
CREATE TRIGGER trg_prevent_last_admin_removal
  BEFORE UPDATE OR DELETE ON public.company_members
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_last_admin_removal();

-- 8. Ortak onay altyapısı (standart + 2 aşamalı hakediş: teknik onay -> finansal tahakkuk)
CREATE TABLE IF NOT EXISTS public.approval_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID,
  workflow_type TEXT NOT NULL DEFAULT 'standard'
    CHECK (workflow_type IN ('standard', 'hakedis_two_stage')),
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'taslak'
    CHECK (status IN ('taslak', 'onayda', 'onayli', 'teknik_onayda', 'teknik_onayli', 'tahakkuk_edildi', 'iade', 'iptal')),
  created_by UUID NOT NULL,
  assigned_to UUID,
  assigned_role TEXT DEFAULT '',
  next_action TEXT DEFAULT '',
  due_date DATE,
  decision_reason TEXT DEFAULT '',
  technical_approved_by UUID,
  technical_approved_at TIMESTAMPTZ,
  accrued_by UUID,
  accrued_at TIMESTAMPTZ,
  decided_by UUID,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_approval_requests_company_status ON public.approval_requests(company_id, status, assigned_to);

CREATE TABLE IF NOT EXISTS public.approval_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.approval_requests(id) ON DELETE CASCADE,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  actor_id UUID NOT NULL,
  actor_name TEXT DEFAULT '',
  reason TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_approval_events_req ON public.approval_events(request_id, created_at ASC);

-- 9. Uygulama içi bildirimler
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID,
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  body TEXT DEFAULT '',
  entity_type TEXT DEFAULT '',
  entity_id TEXT DEFAULT '',
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'action_required', 'success')),
  is_read BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);

-- 10. RLS ve anon kapama (yeni 5 tablo)
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'project_members',
    'role_permission_overrides',
    'audit_logs',
    'approval_requests',
    'approval_events',
    'notifications'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated;', t);
  END LOOP;
END
$$;
