import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useComponentGenerator } from './useComponentGenerator';

const STORAGE_KEY = 'rcg:components';
const saved = [{ id: 's1', prompt: '저장된 카드', code: 'render(<div/>)', createdAt: '2026-12-22T01:02:03.000Z' }];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useComponentGenerator 저장', () => {
  it('저장된 컴포넌트 목록을 새로고침 후에도 복원한다', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    const { result } = renderHook(() => useComponentGenerator());
    expect(result.current.components).toHaveLength(1);
    expect(result.current.components[0].prompt).toBe('저장된 카드');
    expect(result.current.components[0].createdAt).toBeInstanceOf(Date);
  });

  it('생성에 성공하면 목록을 localStorage에 저장한다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ code: 'render(<b/>)' }) })));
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
