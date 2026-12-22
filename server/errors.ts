/** 사용자에게 그대로 보여줘도 안전한(우리가 직접 쓴) 문구를 담는 에러. */
export class UserFacingError extends Error {}

// 우리가 만든 "Claude API error: 401" 형태. 뒤는 숫자 상태 코드 또는 unknown뿐이어야 한다.
const PROVIDER_ERROR = /^(?:Claude|Gemini) API error: (\d+|unknown)$/;

// 제공자 에러 메시지를 사용자용 문구와 HTTP 상태로 매핑한다.
// 에러 분기는 메시지에 포함된 상태 코드(503/429)로 한다.
// 그 외 메시지(JSON.parse 에러, fetch 에러의 URL(key= 포함 가능) 등)는 원문을 싣지 않는다.
export function toUserError(input: unknown): { status: number; error: string } {
  const message = input instanceof Error ? input.message : typeof input === 'string' ? input : '';
  if (input instanceof UserFacingError) {
    return { status: 500, error: message };
  }
  const code = PROVIDER_ERROR.exec(message)?.[1];
  if (code === '503') {
    return { status: 503, error: 'API 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.' };
  }
  if (code === '429') {
    return { status: 429, error: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.' };
  }
  if (code) {
    return { status: 500, error: message };
  }
  return { status: 500, error: '알 수 없는 오류가 발생했습니다. 잠시 후 다시 시도해주세요.' };
}
