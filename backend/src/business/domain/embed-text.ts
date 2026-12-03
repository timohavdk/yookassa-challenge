/**
 * Локальные эмбеддинги для индекса контекста.
 * Хеширование токенов в 32 измерения (FNV-1a), затем L2-норма.
 * Вектор детерминирован и не требует сети или ключа API — тесты не ходят во внешний сервис.
 * Это не промышленная модель эмбеддингов: для хакатона и тестов её достаточно,
 * чтобы сравнивать «изменился текст или нет» и хранить вектор в JSON.
 */

const DIMENSIONS = 32;

function fnv1a(token: string): number {
  let hash = 2166136261;
  for (let index = 0; index < token.length; index += 1) {
    hash ^= token.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function embedText(text: string): number[] {
  const vector = Array.from({ length: DIMENSIONS }, () => 0);
  const tokens = text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((token) => token.length > 0);
  for (const token of tokens) {
    const hash = fnv1a(token);
    const index = hash % DIMENSIONS;
    const sign = (hash & 1) === 0 ? 1 : -1;
    const current = vector[index] ?? 0;
    vector[index] = current + sign;
  }
  let norm = 0;
  for (const value of vector) norm += value * value;
  norm = Math.sqrt(norm);
  if (norm === 0) return vector;
  return vector.map((value) => value / norm);
}

export const EMBEDDING_DIMENSIONS = DIMENSIONS;
