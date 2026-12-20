-- ============================================================================
-- RAUMOPS ERP - SUNUCU TARAFI HESAPLAMA DOGRULAMA VE BUTUNLUK RPC/TRIGGER (014)
-- Istemci tarafindaki hesaplamalarin backend tarafinda da dogrulanmasini saglar.
-- ============================================================================

-- 1. contract_positions total_amount sunucu tarafi zorunlu hesaplama triggeri
CREATE OR REPLACE FUNCTION public.sync_contract_position_total()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.total_amount := ROUND(COALESCE(NEW.contract_qty, 0) * COALESCE(NEW.unit_price, 0), 2);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_contract_position_total ON public.contract_positions;
CREATE TRIGGER trg_sync_contract_position_total
  BEFORE INSERT OR UPDATE OF contract_qty, unit_price ON public.contract_positions
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_contract_position_total();

-- 2. Aktif kullanicinin rolunu donduren yardimci fonksiyon
CREATE OR REPLACE FUNCTION public.get_current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT COALESCE(
    (SELECT role FROM public.profiles WHERE id = (SELECT auth.uid()) LIMIT 1),
    'viewer'
  );
$$;

REVOKE EXECUTE ON FUNCTION public.get_current_user_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_current_user_role() TO authenticated;

-- 3. Sozlesme finansal & hesaplama butunluk dogrulama RPC
CREATE OR REPLACE FUNCTION public.verify_contract_financial_integrity(
  p_contract_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_contract RECORD;
  v_pos_total NUMERIC(18,2) := 0;
  v_pos_calc_total NUMERIC(18,2) := 0;
  v_over_limit_count INT := 0;
  v_pursantaj_sum NUMERIC(8,2) := 0;
  v_advance_given NUMERIC(18,2) := 0;
  v_advance_offset NUMERIC(18,2) := 0;
  v_bond_taken NUMERIC(18,2) := 0;
  v_bond_refund NUMERIC(18,2) := 0;
  v_amendment_count INT := 0;
BEGIN
  IF NOT private.has_active_access() THEN
    RAISE EXCEPTION 'Yetkisiz erisim.';
  END IF;

  SELECT * INTO v_contract
  FROM public.erp_contracts
  WHERE id = p_contract_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sozlesme bulunamadi: %', p_contract_id;
  END IF;

  SELECT
    COALESCE(SUM(total_amount), 0),
    COALESCE(SUM(ROUND(contract_qty * unit_price, 2)), 0),
    COALESCE(COUNT(*) FILTER (WHERE (COALESCE(prev_approved_qty, 0) + COALESCE(curr_approved_qty, 0)) > COALESCE(contract_qty, 0)), 0)
  INTO v_pos_total, v_pos_calc_total, v_over_limit_count
  FROM public.contract_positions
  WHERE contract_id = p_contract_id;

  SELECT COALESCE(SUM(pursantaj_rate), 0)
  INTO v_pursantaj_sum
  FROM public.contract_pursantaj_items
  WHERE contract_id = p_contract_id;

  SELECT
    COALESCE(SUM(amount) FILTER (WHERE movement_category = 'avans' AND movement_type = 'odeme'), 0),
    COALESCE(SUM(amount) FILTER (WHERE movement_category = 'avans' AND movement_type IN ('mahsup', 'kesinti')), 0),
    COALESCE(SUM(amount) FILTER (WHERE movement_category = 'teminat' AND movement_type IN ('kesinti', 'odeme')), 0),
    COALESCE(SUM(amount) FILTER (WHERE movement_category = 'teminat' AND movement_type = 'iade'), 0)
  INTO v_advance_given, v_advance_offset, v_bond_taken, v_bond_refund
  FROM public.contract_financial_movements
  WHERE contract_id = p_contract_id;

  SELECT COUNT(*) INTO v_amendment_count
  FROM public.contract_amendments
  WHERE contract_id = p_contract_id AND status = 'onaylandi';

  RETURN jsonb_build_object(
    'contract_id', p_contract_id,
    'contract_no', v_contract.contract_no,
    'current_version', v_contract.current_version,
    'current_amount', v_contract.current_amount,
    'position_stored_total', v_pos_total,
    'position_recalc_total', v_pos_calc_total,
    'position_totals_match', (v_pos_total = v_pos_calc_total),
    'over_limit_positions', v_over_limit_count,
    'pursantaj_sum', v_pursantaj_sum,
    'pursantaj_valid', (
      v_contract.contract_type NOT IN ('goturu_bedel', 'karma')
      OR ABS(v_pursantaj_sum - 100) < 0.01
      OR v_pursantaj_sum = 0
    ),
    'advance_given', v_advance_given,
    'advance_offset', v_advance_offset,
    'advance_remaining', GREATEST(0, v_advance_given - v_advance_offset),
    'bond_net_balance', GREATEST(0, v_bond_taken - v_bond_refund),
    'approved_amendments', v_amendment_count,
    'verified_by_role', public.get_current_user_role()
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.verify_contract_financial_integrity(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_contract_financial_integrity(UUID) TO authenticated;
