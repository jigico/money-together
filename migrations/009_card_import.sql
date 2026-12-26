-- Migration 009: 카드 결제 문자·알림 자동 등록
-- 실행 일자: 2026-12-27
-- Supabase SQL Editor에서 실행하세요. 코드 배포 전에 먼저 실행해야 합니다.

BEGIN;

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
  v_import_ids UUID[];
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

    -- 자동 등록한 뒤 금액을 고치지 않은 내역이 딱 하나일 때만 지운다
    SELECT array_agg(i.id) INTO v_import_ids
    FROM public.card_imports i JOIN public.transactions t ON t.id = i.transaction_id
    WHERE i.member_id = v_member_id AND i.status = 'registered'
      AND i.amount = p_amount AND i.payee = v_payee AND t.amount = p_amount
      AND i.received_at > now() - INTERVAL '90 days';

    IF cardinality(v_import_ids) = 1 THEN
      DELETE FROM public.transactions
      WHERE id = (SELECT transaction_id FROM public.card_imports WHERE id = v_import_ids[1]);
      UPDATE public.card_imports
      SET status = 'canceled', source = v_source, text_hash = v_hash, received_at = now()
      WHERE id = v_import_ids[1];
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

COMMIT;
