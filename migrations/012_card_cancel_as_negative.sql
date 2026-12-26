-- Migration 012: 카드 결제 취소를 삭제 대신 마이너스 내역으로 등록
-- 실행 일자: 2026-12-27
-- Supabase SQL Editor에서 실행하세요. migration 009가 먼저 실행되어 있어야 합니다.
-- 함수만 바꾸며 기존 데이터는 그대로입니다. 권한은 009에서 준 것이 유지됩니다.

BEGIN;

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

COMMIT;
