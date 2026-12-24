-- ============================================================================
-- RAUMOPS ERP — SIRA 1: ÇİFT PROFİL SÜRÜMLÜ KURAL MOTORU (030 UP)
-- Kapsam:
--   1. rule_profiles & rule_profile_versions (OZEL hazır; KAMU doğrulama kilidiyle)
--   2. erp_contracts: rule_profile_version_id, rule_profile_snapshot, cost_plus_fee_rate
--   3. Yürürlükteki sözleşmenin profil değişimini engelleyen DB trigger'ı
-- Geri alma: 030_dual_profile_rule_engine.down.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.rule_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  profile_code TEXT NOT NULL CHECK (profile_code IN ('OZEL', 'KAMU')),
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_rule_profiles_scope_code
  ON public.rule_profiles(COALESCE(company_id, '00000000-0000-0000-0000-000000000000'::uuid), profile_code);

CREATE TABLE IF NOT EXISTS public.rule_profile_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.rule_profiles(id) ON DELETE CASCADE,
  version_no INTEGER NOT NULL CHECK (version_no >= 1),
  version_label TEXT NOT NULL,
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to DATE,
  rules_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  legal_basis_summary TEXT NOT NULL DEFAULT '',
  legal_verified_by UUID,
  legal_verified_at TIMESTAMPTZ,
  is_ready BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (profile_id, version_no)
);

ALTER TABLE public.erp_contracts
  ADD COLUMN IF NOT EXISTS rule_profile_version_id UUID REFERENCES public.rule_profile_versions(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS rule_profile_snapshot JSONB,
  ADD COLUMN IF NOT EXISTS cost_plus_fee_rate NUMERIC(6,4) CHECK (cost_plus_fee_rate IS NULL OR (cost_plus_fee_rate >= 0 AND cost_plus_fee_rate <= 1));

-- Yürürlükteki sözleşmenin profili değiştirilemez (SPEC değişmez kuralı)
CREATE OR REPLACE FUNCTION public.prevent_active_contract_profile_change()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status IN ('yururlukte', 'askida', 'tamamlandi', 'feshedildi') THEN
    IF NEW.rule_profile_version_id IS DISTINCT FROM OLD.rule_profile_version_id THEN
      RAISE EXCEPTION 'ACTIVE_CONTRACT_PROFILE_LOCKED: Yürürlükteki sözleşmenin kural profili değiştirilemez.'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_lock_active_contract_rule_profile ON public.erp_contracts;
CREATE TRIGGER trg_lock_active_contract_rule_profile
  BEFORE UPDATE ON public.erp_contracts
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_active_contract_profile_change();

-- Global başlangıç profilleri: OZEL hazır (is_ready=true), KAMU yeri hazır ama doğrulama bekliyor (is_ready=false)
INSERT INTO public.rule_profiles (company_id, profile_code, name, description)
VALUES
  (NULL, 'OZEL', 'Özel Sektör Sözleşme Profili', 'Kurallar sözleşmeden gelir; boş alanlarda varsayım yapılmaz, TBK md. 470 vd. uyarısı üretilir.'),
  (NULL, 'KAMU', 'Kamu İhale Sözleşme Profili', '4734, 4735 ve Yapım İşleri Genel Şartnamesi esaslı profil. Resmî metin doğrulanıp onaylanmadan hazır gösterilmez.')
ON CONFLICT DO NOTHING;

INSERT INTO public.rule_profile_versions (
  profile_id, version_no, version_label, effective_from, rules_json, legal_basis_summary, is_ready
)
SELECT
  rp.id,
  1,
  CASE WHEN rp.profile_code = 'OZEL' THEN 'OZEL-v1.0' ELSE 'KAMU-v1.0-TASLAK' END,
  DATE '2026-01-01',
  CASE WHEN rp.profile_code = 'OZEL' THEN
    '{"workIncrease":{"goturuPct":null,"birimFiyatPct":null,"authorizedMaxPct":null},"emptyClausePolicy":"warn_tbk_470_no_assumption","approvalFlow":"two_stage","formTemplate":"ozel_standart"}'::jsonb
  ELSE
    '{"workIncrease":{"goturuPct":10,"birimFiyatPct":20,"authorizedMaxPct":40,"status":"DOGRULANMADI"},"emptyClausePolicy":"enforce_statutory","approvalFlow":"two_stage","formTemplate":"kamu_yigs"}'::jsonb
  END,
  CASE WHEN rp.profile_code = 'OZEL' THEN
    'TBK md. 470 vd. — Sözleşme serbestisi esastır; boş bırakılan ticari şartlar uygulanmaz.'
  ELSE
    '4734 / 4735 / YİGŞ — DOĞRULANMADI (güncel resmî metin doğrulaması ve kullanıcı onayı bekleniyor).'
  END,
  CASE WHEN rp.profile_code = 'OZEL' THEN true ELSE false END
FROM public.rule_profiles rp
WHERE rp.company_id IS NULL
ON CONFLICT (profile_id, version_no) DO NOTHING;

-- RLS & Anon kapatma
ALTER TABLE public.rule_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.rule_profiles FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.rule_profiles TO authenticated;

ALTER TABLE public.rule_profile_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.rule_profile_versions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.rule_profile_versions TO authenticated;
