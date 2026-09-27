# 💰 머니투게더 (Money Together)

> 부부·가족이 함께 쓰는 모바일 공유 가계부

[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Auth-3ECF8E?logo=supabase)](https://supabase.com/)
[![Vercel](https://img.shields.io/badge/Deploy-Vercel-black?logo=vercel)](https://vercel.com/)

- **서비스**: https://money-together.vercel.app
- **테스트 계정**: `test@nav.com` / `12341234` (샘플 데이터 포함)
- **개발**: 2026.01 ~ 진행 중, 1인 개발

공유 엑셀로 가계부를 쓰면서 겪은 불편(모바일 입력의 번거로움, 동시 편집 충돌, 입력 누락)을 해결하려고 만들었습니다.

---

## ✨ 주요 기능

| 기능 | 설명 |
|------|------|
| **대시보드** | 월 예산 대비 지출, 멤버별 수입 비중, 최근 내역 |
| **내역 입력** | 지출·수입·저축·투자 구분, 카테고리/멤버/날짜 선택. 기본은 네이티브 숫자 키보드, 커스텀 키패드로 전환 가능 |
| **거래 내역** | 리스트/달력 뷰, 멤버·유형·카테고리 필터, 필터가 반영된 요약 카드 |
| **통계** | 카테고리별 도넛 차트·상세, 월별 지출/저축 추이, 멤버별 비교 |
| **자주 쓰는 내역** | 반복 지출을 템플릿으로 저장해 바로 입력 (그룹당 최대 20개) |
| **그룹 초대** | 초대 코드 · QR · 공유 링크로 가족 합류 |
| **계정** | 이메일 로그인, 비밀번호 찾기/재설정 |

---

## 🔑 주요 구현 포인트

- **RLS 기반 그룹 데이터 격리** — 모든 테이블에 Row Level Security를 적용해, 클라이언트가 어떤 쿼리를 보내도 자기 그룹 데이터만 조회·수정됩니다. 그룹 열거 취약점은 `SECURITY DEFINER` 헬퍼로 정책을 재구성해 막았습니다 ([migrations/005](./migrations/005_fix_group_enumeration.sql)).
- **보안 헤더** — `next.config.ts`에서 CSP 등 보안 헤더를 설정합니다.
- **자주 쓰는 내역 중복 방지** — 저장 시 같은 유형·카테고리·지출처·메모·금액의 템플릿이 있으면 막고, 사용 횟수(`usage_count`) 순으로 정렬합니다.
- **모바일 금액 입력** — 기본은 `inputmode` 기반 네이티브 키보드이고, 레이아웃을 고정하고 싶을 때 쓰는 커스텀 키패드를 토글로 제공합니다.

---

## 🛠️ 기술 스택

| 영역 | 기술 |
|------|------|
| Framework | Next.js 15 (App Router), React 19, TypeScript |
| Styling / UI | Tailwind CSS, shadcn/ui (Radix UI), Framer Motion, lucide-react |
| Charts | Recharts |
| Backend | Supabase (PostgreSQL, Auth, RLS), `@supabase/ssr` |
| Test | Jest, Testing Library |
| 기타 | Google Analytics(`@next/third-parties`), Vercel 배포, Gemini PR 리뷰 워크플로 |

---

## 🗄️ 데이터베이스

| 테이블 | 설명 |
|--------|------|
| `groups` | 가구 그룹 (초대 코드 자동 생성) |
| `members` | 그룹 구성원 (Auth 사용자와 1:1) |
| `categories` | 공통 카테고리 |
| `transactions` | 거래 내역 (유형, 금액, 카테고리, 멤버, 지출처, 메모, 날짜) |
| `frequent_transactions` | 자주 쓰는 내역 템플릿 |
| `budgets` | 그룹별 월 예산 |

- 전체 스키마: [`supabase-schema.sql`](./supabase-schema.sql)
- 변경 이력: [`migrations/`](./migrations)

---

## 📁 프로젝트 구조

```
app/
├── (public)/          # 랜딩 페이지
├── (main)/            # 로그인 후 화면
│   ├── dashboard/  add/  history/[id]/  stats/categories/
│   └── frequent-templates/  invite/  profile/
├── login/  onboarding/  forgot-password/  reset-password/
components/            # dashboard, entry, history, stats, ui
lib/
├── supabase/          # 클라이언트, 쿼리, 뮤테이션, 인증
└── constants.ts
types/                 # DB 타입
middleware.ts          # 세션 갱신 및 인증 리다이렉트
migrations/            # DB 마이그레이션
```

---

## 🚀 로컬 실행

```bash
yarn install
cp .env.example .env.local   # 아래 환경 변수 입력
yarn dev                     # http://localhost:3000
```

| 변수 | 필수 | 설명 |
|------|------|------|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | Supabase 프로젝트 URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | Supabase anon key |
| `NEXT_PUBLIC_SITE_URL` | | 메타데이터·사이트맵 기준 URL |
| `NEXT_PUBLIC_GA_ID` | | Google Analytics ID (운영 환경용) |

DB는 Supabase SQL Editor에서 `supabase-schema.sql`을 실행해 구성합니다.

```bash
yarn test    # Jest
yarn lint
```

---

Private project — All rights reserved.
