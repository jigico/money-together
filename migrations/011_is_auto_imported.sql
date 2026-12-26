-- Migration 011: 자동 등록된 내역인지 확인하는 함수
-- 실행 일자: 2026-12-27
-- Supabase SQL Editor에서 실행하세요. 실행 전에는 상세 화면에 자동 등록 표시만 나오지 않습니다.

BEGIN;

-- 수신 기록은 받은 본인만 볼 수 있으므로, 같은 그룹 구성원에게는 자동 등록 여부만 알려준다
CREATE OR REPLACE FUNCTION public.is_auto_imported(p_transaction_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.card_imports
    WHERE transaction_id = p_transaction_id AND group_id = public.user_group_id()
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE SET search_path = '';

REVOKE ALL ON FUNCTION public.is_auto_imported(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_auto_imported(UUID) TO authenticated;

COMMIT;
