import { describe, it, expect } from 'vitest';
import { toUserError, UserFacingError } from './errors';

describe('toUserError', () => {
  it('503이 포함된 메시지는 과부하 안내로 매핑한다', () => {
    expect(toUserError('Gemini API error: 503')).toEqual({
      status: 503,
      error: 'API 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.',
    });
  });

  it('429가 포함된 메시지는 요청 과다 안내로 매핑한다', () => {
    expect(toUserError('Claude API error: 429')).toEqual({
      status: 429,
      error: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.',
    });
  });

  it('알 수 없는 메시지는 원문 대신 일반 문구로 500을 돌려준다', () => {
    expect(toUserError('boom')).toEqual({
      status: 500,
      error: '알 수 없는 오류가 발생했습니다. 잠시 후 다시 시도해주세요.',
    });
  });

  it('JSON.parse 에러나 URL(key=)이 섞인 메시지를 클라이언트 문구에 싣지 않는다', () => {
    const parse = toUserError('Unexpected token < in JSON at position 0 {"partial":"code"}').error;
    const fetchErr = toUserError('fetch failed: https://x.googleapis.com/v1?key=SECRET123').error;
    expect(parse).not.toContain('partial');
    expect(fetchErr).not.toContain('SECRET123');
    expect(fetchErr).not.toContain('key=');
  });

  it('UserFacingError의 메시지는 그대로 돌려준다', () => {
    expect(toUserError(new UserFacingError('코드가 비어 있습니다.'))).toEqual({
      status: 500,
      error: '코드가 비어 있습니다.',
    });
  });

  it('우리가 만든 "API error: 코드" 형태는 상태 코드 확인을 위해 그대로 돌려준다', () => {
    expect(toUserError('Claude API error: 401')).toEqual({ status: 500, error: 'Claude API error: 401' });
  });
});

describe('toUserError 오매핑/노출 방지', () => {
  it('상태 코드가 아닌 곳에 우연히 든 503은 과부하로 매핑하지 않는다', () => {
    const result = toUserError('Unexpected token at position 503');
    expect(result.status).toBe(500);
    expect(result.error).not.toContain('position');
  });

  it('UserFacingError는 문구에 429가 들어 있어도 그대로 돌려준다', () => {
    const message = '요청 429건을 처리하지 못했습니다.';
    expect(toUserError(new UserFacingError(message))).toEqual({ status: 500, error: message });
  });

  it('API error 뒤가 숫자나 unknown이 아니면 원문을 싣지 않는다', () => {
    const result = toUserError('Claude API error: some_long_untrusted_value');
    expect(result.error).not.toContain('some_long_untrusted_value');
  });
});
