-- ============================================================================
-- RAUMOPS ERP — ADIM 10B: YEŞİL DEFTER GERİ ALMA (033 DOWN)
-- ============================================================================

DROP TRIGGER IF EXISTS trg_guard_green_book_movements ON public.green_book_movements;
DROP FUNCTION IF EXISTS public.fn_guard_green_book_movements();

DROP TRIGGER IF EXISTS trg_guard_green_book_periods ON public.green_book_periods;
DROP FUNCTION IF EXISTS public.fn_guard_green_book_periods();

DROP TABLE IF EXISTS public.green_book_movements;
DROP TABLE IF EXISTS public.green_book_periods;

NOTIFY pgrst, 'reload schema';
