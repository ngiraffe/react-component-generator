# AGENTS.md

## Operational Commands

패키지 매니저와 서버 런타임은 bun 고정. npm/yarn/pnpm 사용 금지 (lockfile은 `bun.lock`).

```bash
bun install
bun run dev          # API 서버(3002) + Vite(5173) 동시 실행
bun run server       # API 서버만 (bun --watch)
bun run test         # vitest run (프론트 + server 테스트 모두)
bun run lint
bun run build        # tsc -b && vite build (타입 오류 확인용)
```

- 테스트는 반드시 `bun run test` (vitest). `bun test`는 Bun 내장 러너를 호출하므로 jsdom/setup 설정(`vite.config.ts`의 `test`)이 적용되지 않아 실패한다.
- 변경 완료 전 `bun run test`, `bun run lint`, `bun run build`를 통과시킨다.

## Golden Rules

### Immutable

- API 키 값을 클라이언트 응답, 로그, 에러 메시지에 절대 싣지 않는다. 키 존재 여부는 boolean으로만 노출한다 (`server/index.ts:151-152`).
- `.env`는 커밋하지 않는다 (`.gitignore`). 키를 코드에 하드코딩하지 않는다.
- 민감 파일 차단: `.env*`, `*credential*`, `*secret*`, `*.pem`, `*.key`, `.ssh/`, `.aws/`, `.npmrc` 등은 읽기/수정/출력을 하지 않는다. `.claude/settings.json`의 `permissions.deny`로 강제하며, 이 정책을 완화하거나 우회(`cat`, `Get-Content`, `printenv`, 심볼릭 링크, 다른 도구 경유)하지 않는다. 설정값 확인이 필요하면 사용자에게 묻는다. 새 민감 파일 유형이 생기면 deny 목록과 이 규칙을 함께 갱신한다.

### Do's & Don'ts

- Do: 포트 3002는 `server/index.ts:139`와 `vite.config.ts`의 proxy target 두 곳에서 같아야 한다. 바꾸면 둘 다 바꾼다.
- Do: 제공자 기본값이 서버(`server/index.ts:161`, anthropic)와 UI(`src/App.tsx:17`, google)에서 다르다. 클라이언트는 항상 `provider`를 명시해서 보낸다 (`src/hooks/useComponentGenerator.ts:26`). 기본값을 바꿀 때는 양쪽을 함께 확인한다.
- Don't: `server/index.ts`를 테스트에서 import하지 않는다. import 시 `Bun.serve`가 즉시 실행된다 (`server/index.ts:138`).
- Don't: UI 라벨/테마만 바꾸는 작업에서 서버와 시스템 프롬프트를 건드리지 않는다.

### 팀 고유 규칙 (코드 근거)

- Asymmetry: Google 경로에만 모델 폴백과 `MAX_TOKENS` 잘림 검사가 있다 (`server/index.ts:5`, `:123`, `:134`). Anthropic 경로(`:68-96`)에는 없다. Anthropic 쪽을 수정할 때 동일 보호가 필요한지 먼저 판단하고, 임의로 "대칭 맞추기"를 하지 않는다.
- Test Boundary: 테스트가 있는 곳은 순수 함수(`server/generator.ts`, `server/fallback.ts`)와 `PromptInput`뿐이다. 서버 핸들러(`server/index.ts`)와 훅은 테스트가 없다. 서버에 로직을 추가하면 `generator.ts`처럼 부수효과 없는 모듈로 분리해 테스트를 붙인다 (`server/generator.ts:1-2` 주석 의도).
- Hard Constraint: 미리보기는 `react-live`의 `noInline` 모드라 코드 끝에 `render(<X />)` 호출이 있어야 그려진다 (`src/components/LivePreview.tsx:10`, `server/generator.ts:12-14`). 생성 코드에는 import 문과 TypeScript 문법이 없어야 한다 (`server/index.ts:11`, `:20`).
- Double Defense: `render()` 호출 보장은 시스템 프롬프트(`server/index.ts:12`)와 후처리 `ensureRenderCall`(`server/index.ts:188`) 두 곳에서 이중으로 한다. 한쪽만 제거하지 않는다. TS 문법 금지는 프롬프트에만 있으므로 후처리로 대체할 수 없다.
- Security Boundary: Google API 키는 요청 URL 쿼리에 들어간다 (`server/index.ts:99`). 이 URL이나 응답 본문을 에러 메시지에 포함하지 않는다 (현재는 상태 코드만 포함: `:112`). 서버 CORS는 `*` (`:52`)이므로 서버 키로 호출하는 엔드포인트를 늘릴 때 주의한다.
- 에러 분기는 메시지 문자열의 `503`/`429` 포함 여부로 한다 (`server/index.ts:194`, `:201`). 새 제공자 에러를 던질 때 상태 코드를 메시지에 포함해야 사용자용 문구로 매핑된다.

## Project Context

프롬프트를 입력하면 AI가 React 컴포넌트 코드를 생성하고 미리보기/코드로 보여주는 도구.
Stack: React 19, TypeScript, Vite, react-live, Bun(API 프록시), Anthropic/Google Gemini, vitest, Galmuri 폰트.

## Standards & References

- 설치/실행/기능 설명은 `README.md` 참고.
- 커밋: `.claude/skills/commit/SKILL.md` 규칙. 한국어 `feat|fix|refactor|chore: 요약`.
- Maintenance Policy: 이 문서의 규칙과 코드 사이에 괴리가 생기면(라인 번호 이동 포함) 업데이트를 제안한다.

## Context Map

- **[API 서버/생성 로직 수정](./server/AGENTS.md)** — `server/` 아래 파일을 수정하거나 제공자/모델/시스템 프롬프트를 다룰 때.
- **[UI/스타일/컴포넌트 수정](./src/AGENTS.md)** — `src/` 아래 화면, 테마, 훅을 수정할 때.
