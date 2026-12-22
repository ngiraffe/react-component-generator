/// <reference types="bun" />
// Stop 훅: 메인 에이전트가 코드 작업을 마치고 멈추려 할 때 evaluator 서브 에이전트 호출을 요구한다.
// - 마지막 평가 이후 소스(.ts/.tsx 등) 변경이 없으면 통과시킨다.
// - stop_hook_active면 통과시켜 무한 루프를 막는다.
export {};

import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const input = JSON.parse(await Bun.stdin.text());
if (input?.stop_hook_active) process.exit(0);

const cwd: string = input?.cwd ?? process.cwd();

async function git(...args: string[]): Promise<string> {
  const proc = Bun.spawn(["git", ...args], { cwd, stdout: "pipe", stderr: "pipe" });
  const out = await new Response(proc.stdout).text();
  await proc.exited;
  return out;
}

const SOURCE = /\.(tsx?|jsx?)$/;
const changed = (await git("status", "--porcelain", "-uall"))
  .split("\n")
  .map((line) => line.slice(3).trim())
  .filter((path) => path && SOURCE.test(path));

if (changed.length === 0) process.exit(0);

// 변경 내용 지문: 이미 평가한 상태에서 다시 멈출 때(질의응답 등)는 재호출하지 않는다.
const diff = await git("diff", "HEAD", "--", ...changed);
const fingerprint = createHash("sha256").update(changed.join("\n") + diff).digest("hex");
const stateFile = join(tmpdir(), `evaluator-${input?.session_id ?? "default"}.txt`);
if (existsSync(stateFile) && readFileSync(stateFile, "utf8") === fingerprint) process.exit(0);
writeFileSync(stateFile, fingerprint);

console.log(
  JSON.stringify({
    decision: "block",
    reason: [
      "[Evaluator 호출 필요] 코드 생성/수정 작업이 끝났습니다. 종료하기 전에 Agent 도구로 `evaluator` 서브 에이전트(subagent_type: evaluator)를 호출해 적대적 평가를 받으세요.",
      "",
      "호출 프롬프트에 포함할 것:",
      "- 사용자의 원래 요청 요약",
      "- 변경된 파일 목록: " + changed.join(", "),
      "- 구현 의도와 확인이 필요한 위험 지점",
      "",
      "evaluator가 보고한 결함 중 타당한 것은 수정하고, 타당하지 않은 것은 근거와 함께 사용자에게 보고하세요. 수정 후 재평가는 필요할 때만 합니다.",
    ].join("\n"),
  }),
);
