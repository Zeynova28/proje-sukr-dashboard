-- ============================================================================
-- RAUMOPS ERP - STOK HAREKETLERI, IK/PUANTAJ, SATIN ALMA, FATURA & MUHASEBE (020)
-- Tablo Esleme Tablosundaki kalan tum cekirdek ERP tablolarini tamamlar.
-- ============================================================================

-- 1. STOK HAREKETLERI (stock_movements)
ALTER TABLE public.materials
  ADD COLUMN IF NOT EXISTS resource_id UUID REFERENCES public.position_resources(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  warehouse_id UUID NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  location_id UUID REFERENCES public.warehouse_locations(id) ON DELETE SET NULL,
  material_id UUID NOT NULL REFERENCES public.materials(id) ON DELETE RESTRICT,
  movement_type TEXT NOT NULL
    CHECK (movement_type IN ('giris', 'cikis', 'transfer', 'iade', 'sayim_fazla', 'sayim_eksik', 'fire')),
  quantity NUMERIC(16,4) NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL DEFAULT 'adet',
  unit_cost NUMERIC(18,4) NOT NULL DEFAULT 0,
  total_cost NUMERIC(18,2) GENERATED ALWAYS AS (ROUND(quantity * unit_cost, 2)) STORED,
  movement_date DATE NOT NULL DEFAULT CURRENT_DATE,
  document_no TEXT DEFAULT '',
  party_id UUID REFERENCES public.parties(id) ON DELETE SET NULL,
  wbs_node_id UUID REFERENCES public.wbs_nodes(id) ON DELETE SET NULL,
  project_position_id UUID REFERENCES public.project_positions(id) ON DELETE SET NULL,
  cost_center_id UUID REFERENCES public.cost_centers(id) ON DELETE SET NULL,
  notes TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_stock_movements_proj ON public.stock_movements(project_id, material_id, movement_date);

-- 2. IK & PUANTAJ (employees, timesheets)
CREATE TABLE IF NOT EXISTS public.employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  trade TEXT NOT NULL DEFAULT 'genel',
  employment_type TEXT NOT NULL DEFAULT 'kendi'
    CHECK (employment_type IN ('kendi', 'taseron', 'sozlesmeli')),
  party_id UUID REFERENCES public.parties(id) ON DELETE SET NULL,
  default_project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  hourly_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  daily_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  phone TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.timesheets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  work_date DATE NOT NULL DEFAULT CURRENT_DATE,
  trade TEXT NOT NULL DEFAULT '',
  regular_hours NUMERIC(6,2) NOT NULL DEFAULT 8 CHECK (regular_hours >= 0),
  overtime_hours NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (overtime_hours >= 0),
  cost_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  wbs_node_id UUID REFERENCES public.wbs_nodes(id) ON DELETE SET NULL,
  project_position_id UUID REFERENCES public.project_positions(id) ON DELETE SET NULL,
  cost_center_id UUID REFERENCES public.cost_centers(id) ON DELETE SET NULL,
  approval_status TEXT NOT NULL DEFAULT 'taslak'
    CHECK (approval_status IN ('taslak', 'onaylandi', 'reddedildi')),
  notes TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (employee_id, project_id, work_date)
);
CREATE INDEX IF NOT EXISTS idx_timesheets_proj_date ON public.timesheets(project_id, work_date);

-- 3. SATIN ALMA (purchase_requests, purchase_orders)
CREATE TABLE IF NOT EXISTS public.purchase_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  request_no TEXT NOT NULL,
  request_date DATE NOT NULL DEFAULT CURRENT_DATE,
  needed_date DATE,
  status TEXT NOT NULL DEFAULT 'taslak'
    CHECK (status IN ('taslak', 'onay_bekliyor', 'onaylandi', 'siparise_donustu', 'reddedildi', 'iptal')),
  requested_by TEXT DEFAULT '',
  approved_by TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, request_no)
);

