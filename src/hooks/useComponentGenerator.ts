import { useState, useCallback, useEffect, useRef } from 'react';
import { useLocalStorageState } from './useLocalStorageState';
import { parseComponents } from '../utils/parseStored';
import { createNdjsonParser } from '../utils/streaming';
import type { GeneratedComponent, Provider } from '../types';

interface UseComponentGeneratorReturn {
  components: GeneratedComponent[];
  isLoading: boolean;
  /** 생성 중 LLM이 지금까지 내보낸 원문 코드. 생성 중이 아니면 null. */
  streamingCode: string | null;
  error: string | null;
  generate: (prompt: string, apiKey: string | undefined, provider: Provider) => Promise<void>;
  removeComponent: (id: string) => void;
  clearAll: () => void;
}

type StreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'done'; code: string }
  | { type: 'error'; error: string };

// 청크마다 상태를 갱신하면 전체 화면이 리렌더되므로, 이 간격으로 델타를 모아 반영한다.
const DELTA_FLUSH_MS = 50;

export function useComponentGenerator(): UseComponentGeneratorReturn {
  const [components, setComponents] = useLocalStorageState<GeneratedComponent[]>(
    'rcg:components',
    [],
    (raw) => (Array.isArray(raw) ? parseComponents(raw) : null),
  );
  const [isLoading, setIsLoading] = useState(false);
  const [streamingCode, setStreamingCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // 언마운트 시 진행 중인 스트림을 끊어 불필요한 토큰 소비를 막는다.
  useEffect(() => () => abortRef.current?.abort(), []);

  const generate = useCallback(async (prompt: string, apiKey: string | undefined, provider: Provider) => {
    // 이전 스트림이 남아 있으면 끊는다. 두 스트림의 델타가 섞이지 않게 한다.
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setStreamingCode('');
    setError(null);

    let pending = '';
    let timer: ReturnType<typeof setTimeout> | null = null;
    const flush = () => {
      timer = null;
      if (controller.signal.aborted || !pending) return;
      const text = pending;
      pending = '';
      setStreamingCode((prev) => (prev ?? '') + text);
    };
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;

    try {
      const res = await fetch('/api/generate/stream', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, ...(apiKey && { apiKey }), provider }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to generate component');
      }
      if (!res.body) {
        throw new Error('Failed to generate component');
      }

      const parse = createNdjsonParser();
      const decoder = new TextDecoder();
      reader = res.body.getReader();
      let finalCode: string | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (controller.signal.aborted) break;
        for (const event of parse(decoder.decode(value, { stream: true })) as StreamEvent[]) {
          if (event.type === 'delta') {
            pending += event.text;
            timer ??= setTimeout(flush, DELTA_FLUSH_MS);
          } else if (event.type === 'error') {
            throw new Error(event.error);
          } else if (event.type === 'done') {
            finalCode = event.code;
          }
        }
      }

      if (finalCode === null) {
        throw new Error('응답이 중간에 끊겼습니다. 다시 시도해주세요.');
      }

      const newComponent: GeneratedComponent = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        prompt,
        code: finalCode,
        createdAt: new Date(),
      };

      setComponents((prev) => [newComponent, ...prev]);
    } catch (err) {
      // 새 요청이나 언마운트로 우리가 끊은 경우는 에러가 아니다.
      if (controller.signal.aborted) return;
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(message);
    } finally {
      if (timer) clearTimeout(timer);
      await reader?.cancel().catch(() => {});
      // 더 새로운 요청이 시작됐다면 그 요청의 상태를 건드리지 않는다.
      if (abortRef.current === controller) {
        abortRef.current = null;
        setStreamingCode(null);
        setIsLoading(false);
      }
    }
  }, [setComponents]);

  const removeComponent = useCallback((id: string) => {
    setComponents((prev) => prev.filter((c) => c.id !== id));
  }, [setComponents]);

  const clearAll = useCallback(() => {
    setComponents([]);
  }, [setComponents]);

  return { components, isLoading, streamingCode, error, generate, removeComponent, clearAll };
}
