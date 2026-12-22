import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useLocalStorageState } from './useLocalStorageState';

const parseString = (raw: unknown) => (typeof raw === 'string' ? raw : null);

describe('useLocalStorageState', () => {
  it('저장된 값이 없으면 초기값을 반환한다', () => {
    const { result } = renderHook(() => useLocalStorageState('k', 'init', parseString));
    expect(result.current[0]).toBe('init');
  });

  it('저장된 값이 있으면 마운트 시점에 바로 복원한다', () => {
    localStorage.setItem('k', JSON.stringify('saved'));
    const { result } = renderHook(() => useLocalStorageState('k', 'init', parseString));
    expect(result.current[0]).toBe('saved');
  });

  it('값을 바꾸면 localStorage에 JSON으로 저장한다', () => {
    const { result } = renderHook(() => useLocalStorageState('k', 'init', parseString));
    act(() => result.current[1]('next'));
    expect(result.current[0]).toBe('next');
    expect(JSON.parse(localStorage.getItem('k')!)).toBe('next');
  });

  it('함수형 업데이트를 지원한다', () => {
    const { result } = renderHook(() => useLocalStorageState('n', 1, (r) => (typeof r === 'number' ? r : null)));
    act(() => result.current[1]((prev) => prev + 1));
    expect(result.current[0]).toBe(2);
  });

  it('JSON이 깨져 있으면 초기값으로 복구한다', () => {
    localStorage.setItem('k', '{broken');
    const { result } = renderHook(() => useLocalStorageState('k', 'init', parseString));
    expect(result.current[0]).toBe('init');
  });

  it('파서가 null을 반환하면 초기값을 쓴다', () => {
    localStorage.setItem('k', JSON.stringify(123));
    const { result } = renderHook(() => useLocalStorageState('k', 'init', parseString));
    expect(result.current[0]).toBe('init');
  });

  it('저장소 쓰기가 실패해도 상태 변경은 정상 동작한다', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    const { result } = renderHook(() => useLocalStorageState('k', 'init', parseString));
    expect(() => act(() => result.current[1]('next'))).not.toThrow();
    expect(result.current[0]).toBe('next');
    spy.mockRestore();
  });
});
