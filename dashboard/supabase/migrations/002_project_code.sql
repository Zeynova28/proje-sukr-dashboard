-- Her projeye otomatik benzersiz 6 haneli sayısal kod (ör. 831930) atar.

CREATE OR REPLACE FUNCTION public.generate_unique_project_code()
RETURNS text
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  candidate text;
BEGIN
  LOOP
    candidate := floor(100000 + random() * 900000)::int::text;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.projects WHERE code = candidate);
  END LOOP;
  RETURN candidate;
END;
$$;

ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS code text;

UPDATE public.projects
SET code = public.generate_unique_project_code()
WHERE code IS NULL;

ALTER TABLE public.projects ALTER COLUMN code SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'projects_code_key'
  ) THEN
    ALTER TABLE public.projects ADD CONSTRAINT projects_code_key UNIQUE (code);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.set_project_code_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.code IS NULL OR btrim(NEW.code) = '' THEN
    NEW.code := public.generate_unique_project_code();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_projects_set_code ON public.projects;
CREATE TRIGGER trg_projects_set_code
BEFORE INSERT ON public.projects
FOR EACH ROW
EXECUTE FUNCTION public.set_project_code_before_insert();
