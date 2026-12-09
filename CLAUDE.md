# CLAUDE.md

부부·가족 공유 가계부. Next.js 15 (App Router) + React 19 + TypeScript + Supabase. 기능·구조 개요는 [README.md](README.md) 참고.

## 작업 방식

- 작업을 시작하기 전에 계획을 세우고, `docs/`에 계획 문서를 먼저 만든 뒤 진행한다.
- 파일명은 `YYYY-MM-DD-<kebab-case-title>.md` 형식으로 한다. (예: `docs/2026-12-09-supabase-logout-incident.md`)
- 진행 중 계획이 바뀌거나 변경된 점이 생기면, 문서 하단 `## 변경 이력`에 날짜와 내용을 간략히 적는다.
  - 예: `- 2026-12-09: 카테고리 아이콘을 lucide로 변경`
- 한 줄 수정 같은 사소한 작업은 문서 없이 진행해도 된다.

## 명령어

패키지 매니저는 yarn.

```bash
yarn dev     # http://localhost:3000
yarn test    # Jest
yarn lint
yarn build
```

## 규칙

- **커밋 메시지**: `type(scope): 한글 요약` (예: `feat(category): ...`, `fix(security): ...`). type은 feat / fix / refactor / chore / docs. 본문은 `-` 목록으로 변경 내용 요약.
- **DB 변경**: `migrations/`에 다음 번호로 `NNN_설명.sql`을 추가하고, `supabase-schema.sql`에도 같은 내용을 반영한다. 마이그레이션은 Supabase SQL Editor에서 수동 실행하므로, 배포 전 실행이 필요하면 커밋 본문에 명시한다.
- **보안**: 모든 테이블은 RLS로 그룹 단위 격리. 정책을 넓히거나 클라이언트가 다른 그룹 데이터를 조회하는 쿼리는 금지. 권한이 필요한 동작은 `SECURITY DEFINER` RPC로 처리 (migration 005 참고).
- **Supabase 접근**: 쿼리·뮤테이션은 `lib/supabase/`의 함수를 쓰고 페이지에서 직접 쿼리하지 않는다. 0~1행 조회는 `.single()` 대신 `.maybeSingle()`.
- **공용 상수**: 여러 곳에서 쓰는 값은 `lib/constants.ts`에 둔다.
- **카테고리 추가 시**: 아이콘·색상 매핑이 여러 화면에 흩어져 있다. `add`, `history`, `history/[id]`, `frequent-templates` 페이지와 `components/history/filter-modal.tsx`를 함께 수정한다.
- **CSP**: 외부 스크립트·이미지·API 도메인을 추가하면 `next.config.ts`의 CSP 헤더도 갱신한다.
