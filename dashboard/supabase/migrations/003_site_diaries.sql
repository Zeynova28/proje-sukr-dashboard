-- Her proje için günlük şantiye defteri (Şantiye Günlüğü) tablosu.

CREATE TABLE IF NOT EXISTS public.site_diaries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  diary_date date NOT NULL,
  weather text NOT NULL DEFAULT 'Güneşli',
  temperature integer NOT NULL DEFAULT 12,
  tech_count integer NOT NULL DEFAULT 0,
  master_count integer NOT NULL DEFAULT 0,
  worker_count integer NOT NULL DEFAULT 0,
  other_count integer NOT NULL DEFAULT 0,
  prev_total_count integer NOT NULL DEFAULT 0,
  concrete_volume numeric(10,2) NOT NULL DEFAULT 0,
  notes text NOT NULL DEFAULT '',
  works jsonb NOT NULL DEFAULT '[]'::jsonb,
  materials jsonb NOT NULL DEFAULT '[]'::jsonb,
  issues jsonb NOT NULL DEFAULT '[]'::jsonb,
  measures jsonb NOT NULL DEFAULT '[]'::jsonb,
  highlights jsonb NOT NULL DEFAULT '[]'::jsonb,
  attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, diary_date)
);

CREATE INDEX IF NOT EXISTS idx_site_diaries_project_date
  ON public.site_diaries (project_id, diary_date DESC);

CREATE OR REPLACE FUNCTION public.set_site_diaries_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_site_diaries_updated_at ON public.site_diaries;
CREATE TRIGGER trg_site_diaries_updated_at
BEFORE UPDATE ON public.site_diaries
FOR EACH ROW
EXECUTE FUNCTION public.set_site_diaries_updated_at();
