export const PROMPT_MAX_LENGTH = 500;

export interface PromptValidation {
  valid: boolean;
  length: number;
  error?: string;
}

/** 앞뒤 공백을 뺀 글자 수(유니코드 코드포인트 기준)가 최대 길이 이하인지 검증한다. */
export function validatePrompt(prompt: string): PromptValidation {
  const length = Array.from(prompt.trim()).length;

  if (length > PROMPT_MAX_LENGTH) {
    return {
      valid: false,
      length,
      error: `프롬프트는 ${PROMPT_MAX_LENGTH}자까지 입력할 수 있어요. 현재 ${length}자입니다.`,
    };
  }

  return { valid: true, length };
}
