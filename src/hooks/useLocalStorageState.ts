import { useState, useEffect } from 'react';
import type { Dispatch, SetStateAction } from 'react';

function readStored<T>(key: string, parse: (raw: unknown) => T | null): T | null {
  try {
    const stored = localStorage.getItem(key);
    return stored === null ? null : parse(JSON.parse(stored));
  } catch {
    // JSON 파싱 실패, 저장소 접근 차단 등은 저장된 값이 없는 것으로 취급한다.
    return null;
  }
}

/**
 * useState처럼 쓰되 값을 localStorage에 JSON으로 보관한다.
 * parse는 저장된 값을 검증/복원하며, null을 반환하면 initialValue를 쓴다.
 */
export function useLocalStorageState<T>(
  key: string,
  initialValue: T,
  parse: (raw: unknown) => T | null,
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => readStored(key, parse) ?? initialValue);

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // 용량 초과 등으로 저장에 실패해도 화면 상태는 유지한다.
    }
  }, [key, value]);

  return [value, setValue];
}
