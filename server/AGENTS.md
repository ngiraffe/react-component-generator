# server/AGENTS.md

## Module Context

Bun 런타임의 API 프록시. `/api/config`, `/api/generate`만 제공하며 Anthropic/Google 응답을 react-live 실행 가능 코드로 정규화한다. Vite 프론트와는 별개 런타임이다.

## Tech Stack & Constraints

- Bun 전용 API(`Bun.serve`, `process.env`) 사용. SDK 없이 `fetch`로 직접 호출한다 (`index.ts:69`, `:101`). 새 SDK 의존성을 추가하지 않는다.
- Google 모델 우선순위는 `GOOGLE_MODELS` 배열 순서 (`index.ts:5`). 실패 시 다음 모델로 폴백.

## Implementation Patterns

- 순수 로직은 `generator.ts`, `fallback.ts`처럼 부수효과 없는 모듈로 분리하고 같은 이름의 `*.test.ts`를 옆에 둔다.
- 응답은 항상 `Response.json(..., { headers: CORS_HEADERS })` 형태 (`index.ts:155`). 새 응답 분기에서 CORS 헤더를 빠뜨리면 브라우저 직접 호출이 막힌다.
- 사용자에게 보이는 에러 문구는 한국어, 키/프롬프트 누락 같은 개발자용 문구는 영어로 섞여 있다 (`index.ts:171`, `:172`). 기존 분기의 언어를 유지한다.

## Testing Strategy

```bash
bun run test server
```

- `index.ts`는 import하는 순간 서버가 뜨므로 테스트 대상이 아니다. 로직을 분리해서 테스트한다.
- 네트워크 호출은 테스트에서 실제로 하지 않는다. `withModelFallback`처럼 `attempt` 함수를 주입받는 형태로 설계한다 (`fallback.ts:3-6`).

## Local Golden Rules

- 시스템 프롬프트(`index.ts:7-49`)를 수정할 때 "import 금지", "마지막에 `render(...)` 호출", "TypeScript 문법 금지" 세 줄은 유지한다. 근거: 미리보기가 `noInline` react-live라 이 계약에 의존한다.
- `stripCodeFences`는 응답 전체에 정규식을 적용한다 (`generator.ts:5-9`). 코드 본문 안에 백틱 3개가 들어가는 변경을 하면 테스트를 먼저 추가한다.
- `ensureRenderCall`은 `/\brender\s*\(/` 존재만 검사한다 (`generator.ts:17`). 응답이 `render`를 다른 용도로 쓰면 주입이 생략된다는 점을 염두에 둔다.
- Google 키가 포함된 URL(`index.ts:99`)을 `console.log`하거나 에러에 넣지 않는다.
- 폴백 중간 실패는 버려지고 마지막 에러만 남는다 (`fallback.ts:15-19`). 에러 문구 매핑(`index.ts:194`)은 이 전제를 따른다.
