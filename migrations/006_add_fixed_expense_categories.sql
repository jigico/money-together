-- Migration 006: 고정지출 카테고리 추가 (보험, 통신, 구독, 세금/공과금)
-- 실행 일자: 2026-11-05
-- Supabase SQL Editor에서 실행하세요.
-- 기존 '병원' 등으로 기록된 내역은 옮기지 않습니다.

INSERT INTO categories (name, icon, color, is_system) VALUES
  ('보험', '🛡️', '#14b8a6', false),
  ('통신', '📱', '#0ea5e9', false),
  ('구독', '🔁', '#f43f5e', false),
  ('세금/공과금', '🧾', '#64748b', false)
ON CONFLICT (name) DO NOTHING;
