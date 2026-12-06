-- Faz 1: Malzeme Kartı, Kategori, Birim, Depo ve Lokasyon Şeması

CREATE TABLE IF NOT EXISTS public.material_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES public.material_categories(id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  tech_template JSONB DEFAULT '[]'::jsonb,
  sort_order INT DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.material_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  unit_type TEXT NOT NULL DEFAULT 'miktar',
  symbol TEXT NOT NULL,
  precision INT NOT NULL DEFAULT 2,
  is_base BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.material_unit_conversions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_unit_id UUID NOT NULL REFERENCES public.material_units(id) ON DELETE CASCADE,
  to_unit_id UUID NOT NULL REFERENCES public.material_units(id) ON DELETE CASCADE,
  factor NUMERIC(16,6) NOT NULL CHECK (factor > 0),
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(from_unit_id, to_unit_id)
);

CREATE TABLE IF NOT EXISTS public.warehouses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  block_id UUID REFERENCES public.blocks(id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  warehouse_type TEXT NOT NULL DEFAULT 'ana' CHECK (warehouse_type IN ('ana', 'saha', 'blok', 'karantina', 'iade')),
  address TEXT,
  manager_name TEXT,
  capacity TEXT,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(project_id, code)
);

CREATE TABLE IF NOT EXISTS public.warehouse_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse_id UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES public.warehouse_locations(id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  storage_type TEXT DEFAULT 'raf',
  capacity TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(warehouse_id, code)
);

CREATE TABLE IF NOT EXISTS public.materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  category_id UUID REFERENCES public.material_categories(id) ON DELETE SET NULL,
  sub_category_id UUID REFERENCES public.material_categories(id) ON DELETE SET NULL,
  material_type TEXT DEFAULT 'sarfi' CHECK (material_type IN ('sarfi', 'demirbas', 'yari_mamul', 'hizmet')),
  brand TEXT,
  manufacturer TEXT,
  model TEXT,
  barcode TEXT,
  qr_code TEXT,
  tech_specs JSONB DEFAULT '{}'::jsonb,
  base_unit_id UUID REFERENCES public.material_units(id) ON DELETE SET NULL,
  alt_unit_id UUID REFERENCES public.material_units(id) ON DELETE SET NULL,
  conversion_factor NUMERIC(16,6) DEFAULT 1 CHECK (conversion_factor > 0),
  min_stock NUMERIC(14,3) DEFAULT 0 CHECK (min_stock >= 0),
  max_stock NUMERIC(14,3) DEFAULT 0 CHECK (max_stock >= 0),
  critical_level NUMERIC(14,3) DEFAULT 0 CHECK (critical_level >= 0),
  default_warehouse_id UUID REFERENCES public.warehouses(id) ON DELETE SET NULL,
  track_lot BOOLEAN NOT NULL DEFAULT false,
  track_expiry BOOLEAN NOT NULL DEFAULT false,
  require_qc BOOLEAN NOT NULL DEFAULT false,
  default_supplier TEXT,
  lead_time_days INT DEFAULT 0,
  min_order_qty NUMERIC(14,3) DEFAULT 1,
  cost_code TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(project_id, code)
);

GRANT ALL ON public.material_categories TO anon, authenticated;
GRANT ALL ON public.material_units TO anon, authenticated;
GRANT ALL ON public.material_unit_conversions TO anon, authenticated;
GRANT ALL ON public.warehouses TO anon, authenticated;
GRANT ALL ON public.warehouse_locations TO anon, authenticated;
GRANT ALL ON public.materials TO anon, authenticated;

-- Varsayılan inşaat birimleri
INSERT INTO public.material_units (code, name, unit_type, symbol, precision, is_base)
VALUES
  ('ADET', 'Adet', 'sayim', 'ad', 0, true),
  ('KG', 'Kilogram', 'agirlik', 'kg', 2, true),
  ('TON', 'Ton', 'agirlik', 't', 3, false),
  ('M', 'Metre', 'uzunluk', 'm', 2, true),
  ('M2', 'Metrekare', 'alan', 'm²', 2, true),
  ('M3', 'Metreküp', 'hacim', 'm³', 3, true),
  ('LT', 'Litre', 'hacim', 'lt', 2, false),
  ('TORBA', 'Torba', 'paket', 'torba', 0, false),
  ('PAKET', 'Paket', 'paket', 'pkt', 0, false)
ON CONFLICT (code) DO NOTHING;
