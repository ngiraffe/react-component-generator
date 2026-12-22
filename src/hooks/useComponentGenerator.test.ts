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
