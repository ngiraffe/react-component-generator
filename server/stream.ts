import { stripCodeFences, ensureRenderCall } from './generator';
import { toUserError, UserFacingError } from './errors';

// 제공자 스트리밍 응답(SSE)을 해석하는 순수 함수들. 부수효과가 없어 단위 테스트가 가능하다.

/** 청크를 이어 받으며 완성된 SSE 이벤트의 data 페이로드를 꺼내는 파서를 만든다. */
export function createSseParser(): (chunk: string) => string[] {
  let buffer = '';
  return (chunk) => {
    // 청크 경계에서 \r과 \n이 갈라질 수 있으므로 버퍼 전체를 정규화한다.
    buffer = (buffer + chunk).replace(/\r\n/g, '\n');
    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';
    const payloads: string[] = [];
    for (const event of events) {
      const data = event
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trimStart())
        .join('\n');
      if (data) payloads.push(data);
    }
    return payloads;
  };
}

/** Anthropic content_block_delta 이벤트에서 텍스트 조각을 꺼낸다. */
export function anthropicDelta(payload: string): string {
  const event = JSON.parse(payload) as {
    type?: string;
    delta?: { type?: string; text?: string };
    error?: { type?: string };
  };
  if (event.type === 'error') {
    // 스트림 도중 온 에러 이벤트. 에러 분기가 메시지의 상태 코드로 하므로 코드를 넣어 던진다.
    const kind = event.error?.type;
    // 업스트림이 준 문자열은 클라이언트로 내보내지 않고, 알려진 값만 상태 코드로 바꾼다.
    const code = kind === 'overloaded_error' ? 503 : kind === 'rate_limit_error' ? 429 : 'unknown';
    throw new Error(`Claude API error: ${code}`);
  }
  if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') {
    return event.delta.text ?? '';
  }
  return '';
}

/** Google streamGenerateContent 청크에서 텍스트 조각과 잘림 여부를 꺼낸다. */
export function googleDelta(payload: string): { text: string; truncated: boolean } {
  const data = JSON.parse(payload) as {
    error?: { code?: number | string };
    promptFeedback?: { blockReason?: string };
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>;
  };
  if (data.error) {
    // 스트림 도중 온 에러 페이로드. 에러 분기가 메시지의 상태 코드로 하므로 코드를 넣어 던진다.
    throw new Error(`Gemini API error: ${typeof data.error.code === 'number' ? data.error.code : 'unknown'}`);
  }
  if (data.promptFeedback?.blockReason) {
    throw new UserFacingError('요청이 안전 정책에 의해 차단되었습니다. 다른 표현으로 다시 시도해주세요.');
  }
  const candidate = data.candidates?.[0];
  const reason = candidate?.finishReason;
  if (reason && reason !== 'STOP' && reason !== 'MAX_TOKENS') {
    throw new UserFacingError('응답이 중간에 차단되었습니다. 다른 표현으로 다시 시도해주세요.');
  }
  return {
    text: candidate?.content?.parts?.map((part) => part.text ?? '').join('') ?? '',
    truncated: candidate?.finishReason === 'MAX_TOKENS',
  };
}

// 제공자별 SSE 페이로드에서 텍스트 조각을 꺼낸다. Google 경로에만 MAX_TOKENS 잘림 검사가 있다.
function extractDelta(provider: 'anthropic' | 'google', payload: string): string {
  if (provider === 'google') {
    const { text, truncated } = googleDelta(payload);
    if (truncated) {
      throw new UserFacingError('생성된 코드가 너무 길어 잘렸습니다. 더 간단한 컴포넌트를 요청해주세요.');
    }
    return text;
  }
  return anthropicDelta(payload);
}

export interface NdjsonStreamOptions {
  /** 이 시간(ms) 동안 업스트림에서 데이터가 없으면 error로 끝내고 업스트림을 취소한다. */
  idleTimeoutMs?: number;
  /** abort되면 업스트림을 취소한다(요청 중단 연동). */
  signal?: AbortSignal;
}

/** 업스트림 SSE를 NDJSON(delta → done | error)으로 변환한다. */
export function toNdjsonStream(
  upstream: ReadableStream<Uint8Array>,
  provider: 'anthropic' | 'google',
  { idleTimeoutMs, signal }: NdjsonStreamOptions = {},
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = upstream.getReader();
  const parse = createSseParser();
  let full = '';
  let cancelled = false;

  const abort = () => {
    cancelled = true;
    reader.cancel().catch(() => {});
  };
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });

  const read = () => {
    if (!idleTimeoutMs) return reader.read();
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new UserFacingError('응답이 지연되고 있습니다. 잠시 후 다시 시도해주세요.')),
        idleTimeoutMs,
      );
    });
    return Promise.race([reader.read(), timeout]).finally(() => clearTimeout(timer));
  };

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: object) => {
        if (!cancelled) controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };
      const handle = (payloads: string[]) => {
        for (const payload of payloads) {
          const text = extractDelta(provider, payload);
          if (text) {
            full += text;
            send({ type: 'delta', text });
          }
        }
      };
      try {
        while (true) {
          const { done, value } = await read();
          if (done) break;
          handle(parse(decoder.decode(value, { stream: true })));
        }
        // 마지막 이벤트가 빈 줄 없이 끝났을 수 있으므로 남은 버퍼를 비운다.
        handle(parse(decoder.decode() + '\n\n'));
        if (!full.trim()) throw new UserFacingError('생성된 코드가 비어 있습니다. 다시 시도해주세요.');
        send({ type: 'done', code: ensureRenderCall(stripCodeFences(full)) });
      } catch (err) {
        send({ type: 'error', error: toUserError(err).error });
        await reader.cancel().catch(() => {});
      } finally {
        signal?.removeEventListener('abort', abort);
        if (!cancelled) controller.close();
      }
    },
    cancel() {
      cancelled = true;
      signal?.removeEventListener('abort', abort);
      return reader.cancel();
    },
  });
}
