import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useComponentGenerator } from './useComponentGenerator';

const STORAGE_KEY = 'rcg:components';
const saved = [{ id: 's1', prompt: '저장된 카드', code: 'render(<div/>)', createdAt: '2026-12-22T01:02:03.000Z' }];

afterEach(() => {
  vi.unstubAllGlobals();
});

function ndjsonResponse(lines: object[]) {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const line of lines) controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      controller.close();
    },
  });
  return { ok: true, body } as unknown as Response;
}

describe('useComponentGenerator 저장', () => {
  it('저장된 컴포넌트 목록을 새로고침 후에도 복원한다', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    const { result } = renderHook(() => useComponentGenerator());
    expect(result.current.components).toHaveLength(1);
    expect(result.current.components[0].prompt).toBe('저장된 카드');
    expect(result.current.components[0].createdAt).toBeInstanceOf(Date);
  });

  it('생성에 성공하면 목록을 localStorage에 저장한다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ndjsonResponse([{ type: 'delta', text: 'render(<b/>)' }, { type: 'done', code: 'render(<b/>)' }])),
    );
    const { result } = renderHook(() => useComponentGenerator());

    await act(async () => {
      await result.current.generate('새 카드', undefined, 'google');
    });

    await waitFor(() => expect(result.current.components).toHaveLength(1));
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(stored[0].prompt).toBe('새 카드');
    expect(stored[0].code).toBe('render(<b/>)');
  });

  it('삭제와 전체 삭제도 저장소에 반영한다', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    const { result } = renderHook(() => useComponentGenerator());

    act(() => result.current.removeComponent('s1'));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual([]);

    act(() => result.current.clearAll());
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual([]);
  });
});

describe('useComponentGenerator 스트리밍', () => {
  it('스트리밍 엔드포인트로 요청한다', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      urls.push(url);
      return ndjsonResponse([{ type: 'done', code: 'render(<i/>)' }]);
    });
    const { result } = renderHook(() => useComponentGenerator());

    await act(async () => {
      await result.current.generate('카드', undefined, 'google');
    });

    expect(urls).toEqual(['/api/generate/stream']);
  });

  it('delta를 받는 동안 streamingCode에 누적하고, 완료되면 비운다', async () => {
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start: (c) => {
        controller = c;
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, body }) as unknown as Response));
    const { result } = renderHook(() => useComponentGenerator());

    let pending!: Promise<void>;
    act(() => {
      pending = result.current.generate('카드', undefined, 'google');
    });
    await act(async () => {
      controller.enqueue(encoder.encode('{"type":"delta","text":"const A"}\n'));
      controller.enqueue(encoder.encode('{"type":"delta","text":" = 1;"}\n'));
    });
    await waitFor(() => expect(result.current.streamingCode).toBe('const A = 1;'));
    expect(result.current.isLoading).toBe(true);

    await act(async () => {
      controller.enqueue(encoder.encode('{"type":"done","code":"const A = 1;\\nrender(<A />);"}\n'));
      controller.close();
      await pending;
    });

    expect(result.current.streamingCode).toBeNull();
    expect(result.current.components[0].code).toBe('const A = 1;\nrender(<A />);');
  });

  it('스트림 중 error 이벤트를 받으면 에러를 노출하고 컴포넌트를 추가하지 않는다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ndjsonResponse([{ type: 'delta', text: 'x' }, { type: 'error', error: '잘렸습니다' }])),
    );
    const { result } = renderHook(() => useComponentGenerator());

    await act(async () => {
      await result.current.generate('카드', undefined, 'google');
    });

    expect(result.current.error).toBe('잘렸습니다');
    expect(result.current.components).toHaveLength(0);
    expect(result.current.streamingCode).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  it('HTTP 에러 응답은 JSON의 error 메시지를 노출한다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, json: async () => ({ error: 'API key is required' }) }) as unknown as Response),
    );
    const { result } = renderHook(() => useComponentGenerator());

    await act(async () => {
      await result.current.generate('카드', undefined, 'google');
    });

    expect(result.current.error).toBe('API key is required');
  });
});

