-- Migration 008: 초대 코드 재발급 + 멤버·그룹 수정 권한 축소
-- 실행 일자: 2026-12-26
-- Supabase SQL Editor에서 실행하세요. 코드 배포 전에 먼저 실행해야 합니다.
-- 기존 초대 코드는 재발급하기 전까지 그대로 유효합니다.

BEGIN;

-- 1. 초대 코드 생성을 트리거에서 컬럼 기본값으로 변경
--    random()은 예측 가능하므로 암호용 난수를 쓰는 gen_random_uuid()의 앞 12자리(48비트)를 사용
DROP TRIGGER IF EXISTS set_invite_code ON public.groups;
DROP FUNCTION IF EXISTS public.generate_invite_code();
ALTER TABLE public.groups
  ALTER COLUMN invite_code SET DEFAULT upper(left(replace(gen_random_uuid()::text, '-', ''), 12));

-- 2. 자기 그룹의 초대 코드 재발급. 이전 코드는 즉시 무효가 된다
CREATE OR REPLACE FUNCTION public.regenerate_invite_code()
RETURNS TEXT AS $$
  UPDATE public.groups SET invite_code = DEFAULT
  WHERE id = public.user_group_id()
  RETURNING invite_code;
$$ LANGUAGE sql SECURITY DEFINER SET search_path = '';

REVOKE ALL ON FUNCTION public.regenerate_invite_code() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.regenerate_invite_code() TO authenticated;

-- 3. 직접 수정은 이름만 허용 (role, group_id, invite_code 변경 차단)
REVOKE UPDATE ON public.members, public.groups FROM authenticated;
GRANT UPDATE (name) ON public.members TO authenticated;
GRANT UPDATE (name) ON public.groups TO authenticated;

COMMIT;
