-- ============================================================================
-- ŞANTİYE ERP - SÖZLEŞME VE POZ YÖNETİMİ ATOMİK RPC FONKSİYONLARI
-- Zeyilname onaylama, versiyonlama ve çok aşamalı sözleşme onayını
-- tek PostgreSQL transaction içinde gerçekleştirir.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.approve_contract_amendment(
  p_amendment_id UUID,
  p_approver TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_amend RECORD;
  v_contract RECORD;
  v_new_version INT;
  v_new_amount NUMERIC(18,2);
BEGIN
  IF NOT private.has_active_access() THEN
    RAISE EXCEPTION 'Yetkisiz erişim.';
  END IF;

  SELECT * INTO v_amend
  FROM public.contract_amendments
  WHERE id = p_amendment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Zeyilname bulunamadı: %', p_amendment_id;
  END IF;

  IF v_amend.status = 'onaylandi' THEN
    RAISE EXCEPTION 'Bu zeyilname zaten onaylanmış.';
  END IF;

  SELECT * INTO v_contract
  FROM public.erp_contracts
  WHERE id = v_amend.contract_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sözleşme bulunamadı: %', v_amend.contract_id;
  END IF;

  v_new_version := COALESCE(v_contract.current_version, 1) + 1;
  v_new_amount := ROUND(COALESCE(v_contract.current_amount, 0) + COALESCE(v_amend.amount_diff, 0), 2);

  UPDATE public.contract_amendments
  SET status = 'onaylandi',
      approved_by = p_approver,
      approved_at = now(),
      created_version_no = v_new_version
  WHERE id = p_amendment_id;

  UPDATE public.erp_contracts
  SET current_amount = v_new_amount,
      current_version = v_new_version,
      status = CASE WHEN COALESCE(v_amend.extra_days, 0) > 0 THEN 'suresi_uzatildi' ELSE status END,
      updated_at = now()
  WHERE id = v_contract.id;

  INSERT INTO public.contract_versions (
    contract_id, version_no, reason, amount_snapshot, created_by
  ) VALUES (
    v_contract.id,
    v_new_version,
    'Zeyilname ' || v_amend.amendment_no || ': ' || COALESCE(v_amend.description, ''),
    v_new_amount,
    p_approver
  );

  INSERT INTO public.contract_audit_logs (
    project_id, entity_type, entity_id, action, changed_by, old_value, new_value, description
  ) VALUES (
    v_contract.project_id,
    'amendment',
    v_contract.id,
    'amendment_approved',
    p_approver,
    jsonb_build_object('current_amount', v_contract.current_amount, 'version', v_contract.current_version),
    jsonb_build_object('current_amount', v_new_amount, 'version', v_new_version),
    v_amend.amendment_no || ' atomik transaction ile onaylandı (v' || v_new_version || ')'
  );

  RETURN jsonb_build_object(
    'success', true,
    'new_version', v_new_version,
    'new_amount', v_new_amount
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.approve_contract_amendment(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_contract_amendment(UUID, TEXT) TO authenticated;

-- Çok aşamalı sözleşme onayı RPC
CREATE OR REPLACE FUNCTION public.approve_contract_step(
  p_contract_id UUID,
  p_step TEXT,
  p_approver TEXT,
  p_note TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_contract RECORD;
  v_next_approval_status TEXT;
  v_next_status TEXT;
  v_approvals JSONB;
BEGIN
  IF NOT private.has_active_access() THEN
    RAISE EXCEPTION 'Yetkisiz erişim.';
  END IF;

  SELECT * INTO v_contract
  FROM public.erp_contracts
  WHERE id = p_contract_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sözleşme bulunamadı.';
  END IF;

  v_approvals := COALESCE(v_contract.approvals, '{}'::jsonb);
  v_approvals := jsonb_set(
    v_approvals,
    ARRAY[p_step],
    jsonb_build_object('user', p_approver, 'date', now(), 'note', COALESCE(p_note, ''), 'status', 'onaylandi'),
    true
  );

  v_next_approval_status := CASE p_step
    WHEN 'teknik' THEN 'pm_onay'
    WHEN 'pm' THEN 'finans_onay'
    WHEN 'finans' THEN 'yonetici_onay'
    WHEN 'yonetici' THEN 'onaylandi'
    ELSE v_contract.approval_status
  END;

  v_next_status := CASE WHEN p_step = 'yonetici' THEN 'aktif' ELSE 'onay_bekliyor' END;

  UPDATE public.erp_contracts
  SET approvals = v_approvals,
      approval_status = v_next_approval_status,
      status = v_next_status,
      updated_at = now()
  WHERE id = p_contract_id;

  INSERT INTO public.contract_audit_logs (
    project_id, entity_type, entity_id, action, changed_by, description
  ) VALUES (
    v_contract.project_id,
    'contract',
    p_contract_id,
    'approve_step_' || p_step,
    p_approver,
    'Onay adımı tamamlandı: ' || p_step || ' -> ' || v_next_approval_status
  );

  RETURN jsonb_build_object(
    'success', true,
    'approval_status', v_next_approval_status,
    'status', v_next_status,
    'approvals', v_approvals
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.approve_contract_step(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_contract_step(UUID, TEXT, TEXT, TEXT) TO authenticated;