CREATE TABLE IF NOT EXISTS public.purchase_request_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.purchase_requests(id) ON DELETE CASCADE,
  material_id UUID REFERENCES public.materials(id) ON DELETE SET NULL,
  resource_id UUID REFERENCES public.position_resources(id) ON DELETE SET NULL,
  project_position_id UUID REFERENCES public.project_positions(id) ON DELETE SET NULL,
  wbs_node_id UUID REFERENCES public.wbs_nodes(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  quantity NUMERIC(16,4) NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL DEFAULT 'adet',
  estimated_unit_price NUMERIC(18,4) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  order_no TEXT NOT NULL,
  request_id UUID REFERENCES public.purchase_requests(id) ON DELETE SET NULL,
  party_id UUID REFERENCES public.parties(id) ON DELETE SET NULL,
  contract_id UUID REFERENCES public.erp_contracts(id) ON DELETE SET NULL,
  order_date DATE NOT NULL DEFAULT CURRENT_DATE,
  delivery_date DATE,
  currency TEXT NOT NULL DEFAULT 'TRY',
  total_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  vat_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'taslak'
    CHECK (status IN ('taslak', 'onaylandi', 'kismi_teslim', 'teslim_edildi', 'iptal')),
  notes TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, order_no)
);

CREATE TABLE IF NOT EXISTS public.purchase_order_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  request_line_id UUID REFERENCES public.purchase_request_lines(id) ON DELETE SET NULL,
  material_id UUID REFERENCES public.materials(id) ON DELETE SET NULL,
  project_position_id UUID REFERENCES public.project_positions(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  quantity NUMERIC(16,4) NOT NULL CHECK (quantity > 0),
  delivered_qty NUMERIC(16,4) NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'adet',
  unit_price NUMERIC(18,4) NOT NULL DEFAULT 0,
  line_amount NUMERIC(18,2) GENERATED ALWAYS AS (ROUND(quantity * unit_price, 2)) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. FATURA & MUHASEBE (invoices, invoice_lines, journal_entries, journal_lines)
CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  invoice_no TEXT NOT NULL,
  invoice_direction TEXT NOT NULL DEFAULT 'alis'
    CHECK (invoice_direction IN ('alis', 'satis')),
  invoice_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE,
  party_id UUID REFERENCES public.parties(id) ON DELETE SET NULL,
  hakedis_report_id UUID REFERENCES public.hakedis_reports(id) ON DELETE SET NULL,
  purchase_order_id UUID REFERENCES public.purchase_orders(id) ON DELETE SET NULL,
  subtotal_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  vat_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'TRY',
  status TEXT NOT NULL DEFAULT 'taslak'
    CHECK (status IN ('taslak', 'onaylandi', 'kismi_odendi', 'odendi', 'iptal')),
  notes TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, invoice_no)
);

CREATE TABLE IF NOT EXISTS public.invoice_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  cost_center_id UUID REFERENCES public.cost_centers(id) ON DELETE SET NULL,
  project_position_id UUID REFERENCES public.project_positions(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  quantity NUMERIC(16,4) NOT NULL DEFAULT 1,
  unit TEXT NOT NULL DEFAULT 'adet',
  unit_price NUMERIC(18,4) NOT NULL DEFAULT 0,
  vat_rate NUMERIC(5,2) NOT NULL DEFAULT 20,
  line_amount NUMERIC(18,2) GENERATED ALWAYS AS (ROUND(quantity * unit_price, 2)) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.journal_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  entry_no TEXT NOT NULL UNIQUE,
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  source_doc_type TEXT DEFAULT 'manuel',
  source_doc_id UUID,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'taslak'
    CHECK (status IN ('taslak', 'kesinlesti', 'iptal')),
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.journal_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id UUID NOT NULL REFERENCES public.journal_entries(id) ON DELETE CASCADE,
  account_code TEXT NOT NULL,
  account_name TEXT DEFAULT '',
  cost_center_id UUID REFERENCES public.cost_centers(id) ON DELETE SET NULL,
  party_id UUID REFERENCES public.parties(id) ON DELETE SET NULL,
  debit NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (credit >= 0),
  description TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_journal_lines_entry ON public.journal_lines(entry_id);

-- 5. RLS (tum yeni tablolarda private.has_active_access())
SELECT private.apply_active_rls('stock_movements');
SELECT private.apply_active_rls('employees');
SELECT private.apply_active_rls('timesheets');
SELECT private.apply_active_rls('purchase_requests');
SELECT private.apply_active_rls('purchase_request_lines');
SELECT private.apply_active_rls('purchase_orders');
SELECT private.apply_active_rls('purchase_order_lines');
SELECT private.apply_active_rls('invoices');
SELECT private.apply_active_rls('invoice_lines');
SELECT private.apply_active_rls('journal_entries');
SELECT private.apply_active_rls('journal_lines');
