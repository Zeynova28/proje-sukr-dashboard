-- Kullanıcı profilleri ve abonelik planları
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro', 'enterprise')),
  plan_status TEXT NOT NULL DEFAULT 'inactive' CHECK (plan_status IN ('inactive', 'active')),
  created_at TIMESTAMPTZ DEFAULT now()
);

GRANT ALL ON public.profiles TO anon, authenticated;

-- İlk kayıt olan kullanıcı otomatik admin + enterprise aktif, sonrakiler free + inactive olur
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  user_count INT;
BEGIN
  SELECT count(*) INTO user_count FROM public.profiles;
  INSERT INTO public.profiles (id, email, full_name, role, plan, plan_status)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    CASE WHEN user_count = 0 THEN 'admin' ELSE 'user' END,
    CASE WHEN user_count = 0 THEN 'enterprise' ELSE 'free' END,
    CASE WHEN user_count = 0 THEN 'active' ELSE 'inactive' END
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
