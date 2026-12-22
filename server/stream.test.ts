import { describe, it, expect } from 'vitest';
import { createSseParser, anthropicDelta, googleDelta } from './stream';

describe('createSseParser', () => {
  it('완성된 이벤트의 data만 꺼낸다', () => {
    const parse = createSseParser();
    expect(parse('data: {"a":1}\n\ndata: {"a":2}\n\n')).toEqual(['{"a":1}', '{"a":2}']);
  });

  it('청크 경계에서 잘린 이벤트는 다음 청크와 합쳐서 처리한다', () => {
    const parse = createSseParser();
    expect(parse('data: {"a"')).toEqual([]);
    expect(parse(':1}\n\n')).toEqual(['{"a":1}']);
  });

  it('CRLF 구분자와 event: 줄도 처리한다', () => {
    const parse = createSseParser();
    expect(parse('event: content_block_delta\r\ndata: {"x":1}\r\n\r\n')).toEqual(['{"x":1}']);
  });

  it('data가 없는 이벤트(주석 등)는 무시한다', () => {
    const parse = createSseParser();
    expect(parse(': ping\n\n')).toEqual([]);
  });
});

describe('anthropicDelta', () => {
  it('text_delta 이벤트에서 텍스트를 꺼낸다', () => {
    const payload = JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'const A' } });
    expect(anthropicDelta(payload)).toBe('const A');
  });

  it('텍스트가 없는 이벤트는 빈 문자열을 돌려준다', () => {
    expect(anthropicDelta(JSON.stringify({ type: 'message_start' }))).toBe('');
  });
});

describe('googleDelta', () => {
  it('candidates의 parts 텍스트를 이어 붙인다', () => {
    const payload = JSON.stringify({ candidates: [{ content: { parts: [{ text: 'a' }, { text: 'b' }] } }] });
    expect(googleDelta(payload)).toEqual({ text: 'ab', truncated: false });
  });

  it('finishReason이 MAX_TOKENS면 잘림으로 표시한다', () => {
    const payload = JSON.stringify({
      candidates: [{ content: { parts: [{ text: 'x' }] }, finishReason: 'MAX_TOKENS' }],
    });
    expect(googleDelta(payload)).toEqual({ text: 'x', truncated: true });
  });
});

import { toNdjsonStream } from './stream';

function sseStream(events: string[]) {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const event of events) controller.enqueue(encoder.encode(`data: ${event}\n\n`));
      controller.close();
    },
  });
}

async function collect(stream: ReadableStream<Uint8Array>) {
  const text = await new Response(stream).text();
  return text.split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

const anthropicEvent = (text: string) =>
  JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text } });
const googleEvent = (text: string, finishReason?: string) =>
  JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, ...(finishReason && { finishReason }) }] });

describe('toNdjsonStream', () => {
  it('Anthropic 스트림을 delta들과 정규화된 done 이벤트로 바꾼다', async () => {
    const out = await collect(
      toNdjsonStream(sseStream([anthropicEvent('```jsx\nconst Card = () => <b/>;'), anthropicEvent('\n```')]), 'anthropic'),
    );
    expect(out.slice(0, 2)).toEqual([
      { type: 'delta', text: '```jsx\nconst Card = () => <b/>;' },
      { type: 'delta', text: '\n```' },
    ]);
    expect(out[2]).toEqual({ type: 'done', code: 'const Card = () => <b/>;\n\nrender(<Card />);' });
  });

  it('텍스트가 없는 이벤트는 delta로 내보내지 않는다', async () => {
    const out = await collect(
      toNdjsonStream(sseStream([JSON.stringify({ type: 'message_start' }), anthropicEvent('render(<i/>)')]), 'anthropic'),
    );
    expect(out.map((e) => e.type)).toEqual(['delta', 'done']);
  });

  it('Google 스트림에서 MAX_TOKENS로 잘리면 error 이벤트로 끝나고 done은 없다', async () => {
    const out = await collect(toNdjsonStream(sseStream([googleEvent('const A', 'MAX_TOKENS')]), 'google'));
    expect(out).toEqual([
      { type: 'error', error: '생성된 코드가 너무 길어 잘렸습니다. 더 간단한 컴포넌트를 요청해주세요.' },
    ]);
  });

  it('Anthropic 경로는 잘림 검사를 하지 않는다(제공자 비대칭 유지)', async () => {
    const out = await collect(
      toNdjsonStream(sseStream([anthropicEvent('render(<i/>)'), JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'max_tokens' } })]), 'anthropic'),
    );
    expect(out.at(-1)?.type).toBe('done');
  });
});

describe('스트림 경계/종료/에러 처리', () => {
  it('CRLF가 청크 경계에서 \\r과 \\n으로 갈라져도 이벤트를 방출한다', () => {
    const parse = createSseParser();
    expect(parse('data: {"a":1}\r\n\r')).toEqual([]);
    expect(parse('\n')).toEqual(['{"a":1}']);
  });

  it('마지막 이벤트가 빈 줄 없이 끝나도 종료 시 처리해 MAX_TOKENS 잘림을 놓치지 않는다', async () => {
    const encoder = new TextEncoder();
    const upstream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(`data: ${googleEvent('const Card', 'MAX_TOKENS')}`));
        controller.close();
      },
    });
    const out = await collect(toNdjsonStream(upstream, 'google'));
    expect(out.map((e) => e.type)).toEqual(['error']);
  });

  it('Anthropic overloaded_error 이벤트는 error로 처리하고 done을 내보내지 않는다', async () => {
    const overloaded = JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } });
    const out = await collect(toNdjsonStream(sseStream([anthropicEvent('const Card'), overloaded]), 'anthropic'));
    expect(out.map((e) => e.type)).toEqual(['delta', 'error']);
    expect(out[1].error).toBe('API 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.');
  });

  it('Anthropic rate_limit_error 이벤트는 요청 과다 안내로 매핑한다', async () => {
    const limited = JSON.stringify({ type: 'error', error: { type: 'rate_limit_error', message: 'slow down' } });
    const out = await collect(toNdjsonStream(sseStream([limited]), 'anthropic'));
    expect(out[0].error).toBe('요청이 너무 많습니다. 잠시 후 다시 시도해주세요.');
  });

  it('클라이언트가 취소해도 업스트림을 취소하고 예외 없이 끝난다', async () => {
    let upstreamCancelled = false;
    const upstream = new ReadableStream<Uint8Array>({
      pull() {
        return new Promise(() => {});
      },
      cancel() {
        upstreamCancelled = true;
      },
    });
    const reader = toNdjsonStream(upstream, 'anthropic').getReader();
    await reader.cancel();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(upstreamCancelled).toBe(true);
  });
});
