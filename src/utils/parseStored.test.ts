import { describe, it, expect } from 'vitest';
import { parseComponents, parseProvider, parseApiKeys, parseHistory } from './parseStored';

describe('parseComponents', () => {
  it('createdAt 문자열을 Date로 복원한다', () => {
    const iso = '2026-12-22T01:02:03.000Z';
    const result = parseComponents([{ id: '1', prompt: 'p', code: 'c', createdAt: iso }]);
    expect(result).toHaveLength(1);
    expect(result[0].createdAt).toBeInstanceOf(Date);
    expect(result[0].createdAt.toISOString()).toBe(iso);
  });

  it('형식이 맞지 않는 항목은 버리고 나머지는 유지한다', () => {
    const iso = '2026-12-22T01:02:03.000Z';
    const result = parseComponents([
      { id: '1', prompt: 'p', code: 'c', createdAt: iso },
      { id: 2, prompt: 'p', code: 'c', createdAt: iso },
      { id: '3', prompt: 'p', code: 'c', createdAt: 'not-a-date' },
      null,
    ]);
    expect(result.map((c) => c.id)).toEqual(['1']);
  });

  it('배열이 아니면 빈 배열을 반환한다', () => {
    expect(parseComponents({ a: 1 })).toEqual([]);
    expect(parseComponents(null)).toEqual([]);
  });
});

describe('parseProvider', () => {
  it('유효한 provider만 허용하고 아니면 null을 반환한다', () => {
    expect(parseProvider('anthropic')).toBe('anthropic');
    expect(parseProvider('google')).toBe('google');
    expect(parseProvider('openai')).toBeNull();
    expect(parseProvider(42)).toBeNull();
  });
});

describe('parseApiKeys', () => {
  it('provider별 문자열 키를 읽고 없거나 잘못된 값은 빈 문자열로 둔다', () => {
    expect(parseApiKeys({ anthropic: 'sk-a', google: 7 })).toEqual({ anthropic: 'sk-a', google: '' });
  });

  it('객체가 아니면 둘 다 빈 문자열이다', () => {
    expect(parseApiKeys('x')).toEqual({ anthropic: '', google: '' });
    expect(parseApiKeys(null)).toEqual({ anthropic: '', google: '' });
  });
});

describe('parseHistory', () => {
  it('문자열 항목만 남기고 최대 개수로 자른다', () => {
    expect(parseHistory(['a', 1, 'b', null])).toEqual(['a', 'b']);
    expect(parseHistory('x')).toEqual([]);
  });
});
