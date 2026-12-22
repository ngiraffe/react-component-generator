import type { GeneratedComponent, Provider } from '../types';
import { PROMPT_HISTORY_LIMIT } from './promptHistory';

// localStorage에서 읽은 값은 외부 입력이다. 형식이 틀려도 앱이 깨지지 않도록 검증해서 복원한다.

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function parseComponents(raw: unknown): GeneratedComponent[] {
  if (!Array.isArray(raw)) return [];

  return raw.flatMap((item): GeneratedComponent[] => {
    if (!isRecord(item)) return [];
    const { id, prompt, code, createdAt } = item;
    if (typeof id !== 'string' || typeof prompt !== 'string' || typeof code !== 'string') return [];
    if (typeof createdAt !== 'string') return [];

    const date = new Date(createdAt);
    if (Number.isNaN(date.getTime())) return [];

    return [{ id, prompt, code, createdAt: date }];
  });
}

export function parseProvider(raw: unknown): Provider | null {
  return raw === 'anthropic' || raw === 'google' ? raw : null;
}

export function parseApiKeys(raw: unknown): Record<Provider, string> {
  const source = isRecord(raw) ? raw : {};
  return {
    anthropic: typeof source.anthropic === 'string' ? source.anthropic : '',
    google: typeof source.google === 'string' ? source.google : '',
  };
}

export function parseHistory(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === 'string').slice(0, PROMPT_HISTORY_LIMIT);
}
