-- Kullanıcı türleri (admin, user/müşteri), müşteri rolleri (muteahhit, sef, isci), planlar (free, individual, team) ve ad/soyad/şirket/pozisyon/takım alanları
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS first_name TEXT,
  ADD COLUMN IF NOT EXISTS last_name TEXT,
  ADD COLUMN IF NOT EXISTS company TEXT,
  ADD COLUMN IF NOT EXISTS position TEXT,
  ADD COLUMN IF NOT EXISTS customer_role TEXT,
  ADD COLUMN IF NOT EXISTS team_leader_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_project_ids UUID[] DEFAULT '{}'::uuid[];

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('admin', 'user'));

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_customer_role_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_customer_role_check
  CHECK (customer_role IS NULL OR customer_role IN ('muteahhit', 'sef', 'isci'));

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_plan_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_plan_check
  CHECK (plan IN ('free', 'individual', 'team', 'pro', 'enterprise'));
