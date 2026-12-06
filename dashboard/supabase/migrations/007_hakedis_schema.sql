-- Hakediş İnteraktif Giriş Sistemi Şeması (16 Excel sayfası karşılığı)

CREATE TABLE IF NOT EXISTS public.hakedis_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  report_no TEXT NOT NULL DEFAULT 'Hak.01',
  period_index INT NOT NULL DEFAULT 1 CHECK (period_index BETWEEN 1 AND 15),
  employer_name TEXT DEFAULT '',
  contractor_name TEXT DEFAULT '',
  site_location TEXT DEFAULT '',
  work_name TEXT DEFAULT '',
  start_date DATE,
  end_date DATE,
  contract_amount NUMERIC(15,2) DEFAULT 0,
  prepared_by TEXT DEFAULT '',
  issue_date DATE DEFAULT CURRENT_DATE,
  contract_no TEXT DEFAULT '',
  manufacturing_period TEXT DEFAULT '',
  kdv_rate NUMERIC(5,2) DEFAULT 20,
  tevkifat_rate NUMERIC(5,2) DEFAULT 40,
  advance_given NUMERIC(15,2) DEFAULT 0,
  advance_rate NUMERIC(5,2) DEFAULT 0,
  collateral_rate NUMERIC(5,2) DEFAULT 0,
  barter_given NUMERIC(15,2) DEFAULT 0,
  barter_rate NUMERIC(5,2) DEFAULT 0,
  stopaj_rate NUMERIC(5,2) DEFAULT 0,
  cash_rate NUMERIC(5,2) DEFAULT 50,
  check_rate NUMERIC(5,2) DEFAULT 50,
  check_maturity TEXT DEFAULT '90 Gün',
  approvals JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(project_id, report_no)
);

CREATE TABLE IF NOT EXISTS public.hakedis_icmal_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  row_no INT NOT NULL,
  section TEXT NOT NULL DEFAULT 'Sözleşme İşleri',
  contract_code TEXT DEFAULT '',
  description TEXT NOT NULL,
  discovery_qty NUMERIC(15,3) DEFAULT 0,
  unit TEXT DEFAULT 'm²',
  unit_price NUMERIC(15,2) DEFAULT 0,
  metraj_sheet TEXT DEFAULT '01',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.hakedis_metraj_rows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  sheet_no TEXT NOT NULL, -- '01' .. '11'
  period_index INT NOT NULL DEFAULT 1 CHECK (period_index BETWEEN 1 AND 15),
  row_no INT NOT NULL DEFAULT 1,
  record_date DATE,
  protocol_no TEXT DEFAULT '',
  description TEXT DEFAULT '',
  adet NUMERIC(14,3) DEFAULT 1,
  benzer NUMERIC(14,3) DEFAULT 1,
  width NUMERIC(14,3) DEFAULT 1,
  length NUMERIC(14,3) DEFAULT 1,
  height NUMERIC(14,3) DEFAULT 1,
  unit TEXT DEFAULT 'm²',
  manual_qty NUMERIC(14,3),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.hakedis_deductions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  row_no INT NOT NULL,
  group_name TEXT NOT NULL,
  description TEXT NOT NULL,
  period_amounts JSONB DEFAULT '{}'::jsonb, -- {"1": 0, "2": 0, ... "15": 0}
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(project_id, row_no)
);

GRANT ALL ON public.hakedis_reports TO anon, authenticated;
GRANT ALL ON public.hakedis_icmal_items TO anon, authenticated;
GRANT ALL ON public.hakedis_metraj_rows TO anon, authenticated;
GRANT ALL ON public.hakedis_deductions TO anon, authenticated;
