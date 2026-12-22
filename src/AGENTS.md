# src/AGENTS.md

## Module Context

Vite + React 19 프론트엔드. 서버와는 `/api/*` 상대 경로 fetch로만 통신하며 (`hooks/useComponentGenerator.ts:23`), dev에서는 Vite proxy가 3002로 넘긴다.

## Tech Stack & Constraints

- 스타일은 CSS 파일(`App.css`, `index.css`) 방식. CSS-in-JS, Tailwind 등 새 스타일 도입 금지.
- 폰트는 npm 패키지 `galmuri`를 `main.tsx`에서 import해 번들에 포함한다. CDN 링크를 추가하지 않는다.
- 디자인 토큰(`--desk`, `--paper`, `--ink`, `--glow`, `--mist`)은 `index.css`의 `:root`에 있다. 색을 하드코딩하지 말고 토큰을 쓴다.

## Implementation Patterns

- 모든 패널은 `components/Window.tsx`(제목 표시줄 + 닫기 상자 + 하드 섀도)로 감싼다. 새 패널을 만들 때 직접 테두리/그림자를 만들지 않는다. 제목은 `h2`로 렌더된다.
- 상태와 서버 호출은 `hooks/useComponentGenerator.ts`에 둔다. 새 결과는 목록 맨 앞에 추가된다 (`:42`).

## Testing Strategy

```bash
bun run test src
```

- 컴포넌트 테스트는 `@testing-library/react` + `userEvent`, 각 테스트 후 cleanup은 `test/setup.ts`에서 처리한다.
- 테스트가 있는 컴포넌트는 `PromptInput`뿐이다. 다른 컴포넌트를 크게 바꿀 때는 테스트를 같이 추가한다.

## Local Golden Rules

- Hard Constraint: `PromptInput`의 버튼 접근성 이름 `컴포넌트 생성`, `생성 중...`은 테스트가 의존한다 (`components/PromptInput.test.tsx:9`, `:27`). 문구를 바꾸면 테스트도 함께 바꾼다. 입력창은 페이지 내 유일한 `textbox` 역할이어야 한다 (`:17`).
- Security Boundary: 사용자가 입력한 API 키는 `App.tsx` 상태(`apiKey`)에만 둔다. localStorage 등에 저장하지 않는다. 제공자를 바꾸면 키를 비운다 (`App.tsx:44`).
- Security Boundary: `LivePreview.tsx:10`은 AI가 만든 코드를 앱과 같은 출처에서 실행한다. 미리보기 scope에 `apiKey` 같은 앱 상태를 넘기지 않는다.
- Asymmetry: `ComponentCard`의 미리보기 새로고침은 `key`를 바꿔 리마운트하는 방식이다 (`components/ComponentCard.tsx:69`의 `previewKey`). 애니메이션 컴포넌트를 다시 보는 기능이므로 상태 유지로 바꾸지 않는다.
- API 키가 없을 때 `alert`로 막는다 (`App.tsx:36`). 서버 키(`envKeys`)가 있으면 입력 없이 통과하는 분기를 깨지 않는다.
