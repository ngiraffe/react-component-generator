import { describe, it, expect } from 'vitest';
import { validatePrompt, PROMPT_MAX_LENGTH } from './validatePrompt';

describe('validatePrompt', () => {
  it('최대 길이는 500자다', () => {
    expect(PROMPT_MAX_LENGTH).toBe(500);
  });

  it('500자 이하면 유효하다', () => {
    const result = validatePrompt('가'.repeat(500));
    expect(result.valid).toBe(true);
    expect(result.length).toBe(500);
    expect(result.error).toBeUndefined();
  });

  it('501자부터는 유효하지 않고 현재 글자 수를 안내한다', () => {
    const result = validatePrompt('가'.repeat(501));
    expect(result.valid).toBe(false);
    expect(result.length).toBe(501);
    expect(result.error).toBe('프롬프트는 500자까지 입력할 수 있어요. 현재 501자입니다.');
  });

  it('앞뒤 공백은 길이에 포함하지 않는다', () => {
    const result = validatePrompt(`  ${'a'.repeat(500)}  `);
    expect(result.valid).toBe(true);
    expect(result.length).toBe(500);
  });

  it('이모지처럼 UTF-16 서로게이트 쌍인 문자도 한 글자로 센다', () => {
    const result = validatePrompt('😀'.repeat(500));
    expect(result.valid).toBe(true);
    expect(result.length).toBe(500);
  });

  it('빈 문자열은 길이 0으로 유효하다 (비어 있는지는 이 함수의 책임이 아니다)', () => {
    expect(validatePrompt('')).toEqual({ valid: true, length: 0 });
  });
});
