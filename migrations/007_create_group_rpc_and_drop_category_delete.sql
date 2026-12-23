-- Migration 007: 그룹 생성 RPC 추가 + 공용 카테고리 삭제 함수 제거
-- 실행 일자: 2026-12-23
-- Supabase SQL Editor에서 실행하세요. 코드 배포 전에 먼저 실행해야 합니다.

BEGIN;

-- 1. delete_category_safe 제거
--    categories는 모든 그룹이 공유하는데 그룹 멤버라면 누구나 삭제할 수 있었다.
--    삭제되면 다른 그룹의 거래까지 '미분류'로 바뀐다. 앱에서 호출하는 곳은 없다.
DROP FUNCTION IF EXISTS public.delete_category_safe(UUID);

-- 2. 그룹 생성 + 생성자를 첫 멤버(admin)로 등록
--    005 이후 groups는 멤버만 조회할 수 있어, 클라이언트가 INSERT 직후 id와 초대코드를
--    되읽으면 RLS에 막힌다. 한 트랜잭션이라 멤버 등록이 실패하면 그룹도 남지 않는다.
CREATE OR REPLACE FUNCTION public.create_group(p_group_name TEXT, p_member_name TEXT)
RETURNS TABLE(group_id UUID, invite_code TEXT) AS $$
DECLARE
  v_group_id UUID;
  v_invite_code TEXT;
BEGIN
  INSERT INTO public.groups AS g (name) VALUES (p_group_name)
  RETURNING g.id, g.invite_code INTO v_group_id, v_invite_code;

  -- 미인증(user_id NULL)이거나 이미 다른 그룹에 있으면 제약 위반으로 전체 취소된다
  INSERT INTO public.members (group_id, user_id, name, role, avatar, color, bg_color)
  VALUES (v_group_id, auth.uid(), p_member_name, 'admin', '👤', '#3B82F6', '#3B82F6');

  RETURN QUERY SELECT v_group_id, v_invite_code;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

REVOKE ALL ON FUNCTION public.create_group(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_group(TEXT, TEXT) TO authenticated;

COMMIT;
