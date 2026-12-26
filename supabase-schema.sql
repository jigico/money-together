-- Money Together Supabase 데이터베이스 스키마 (Multi-Household Support)
-- 최종 업데이트: 2026-12-26 (migration 008까지 반영)

-- 1. Groups 테이블 (부부/가구 그룹)
CREATE TABLE IF NOT EXISTS groups (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  invite_code TEXT UNIQUE DEFAULT upper(left(replace(gen_random_uuid()::text, '-', ''), 12)),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. Members 테이블 (가족 구성원) - Auth 사용자와 연결
CREATE TABLE IF NOT EXISTS members (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) UNIQUE,
  name TEXT NOT NULL,
  role TEXT DEFAULT 'member' NOT NULL,
  avatar TEXT NOT NULL,
  color TEXT NOT NULL,
  bg_color TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Categories 테이블 (지출 카테고리) - 전체 공통 사용
-- is_system: true = 시스템 카테고리(미분류 등), 선택 UI에 노출 안 함
CREATE TABLE IF NOT EXISTS categories (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  icon TEXT NOT NULL,
  color TEXT NOT NULL,
  is_system BOOLEAN DEFAULT false NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. Transactions 테이블 (거래 내역) - group_id 추가
-- category_id: ON DELETE SET DEFAULT → 카테고리 삭제 시 '미분류'로 자동 이관
CREATE TABLE IF NOT EXISTS transactions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  category_id UUID NOT NULL REFERENCES categories(id) ON DELETE SET DEFAULT,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  payee TEXT NOT NULL,
  description TEXT,
  date DATE NOT NULL,
  transaction_type TEXT DEFAULT 'expense' NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 5. Frequent Transactions 테이블 (자주 쓰는 내역 템플릿)
CREATE TABLE IF NOT EXISTS frequent_transactions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  transaction_type TEXT NOT NULL,
  category_id UUID NOT NULL REFERENCES categories(id) ON DELETE SET DEFAULT,
  payee TEXT NOT NULL,
  description TEXT,
  amount INTEGER NULL,
  usage_count INTEGER DEFAULT 0 NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 6. Budgets 테이블 (월별 예산)
CREATE TABLE IF NOT EXISTS budgets (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  month INTEGER NOT NULL CHECK (month >= 1 AND month <= 12),
  amount INTEGER NOT NULL CHECK (amount > 0),
  updated_by UUID REFERENCES members(id),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE (group_id, year, month)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- 인덱스 생성 (성능 최적화)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS members_group_id_idx ON members(group_id);
CREATE INDEX IF NOT EXISTS members_user_id_idx ON members(user_id);
CREATE INDEX IF NOT EXISTS transactions_group_id_idx ON transactions(group_id);
CREATE INDEX IF NOT EXISTS transactions_date_idx ON transactions(date);
CREATE INDEX IF NOT EXISTS transactions_category_id_idx ON transactions(category_id);
CREATE INDEX IF NOT EXISTS transactions_member_id_idx ON transactions(member_id);
CREATE INDEX IF NOT EXISTS transactions_created_at_idx ON transactions(created_at);
CREATE INDEX IF NOT EXISTS transactions_payee_idx ON transactions(payee);
CREATE INDEX IF NOT EXISTS frequent_transactions_group_id_idx ON frequent_transactions(group_id);
CREATE INDEX IF NOT EXISTS frequent_transactions_usage_count_idx ON frequent_transactions(usage_count DESC);

-- ─────────────────────────────────────────────────────────────────────────────
-- Row Level Security (RLS) 활성화
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE members ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE frequent_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE budgets ENABLE ROW LEVEL SECURITY;

-- ─────────────────────────────────────────────────────────────────────────────
-- RLS 헬퍼 함수: 현재 인증된 사용자의 group_id 조회
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.user_group_id()
RETURNS UUID AS $$
  SELECT group_id FROM public.members WHERE user_id = auth.uid() LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- RLS를 우회해 그룹의 멤버 존재 여부만 확인 (members INSERT 정책용)
CREATE OR REPLACE FUNCTION public.group_has_members(gid UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (SELECT 1 FROM public.members WHERE group_id = gid);
$$ LANGUAGE sql SECURITY DEFINER STABLE;

REVOKE ALL ON FUNCTION public.group_has_members(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.group_has_members(UUID) TO authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- RLS 정책 (Auth 기반 - 그룹 단위 격리)
-- ─────────────────────────────────────────────────────────────────────────────

-- Groups
CREATE POLICY "Members can read own group"
  ON groups FOR SELECT USING (id = public.user_group_id());
CREATE POLICY "Authenticated users can create groups"
  ON groups FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Members can update own group"
  ON groups FOR UPDATE USING (id = public.user_group_id());

-- Members
CREATE POLICY "Members can read group members"
  ON members FOR SELECT USING (group_id = public.user_group_id());
-- 직접 INSERT는 그룹의 첫 멤버(생성자)만 허용. 기존 그룹 가입은 join_group_by_code RPC로만 가능
CREATE POLICY "Users can create first member of a group"
  ON members FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL
    AND user_id = auth.uid()
    AND NOT public.group_has_members(group_id)
  );
CREATE POLICY "Users can update own member info"
  ON members FOR UPDATE USING (user_id = auth.uid());

-- Categories (공통 데이터 - 인증된 사용자만 읽기)
CREATE POLICY "Authenticated users can read categories"
  ON categories FOR SELECT USING (auth.uid() IS NOT NULL);

-- Transactions (그룹 단위 격리)
CREATE POLICY "Members can read group transactions"
  ON transactions FOR SELECT USING (group_id = public.user_group_id());
CREATE POLICY "Members can insert group transactions"
  ON transactions FOR INSERT WITH CHECK (group_id = public.user_group_id());
CREATE POLICY "Members can update group transactions"
  ON transactions FOR UPDATE USING (group_id = public.user_group_id());
CREATE POLICY "Members can delete group transactions"
  ON transactions FOR DELETE USING (group_id = public.user_group_id());

-- Frequent Transactions (그룹 단위 격리)
CREATE POLICY "Members can read group frequent_transactions"
  ON frequent_transactions FOR SELECT USING (group_id = public.user_group_id());
CREATE POLICY "Members can insert group frequent_transactions"
  ON frequent_transactions FOR INSERT WITH CHECK (group_id = public.user_group_id());
CREATE POLICY "Members can update group frequent_transactions"
  ON frequent_transactions FOR UPDATE USING (group_id = public.user_group_id());
CREATE POLICY "Members can delete group frequent_transactions"
  ON frequent_transactions FOR DELETE USING (group_id = public.user_group_id());

-- Budgets (그룹 단위 격리)
CREATE POLICY "Members can read group budgets"
  ON budgets FOR SELECT USING (group_id = public.user_group_id());
CREATE POLICY "Members can upsert group budgets"
  ON budgets FOR INSERT WITH CHECK (group_id = public.user_group_id());
CREATE POLICY "Members can update group budgets"
  ON budgets FOR UPDATE USING (group_id = public.user_group_id());

-- ─────────────────────────────────────────────────────────────────────────────
-- Data API 접근 권한 (인증된 사용자만, anon 차단)
-- ─────────────────────────────────────────────────────────────────────────────
-- groups, members는 이름만 직접 수정 가능 (role, group_id, invite_code 변경 차단)
-- Supabase 기본 권한이 테이블 전체 UPDATE를 주므로 먼저 회수한다
REVOKE UPDATE ON public.members, public.groups FROM authenticated;
GRANT SELECT, INSERT, UPDATE (name) ON public.groups TO authenticated;
GRANT SELECT, INSERT, UPDATE (name) ON public.members TO authenticated;
GRANT SELECT ON public.categories TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.transactions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.frequent_transactions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.budgets TO authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- RPC 함수: join_group_by_code (초대 코드가 정확히 일치할 때만 가입)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.join_group_by_code(p_code TEXT, p_member_name TEXT)
RETURNS TABLE(group_id UUID, group_name TEXT, status TEXT) AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_group_id UUID;
  v_group_name TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN QUERY SELECT NULL::UUID, NULL::TEXT, 'unauthenticated'::TEXT;
    RETURN;
  END IF;

  SELECT g.id, g.name INTO v_group_id, v_group_name
  FROM public.groups g
  WHERE g.invite_code = upper(trim(p_code))
  LIMIT 1;

  IF v_group_id IS NULL THEN
    RETURN QUERY SELECT NULL::UUID, NULL::TEXT, 'invalid_code'::TEXT;
    RETURN;
  END IF;

  -- 이미 어떤 그룹에 속해 있는지 확인 (members.user_id UNIQUE)
  IF EXISTS (SELECT 1 FROM public.members WHERE user_id = v_uid) THEN
    IF EXISTS (SELECT 1 FROM public.members WHERE user_id = v_uid AND members.group_id = v_group_id) THEN
      RETURN QUERY SELECT v_group_id, v_group_name, 'already_member'::TEXT;
    ELSE
      RETURN QUERY SELECT NULL::UUID, NULL::TEXT, 'already_in_other_group'::TEXT;
    END IF;
    RETURN;
  END IF;

  INSERT INTO public.members (group_id, user_id, name, role, avatar, color, bg_color)
  VALUES (v_group_id, v_uid, p_member_name, 'member', '👤', '#10B981', '#10B981');

  RETURN QUERY SELECT v_group_id, v_group_name, 'joined'::TEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 실행 권한: 인증된 사용자만
REVOKE ALL ON FUNCTION public.join_group_by_code(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_group_by_code(TEXT, TEXT) TO authenticated;

-- RPC 함수: create_group (그룹 생성 + 생성자를 첫 멤버로 등록)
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

-- RPC 함수: regenerate_invite_code (자기 그룹의 초대 코드 재발급)
CREATE OR REPLACE FUNCTION public.regenerate_invite_code()
RETURNS TEXT AS $$
  UPDATE public.groups SET invite_code = DEFAULT
  WHERE id = public.user_group_id()
  RETURNING invite_code;
$$ LANGUAGE sql SECURITY DEFINER SET search_path = '';

REVOKE ALL ON FUNCTION public.regenerate_invite_code() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.regenerate_invite_code() TO authenticated;

-- RPC 함수: increment_frequent_usage (권한 검증 포함)
CREATE OR REPLACE FUNCTION increment_frequent_usage(row_id UUID)
RETURNS void AS $$
DECLARE
  caller_group_id UUID;
BEGIN
  SELECT group_id INTO caller_group_id
  FROM members WHERE user_id = auth.uid();

  IF caller_group_id IS NULL THEN
    RAISE EXCEPTION '인증되지 않은 사용자입니다.';
  END IF;

  UPDATE frequent_transactions
  SET usage_count = usage_count + 1
  WHERE id = row_id AND group_id = caller_group_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ─────────────────────────────────────────────────────────────────────────────
-- 초기 데이터 삽입
-- ─────────────────────────────────────────────────────────────────────────────

-- Categories 초기 데이터 (모든 그룹이 공유)
INSERT INTO categories (name, icon, color, is_system) VALUES
  ('미분류', '📂', '#9ca3af', true),
  ('식비', '🍽️', '#f87171', false),
  ('교통', '🚗', '#60a5fa', false),
  ('카페', '☕', '#fbbf24', false),
  ('생활', '🧺', '#a78bfa', false),
  ('주거', '🏠', '#34d399', false),
  ('병원', '🏥', '#ec4899', false),
  ('보험', '🛡️', '#14b8a6', false),
  ('통신', '📱', '#0ea5e9', false),
  ('구독', '🔁', '#f43f5e', false),
  ('세금/공과금', '🧾', '#64748b', false),
  ('기타', '📦', '#9ca3af', false)
ON CONFLICT (name) DO NOTHING;
