/// <reference types="bun" />
// PreToolUse 훅: .ts/.tsx 파일을 Edit/Write 하기 직전에 TDD 규칙 리마인더를 에이전트에게 주입한다.
// 차단하지 않는다(exit 0). additionalContext로 에이전트 컨텍스트에만 프롬프트를 추가한다.
export {};

const input = JSON.parse(await Bun.stdin.text());
const filePath: string = input?.tool_input?.file_path ?? "";

if (!/\.tsx?$/.test(filePath)) process.exit(0);

const reminder = [
  `[TDD 리마인더] ${filePath} 를 수정/생성하려 합니다. 진행 전에 .claude/rules/tdd.md 규칙을 지키고 있는지 스스로 점검하세요.`,
  "",
  "1. 이 변경이 TDD 적용 대상인가? (비즈니스 로직, API, 순수 함수, 버그 수정 = 대상 / 타입 정의, 설정, 순수 UI 스타일·문구 = 비대상)",
  "2. 대상이라면, 이 동작에 대한 실패하는 테스트(RED)를 먼저 작성하고 실행해서 '기능 미구현'으로 실패하는 것을 확인했는가?",
  "3. 테스트보다 프로덕션 코드를 먼저 썼다면 그 코드를 삭제하고 RED부터 다시 시작하세요. 주석 처리·보관·참고용 유지는 금지입니다.",
  "4. GREEN 단계에서는 테스트를 통과시키는 최소한의 코드만 작성하세요 (YAGNI). REFACTOR 단계에서는 새 동작을 추가하지 마세요.",
  "5. 버그 수정이라면 재현 테스트가 먼저 실패하는 것을 확인한 뒤 고치세요.",
  "",
  "프로젝트 AGENTS.md 규칙이 tdd.md보다 우선합니다. (예: server/index.ts 로직은 generator.ts 같은 순수 모듈로 분리해 테스트)",
].join("\n");

console.log(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      additionalContext: reminder,
    },
  }),
);
