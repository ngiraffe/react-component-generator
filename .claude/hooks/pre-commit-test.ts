/// <reference types="bun" />
// PreToolUse 훅: `git commit` 실행 전에 전체 테스트(vitest)를 돌린다.
// 하나라도 실패하면 exit 2로 도구 호출을 차단한다. stdin으로 훅 입력(JSON)을 받는다.
export {};
const input = JSON.parse(await Bun.stdin.text());
const command: string = input?.tool_input?.command ?? "";

// `git commit`, `git -C x commit`, `git -c k=v commit` 등을 감지한다.
const isGitCommit = /(^|[\s;&|(])git(\s+-\S+(\s+[^\s-]\S*)?)*\s+commit(\s|$)/.test(command);
if (!isGitCommit) process.exit(0);

const proc = Bun.spawn(["bun", "run", "test"], {
  cwd: input.cwd ?? process.cwd(),
  stdout: "pipe",
  stderr: "pipe",
});
const [out, err, code] = await Promise.all([
  new Response(proc.stdout).text(),
  new Response(proc.stderr).text(),
  proc.exited,
]);

if (code === 0) process.exit(0);

const tail = (out + err).split("\n").slice(-40).join("\n");
console.error(`테스트 실패: 커밋을 차단합니다. 테스트를 고친 뒤 다시 커밋하세요.\n\n${tail}`);
process.exit(2);
