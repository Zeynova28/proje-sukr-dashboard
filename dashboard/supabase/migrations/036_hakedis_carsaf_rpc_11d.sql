-- ============================================================================
-- RAUMOPS ERP — ADIM 11D: DETERMINİSTİK ÇARŞAF AGGREGATION RPC (036 UP)
-- Kapsam:
--   - fn_get_hakedis_carsaf(p_contract_id, p_period_no, p_ledger_direction)
--   - Kümülatif fark yuvarlama düzeltmesi:
--       curr_period_amount = total_cum_amount - prev_cum_amount
--     (ROUND(curr*price,2) kaynaklı 0,01 TL Mutabakat M3 sapmasını tamamen önler)
--   - İhzarat hareketlerini imalattan ayrı toplar (iki kez ödeme engeli)
--   - is_overrun + overrun_qty döner
--   - SECURITY INVOKER (RLS uyumlu), anon'a tamamen kapalı
-- Geri alma: 036_hakedis_carsaf_rpc_11d.down.sql
-- ============================================================================

CREATE OR REPLACE FUNCTION public.fn_get_hakedis_carsaf(
  p_contract_id UUID,
  p_period_no INTEGER,
  p_ledger_direction TEXT DEFAULT 'isveren'
)
RETURNS TABLE (
  contract_position_id UUID,
  poz_code TEXT,
  description TEXT,
  unit TEXT,
  contract_qty NUMERIC(18, 4),
  unit_price NUMERIC(18, 4),
  prev_cum_qty NUMERIC(18, 4),
  curr_period_qty NUMERIC(18, 4),
  total_cum_qty NUMERIC(18, 4),
  prev_cum_amount NUMERIC(18, 2),
  curr_period_amount NUMERIC(18, 2),
  total_cum_amount NUMERIC(18, 2),
  ihzarat_gelen NUMERIC(18, 4),
  ihzarat_odenen NUMERIC(18, 4),
  ihzarat_ise_giren NUMERIC(18, 4),
  ihzarat_kalan NUMERIC(18, 4),
  is_overrun BOOLEAN,
  overrun_qty NUMERIC(18, 4)
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
  WITH aggregated_gb AS (
    SELECT
      m.contract_position_id,
      COALESCE(SUM(m.quantity) FILTER (
        WHERE p.period_no < p_period_no
          AND m.movement_kind IN ('imalat', 'duzeltme')
      ), 0)::NUMERIC(18, 4) AS prev_cum_qty,
      COALESCE(SUM(m.quantity) FILTER (
        WHERE p.period_no = p_period_no
          AND m.movement_kind IN ('imalat', 'duzeltme')
      ), 0)::NUMERIC(18, 4) AS curr_period_qty,
      COALESCE(SUM(m.quantity) FILTER (
        WHERE p.period_no <= p_period_no
          AND m.movement_kind IN ('imalat', 'duzeltme')
      ), 0)::NUMERIC(18, 4) AS total_cum_qty,
      COALESCE(SUM(m.quantity) FILTER (WHERE m.movement_kind = 'ihzarat_gelen'), 0)::NUMERIC(18, 4) AS ihzarat_gelen,
      COALESCE(SUM(m.quantity) FILTER (WHERE m.movement_kind = 'ihzarat_odenen'), 0)::NUMERIC(18, 4) AS ihzarat_odenen,
      COALESCE(SUM(m.quantity) FILTER (WHERE m.movement_kind = 'ihzarat_ise_giren'), 0)::NUMERIC(18, 4) AS ihzarat_ise_giren
    FROM public.green_book_movements m
    JOIN public.green_book_periods p ON p.id = m.period_id
    WHERE m.contract_id = p_contract_id
      AND p.ledger_direction = p_ledger_direction
      AND p.period_no <= p_period_no
      AND NOT m.is_reversed
    GROUP BY m.contract_position_id
  ),
  computed AS (
    SELECT
      cp.id AS contract_position_id,
      cp.poz_no::TEXT AS poz_code,
      cp.name::TEXT AS description,
      cp.unit::TEXT AS unit,
      cp.contract_qty::NUMERIC(18, 4) AS contract_qty,
      cp.unit_price::NUMERIC(18, 4) AS unit_price,
      COALESCE(ag.prev_cum_qty, 0)::NUMERIC(18, 4) AS prev_cum_qty,
      COALESCE(ag.curr_period_qty, 0)::NUMERIC(18, 4) AS curr_period_qty,
      COALESCE(ag.total_cum_qty, 0)::NUMERIC(18, 4) AS total_cum_qty,
      ROUND(COALESCE(ag.prev_cum_qty, 0) * cp.unit_price, 2)::NUMERIC(18, 2) AS prev_cum_amount,
      ROUND(COALESCE(ag.total_cum_qty, 0) * cp.unit_price, 2)::NUMERIC(18, 2) AS total_cum_amount,
      COALESCE(ag.ihzarat_gelen, 0)::NUMERIC(18, 4) AS ihzarat_gelen,
      COALESCE(ag.ihzarat_odenen, 0)::NUMERIC(18, 4) AS ihzarat_odenen,
      COALESCE(ag.ihzarat_ise_giren, 0)::NUMERIC(18, 4) AS ihzarat_ise_giren
    FROM public.contract_positions cp
    LEFT JOIN aggregated_gb ag ON ag.contract_position_id = cp.id
    WHERE cp.contract_id = p_contract_id
      AND NOT cp.is_cancelled
  )
  SELECT
    c.contract_position_id,
    c.poz_code,
    c.description,
    c.unit,
    c.contract_qty,
    c.unit_price,
    c.prev_cum_qty,
    c.curr_period_qty,
    c.total_cum_qty,
    c.prev_cum_amount,
    -- Kümülatif fark yuvarlama politikası: prev + curr === total her zaman kuruşuna kadar tutar
    (c.total_cum_amount - c.prev_cum_amount)::NUMERIC(18, 2) AS curr_period_amount,
    c.total_cum_amount,
    c.ihzarat_gelen,
    c.ihzarat_odenen,
    c.ihzarat_ise_giren,
    (c.ihzarat_gelen - c.ihzarat_ise_giren)::NUMERIC(18, 4) AS ihzarat_kalan,
    (c.total_cum_qty > c.contract_qty) AS is_overrun,
    GREATEST(c.total_cum_qty - c.contract_qty, 0)::NUMERIC(18, 4) AS overrun_qty
  FROM computed c
  ORDER BY c.poz_code;
$$;

REVOKE ALL ON FUNCTION public.fn_get_hakedis_carsaf(UUID, INTEGER, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_get_hakedis_carsaf(UUID, INTEGER, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_get_hakedis_carsaf(UUID, INTEGER, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