describe('useComponentGenerator 스트림 끊김', () => {
  it('done 이벤트 없이 스트림이 끝나면 에러로 처리하고 컴포넌트를 추가하지 않는다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ndjsonResponse([{ type: 'delta', text: 'const A' }])));
    const { result } = renderHook(() => useComponentGenerator());

    await act(async () => {
      await result.current.generate('카드', undefined, 'google');
    });

    expect(result.current.error).toBe('응답이 중간에 끊겼습니다. 다시 시도해주세요.');
    expect(result.current.components).toHaveLength(0);
  });
});

// 외부에서 청크를 밀어 넣을 수 있는 스트림 응답. signal이 abort되면 read가 AbortError로 끝난다.
function controllableResponse(signal?: AbortSignal) {
  const encoder = new TextEncoder();
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const cancel = vi.fn();
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
      signal?.addEventListener('abort', () => c.error(new DOMException('aborted', 'AbortError')));
    },
    cancel,
  });
  return {
    response: { ok: true, body } as unknown as Response,
    push: (event: object) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)),
    close: () => controller.close(),
    cancel,
  };
}

describe('useComponentGenerator 중단/중복 호출', () => {
  it('생성 중에 다시 generate하면 이전 요청을 abort한다', async () => {
    const signals: AbortSignal[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      signals.push(init.signal!);
      return controllableResponse(init.signal ?? undefined).response;
    });
    const { result } = renderHook(() => useComponentGenerator());

    act(() => void result.current.generate('첫 번째', undefined, 'google'));
    await waitFor(() => expect(signals).toHaveLength(1));
    act(() => void result.current.generate('두 번째', undefined, 'google'));
    await waitFor(() => expect(signals).toHaveLength(2));

    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);
  });

  it('abort된 이전 요청은 에러 메시지를 남기지 않는다', async () => {
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => controllableResponse(init.signal ?? undefined).response);
    const { result } = renderHook(() => useComponentGenerator());

    act(() => void result.current.generate('첫 번째', undefined, 'google'));
    act(() => void result.current.generate('두 번째', undefined, 'google'));
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(true);
  });

  it('언마운트하면 진행 중인 요청을 abort한다', async () => {
    let signal: AbortSignal | undefined;
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      signal = init.signal!;
      return controllableResponse(init.signal ?? undefined).response;
    });
    const { result, unmount } = renderHook(() => useComponentGenerator());

    act(() => void result.current.generate('프롬프트', undefined, 'google'));
    await waitFor(() => expect(signal).toBeDefined());
    unmount();

    expect(signal!.aborted).toBe(true);
  });

  it('error 이벤트로 중단될 때 reader를 취소하고 로딩/스트리밍 상태를 정리한다', async () => {
    const stream = controllableResponse();
    vi.stubGlobal('fetch', async () => stream.response);
    const { result } = renderHook(() => useComponentGenerator());

    let done!: Promise<void>;
    act(() => {
      done = result.current.generate('프롬프트', undefined, 'google');
    });
    stream.push({ type: 'error', error: '실패했습니다' });
    await act(async () => {
      await done;
    });

    expect(stream.cancel).toHaveBeenCalled();
    expect(result.current.error).toBe('실패했습니다');
    expect(result.current.isLoading).toBe(false);
    expect(result.current.streamingCode).toBeNull();
  });
});

describe('useComponentGenerator 델타 배치', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('짧은 간격으로 온 델타는 모아서 한 번에 반영한다', async () => {
    vi.useFakeTimers();
    const stream = controllableResponse();
    vi.stubGlobal('fetch', async () => stream.response);
    const { result } = renderHook(() => useComponentGenerator());

    act(() => void result.current.generate('프롬프트', undefined, 'google'));
    for (const text of ['a', 'b', 'c', 'd', 'e']) {
      await act(async () => {
        stream.push({ type: 'delta', text });
        await vi.advanceTimersByTimeAsync(1);
      });
    }
    // 50ms 전에는 상태가 바뀌지 않는다
    expect(result.current.streamingCode).toBe('');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(result.current.streamingCode).toBe('abcde');

    await act(async () => {
      stream.push({ type: 'done', code: 'render(<b/>)' });
      stream.close();
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(result.current.components).toHaveLength(1);
  });
});
