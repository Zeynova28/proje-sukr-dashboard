-- ============================================================================
-- ŞANTİYE ERP - SÖZLEŞME VE POZ YÖNETİMİ RLS (ROW LEVEL SECURITY) POLİTİKALARI
-- DİKKAT: Bu dosyayı uygulamadan önce uygulamanın Supabase Auth oturumlarıyla
-- çalıştığından emin olun. anon erişimini kapatır.
-- ============================================================================

ALTER TABLE public.position_library ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.position_price_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.position_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.position_analysis_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.erp_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contract_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contract_deductions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contract_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contract_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contract_pursantaj_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contract_amendments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contract_price_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contract_financial_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contract_audit_logs ENABLE ROW LEVEL SECURITY;

-- Kimliği doğrulanmış kullanıcılar için proje bazlı temel erişim
CREATE POLICY "auth_all_position_library" ON public.position_library
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "auth_all_position_price_versions" ON public.position_price_versions
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "auth_all_position_analyses" ON public.position_analyses
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "auth_all_position_analysis_resources" ON public.position_analysis_resources
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "auth_all_erp_contracts" ON public.erp_contracts
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "auth_all_contract_versions" ON public.contract_versions
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "auth_all_contract_deductions" ON public.contract_deductions
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "auth_all_contract_documents" ON public.contract_documents
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "auth_all_contract_positions" ON public.contract_positions
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "auth_all_contract_pursantaj_items" ON public.contract_pursantaj_items
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "auth_all_contract_amendments" ON public.contract_amendments
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "auth_all_contract_price_adjustments" ON public.contract_price_adjustments
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "auth_all_contract_financial_movements" ON public.contract_financial_movements
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "auth_all_contract_audit_logs" ON public.contract_audit_logs
  FOR ALL TO authenticated USING (true) WITH CHECK (true);
