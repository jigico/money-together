-- Money Together Supabase 데이터베이스 스키마 (Multi-Household Support)
-- 최종 업데이트: 2026-12-27 (migration 012까지 반영)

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
-- 카드 결제 문자·알림 자동 등록 (migration 009, 012)
-- ─────────────────────────────────────────────────────────────────────────────
-- 1. 구성원별 연결 토큰. 원문은 발급할 때만 보여주고 해시만 저장한다
CREATE TABLE IF NOT EXISTS public.card_import_tokens (
  member_id UUID PRIMARY KEY REFERENCES public.members(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
  last_used_at TIMESTAMP WITH TIME ZONE
);

-- 2. 수신 기록. 원문(raw_text)은 확인이 필요한 건(review)만 보관한다
CREATE TABLE IF NOT EXISTS public.card_imports (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('registered', 'canceled', 'review')),
  reason TEXT CHECK (reason IN ('unreadable', 'duplicate', 'cancel')),
  source TEXT NOT NULL,
  text_hash TEXT NOT NULL,
  raw_text TEXT,
  amount INTEGER,
  payee TEXT,
  used_on DATE,
  received_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS card_imports_group_amount_idx ON public.card_imports(group_id, amount, received_at);
CREATE INDEX IF NOT EXISTS card_imports_member_received_idx ON public.card_imports(member_id, received_at);
CREATE INDEX IF NOT EXISTS card_imports_transaction_id_idx ON public.card_imports(transaction_id);

-- 3. 본인 것만 조회. 쓰기는 아래 RPC로만 하고, 확인이 끝난 건만 직접 지울 수 있다
ALTER TABLE public.card_import_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.card_imports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can read own card import token"
  ON public.card_import_tokens FOR SELECT
  USING (member_id IN (SELECT id FROM public.members WHERE user_id = auth.uid()));
CREATE POLICY "Members can read own card import reviews"
  ON public.card_imports FOR SELECT
  USING (status = 'review' AND member_id IN (SELECT id FROM public.members WHERE user_id = auth.uid()));
CREATE POLICY "Members can delete own card import reviews"
  ON public.card_imports FOR DELETE
  USING (status = 'review' AND member_id IN (SELECT id FROM public.members WHERE user_id = auth.uid()));

REVOKE ALL ON public.card_import_tokens, public.card_imports FROM PUBLIC, anon, authenticated;
GRANT SELECT (member_id, created_at, last_used_at) ON public.card_import_tokens TO authenticated;
GRANT SELECT, DELETE ON public.card_imports TO authenticated;

-- 4. 토큰 발급. 다시 발급하면 이전 토큰은 즉시 무효가 된다
CREATE OR REPLACE FUNCTION public.issue_card_import_token()
RETURNS TEXT AS $$
DECLARE
  v_member_id UUID;
  v_token TEXT := 'mt_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
BEGIN
  SELECT id INTO v_member_id FROM public.members WHERE user_id = auth.uid();
  IF v_member_id IS NULL THEN
    RAISE EXCEPTION '그룹에 속한 사용자만 발급할 수 있습니다.';
  END IF;

  INSERT INTO public.card_import_tokens (member_id, token_hash)
  VALUES (v_member_id, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'))
  ON CONFLICT (member_id) DO UPDATE
    SET token_hash = EXCLUDED.token_hash, created_at = now(), last_used_at = NULL;

  RETURN v_token;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

REVOKE ALL ON FUNCTION public.issue_card_import_token() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_card_import_token() TO authenticated;

-- 5. 결제 내용 수신. 휴대폰은 로그인 없이 호출하므로 그룹과 구성원은 토큰으로만 정한다
CREATE OR REPLACE FUNCTION public.import_card_message(
  p_token TEXT,
  p_kind TEXT,          -- ping | approve | cancel | review
  p_source TEXT,
  p_text TEXT,
  p_amount INTEGER DEFAULT NULL,
  p_payee TEXT DEFAULT NULL,
  p_used_on DATE DEFAULT NULL
)
RETURNS TEXT AS $$
DECLARE
  v_member_id UUID;
  v_group_id UUID;
  v_payee TEXT := left(nullif(btrim(p_payee), ''), 100);
  v_source TEXT := left(btrim(coalesce(p_source, '')), 50);
  v_text TEXT := left(coalesce(p_text, ''), 1000);
  v_hash TEXT := md5(v_text);
  v_recent TIMESTAMP WITH TIME ZONE := now() - INTERVAL '3 minutes';
  v_today DATE := (now() AT TIME ZONE 'Asia/Seoul')::date;
  v_used_on DATE;
  v_reason TEXT := 'unreadable';
  v_category_id UUID;
  v_transaction_id UUID;
BEGIN
  UPDATE public.card_import_tokens t SET last_used_at = now()
  FROM public.members m
  WHERE t.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
    AND m.id = t.member_id
  RETURNING m.id, m.group_id INTO v_member_id, v_group_id;

  IF v_member_id IS NULL THEN RETURN 'invalid_token'; END IF;
  IF p_kind = 'ping' THEN RETURN 'connected'; END IF;

  -- 문자와 앱 알림이 동시에 도착해도 한 건씩 처리한다
  PERFORM pg_advisory_xact_lock(hashtextextended(v_group_id::text, 0));

  IF (SELECT count(*) FROM public.card_imports
      WHERE member_id = v_member_id AND received_at > now() - INTERVAL '1 hour') >= 60 THEN
    RETURN 'rate_limited';
  END IF;

  v_used_on := CASE WHEN p_used_on BETWEEN v_today - 366 AND v_today + 1 THEN p_used_on ELSE v_today END;

  IF p_kind = 'approve' AND p_amount BETWEEN 1 AND 100000000 AND v_payee IS NOT NULL THEN
    -- 같은 사람이 같은 결제를 다른 경로로 또 받았거나 같은 내용이 재전송된 경우
    IF EXISTS (SELECT 1 FROM public.card_imports
               WHERE member_id = v_member_id AND status = 'registered' AND amount = p_amount
                 AND received_at > v_recent AND (source <> v_source OR text_hash = v_hash)) THEN
      RETURN 'duplicate';
    END IF;

    -- 금액만 같고 다른 결제일 수 있으면 직접 확인하게 한다
    IF EXISTS (SELECT 1 FROM public.card_imports
               WHERE group_id = v_group_id AND status = 'registered' AND amount = p_amount
                 AND received_at > v_recent) THEN
      v_reason := 'duplicate';
    ELSE
      SELECT category_id INTO v_category_id FROM public.transactions
      WHERE group_id = v_group_id AND payee = v_payee AND transaction_type = 'expense'
      ORDER BY created_at DESC LIMIT 1;
      IF v_category_id IS NULL THEN
        SELECT id INTO STRICT v_category_id FROM public.categories WHERE name = '미분류';
      END IF;

      INSERT INTO public.transactions (group_id, amount, category_id, member_id, payee, date, transaction_type)
      VALUES (v_group_id, p_amount, v_category_id, v_member_id, v_payee, v_used_on, 'expense')
      RETURNING id INTO v_transaction_id;

      INSERT INTO public.card_imports (group_id, member_id, transaction_id, status, source, text_hash, amount, payee, used_on)
      VALUES (v_group_id, v_member_id, v_transaction_id, 'registered', v_source, v_hash, p_amount, v_payee, v_used_on);
      RETURN 'registered';
    END IF;

  ELSIF p_kind = 'cancel' THEN
    v_reason := 'cancel';
    IF EXISTS (SELECT 1 FROM public.card_imports
               WHERE member_id = v_member_id AND status = 'canceled' AND amount = p_amount
                 AND received_at > v_recent AND (source <> v_source OR text_hash = v_hash)) THEN
      RETURN 'duplicate';
    END IF;

    -- 금액을 고치지 않은 자동 등록 내역 중 아직 취소되지 않은 것이 있으면 마이너스 내역을 추가한다
    IF (SELECT count(*) FROM public.card_imports i JOIN public.transactions t ON t.id = i.transaction_id
        WHERE i.member_id = v_member_id AND i.status = 'registered' AND i.amount = p_amount AND i.payee = v_payee
          AND t.amount = p_amount AND i.received_at > now() - INTERVAL '90 days')
       > (SELECT count(*) FROM public.card_imports
          WHERE member_id = v_member_id AND status = 'canceled' AND amount = p_amount AND payee = v_payee
            AND transaction_id IS NOT NULL AND received_at > now() - INTERVAL '90 days') THEN
      SELECT t.category_id INTO v_category_id
      FROM public.card_imports i JOIN public.transactions t ON t.id = i.transaction_id
      WHERE i.member_id = v_member_id AND i.status = 'registered' AND i.amount = p_amount AND i.payee = v_payee
        AND t.amount = p_amount
      ORDER BY i.received_at DESC LIMIT 1;

      INSERT INTO public.transactions (group_id, amount, category_id, member_id, payee, description, date, transaction_type)
      VALUES (v_group_id, -p_amount, v_category_id, v_member_id, v_payee, '결제 취소', v_used_on, 'expense')
      RETURNING id INTO v_transaction_id;

      INSERT INTO public.card_imports (group_id, member_id, transaction_id, status, source, text_hash, amount, payee, used_on)
      VALUES (v_group_id, v_member_id, v_transaction_id, 'canceled', v_source, v_hash, p_amount, v_payee, v_used_on);
      RETURN 'canceled';
    END IF;
  END IF;

  -- 여기까지 오면 직접 확인이 필요한 건이다
  IF EXISTS (SELECT 1 FROM public.card_imports
             WHERE member_id = v_member_id AND status = 'review' AND text_hash = v_hash AND received_at > v_recent) THEN
    RETURN 'duplicate';
  END IF;

  INSERT INTO public.card_imports (group_id, member_id, status, reason, source, text_hash, raw_text, amount, payee, used_on)
  VALUES (v_group_id, v_member_id, 'review', v_reason, v_source, v_hash, v_text,
          CASE WHEN p_amount BETWEEN 1 AND 100000000 THEN p_amount END, v_payee, v_used_on);
  RETURN 'review';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

REVOKE ALL ON FUNCTION public.import_card_message(TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, DATE) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.import_card_message(TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, DATE) TO anon, authenticated;

-- (migration 011) 수신 기록은 받은 본인만 볼 수 있으므로, 같은 그룹 구성원에게는 자동 등록 여부만 알려준다
CREATE OR REPLACE FUNCTION public.is_auto_imported(p_transaction_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.card_imports
    WHERE transaction_id = p_transaction_id AND group_id = public.user_group_id()
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE SET search_path = '';

REVOKE ALL ON FUNCTION public.is_auto_imported(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_auto_imported(UUID) TO authenticated;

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
