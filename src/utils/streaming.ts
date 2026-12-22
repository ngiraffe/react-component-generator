// 서버가 보내는 NDJSON 스트림 해석과, 스트리밍 중 코드 표시용 정리를 담당하는 순수 함수들.

/** 청크를 이어 받으며 완성된 줄(JSON)을 객체로 돌려주는 파서를 만든다. */
export function createNdjsonParser(): (chunk: string) => unknown[] {
  let buffer = '';
  return (chunk) => {
    buffer += chunk;
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    return lines.filter((line) => line.trim()).map((line) => JSON.parse(line));
  };
}

/** 스트리밍 중인 원문에서 마크다운 코드펜스를 숨겨 코드만 보여준다. */
export function displayCode(raw: string): string {
  return raw
    .replace(/^`{1,3}(?:jsx|tsx|javascript|typescript|js|ts)?\n?/, '')
    .replace(/\n?`{1,3}\s*$/, '');
}
