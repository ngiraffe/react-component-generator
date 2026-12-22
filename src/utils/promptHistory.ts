export const PROMPT_HISTORY_LIMIT = 20;

/** 새 프롬프트를 맨 앞에 넣는다. 공백은 정리하고, 중복은 앞으로 옮기며, 오래된 항목은 버린다. */
export function addToHistory(history: string[], prompt: string): string[] {
  const trimmed = prompt.trim();
  if (!trimmed) return history;

  return [trimmed, ...history.filter((item) => item !== trimmed)].slice(0, PROMPT_HISTORY_LIMIT);
}
