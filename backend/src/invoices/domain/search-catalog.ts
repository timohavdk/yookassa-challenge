/**
 * Поиск позиции каталога по реплике.
 * Тот же разбор, что в agent/catalog_search.py: совпадение по названию и описанию.
 * Цена и остальные поля копируются из переданного каталога и не выдумываются.
 */

import { VatRate } from '../../business/contract';
import { CatalogMatch } from '../contract';

const STOP = new Set([
  'и', 'в', 'во', 'на', 'с', 'со', 'по', 'для', 'хочу', 'хотел', 'хотела', 'хотим', 'хочется',
  'нужно', 'надо', 'заказ', 'заказать', 'заказа', 'штук', 'штука', 'шт', 'руб', 'рубль',
  'рублей', 'рубля', 'цена', 'цену', 'пожалуйста', 'мне', 'еще', 'ещё', 'это', 'тот', 'как',
  'что', 'бы', 'ли', 'не', 'нет', 'да', 'от', 'до', 'из', 'у', 'к', 'о', 'об', 'при', 'без',
  'над', 'под', 'про', 'а', 'или', 'выставить', 'выстави', 'выставь', 'счет', 'счёт',
  'оплатить', 'клиент', 'можно', 'здравствуйте', 'день', 'добрый', 'вечер', 'утро',
]);

export interface CatalogRow {
  id: string;
  name: string;
  description: string;
  type: string;
  price: string;
  vatRate: string;
}

export function fold(text: string): string {
  return text.toLocaleLowerCase('ru-RU').replace(/ё/g, 'е');
}

export function tokens(text: string): string[] {
  return fold(text).match(/[0-9a-zа-я]+/g) ?? [];
}

function meaningful(words: string[]): string[] {
  return words.filter((word) => !STOP.has(word) && !/^\d+$/.test(word));
}

function stemsMatch(left: string, right: string): boolean {
  if (left === right) return true;
  const short = left.length <= right.length ? left : right;
  const long = left.length <= right.length ? right : left;
  if (short.length >= 4 && long.startsWith(short)) return true;
  let shared = 0;
  while (shared < short.length && left[shared] === right[shared]) shared += 1;
  return shared >= 6;
}

export function searchCatalog(items: CatalogRow[], query: string, limit = 5): CatalogMatch[] {
  const foldedQuery = fold(query);
  const queryTokens = meaningful(tokens(query));
  if (!foldedQuery.trim() || queryTokens.length === 0) return [];

  const scored = items.flatMap((item) => {
    const name = fold(item.name);
    const nameTokens = meaningful(tokens(item.name));
    const descriptionTokens = meaningful(tokens(item.description));
    let score = 0;
    if (name.length >= 3 && foldedQuery.includes(name)) score += 10;
    for (const token of nameTokens) {
      if (queryTokens.some((queryToken) => stemsMatch(token, queryToken))) score += 3;
    }
    for (const token of descriptionTokens) {
      if (queryTokens.some((queryToken) => stemsMatch(token, queryToken))) score += 1;
    }
    const match = toMatch(item);
    return score > 0 && match ? [{ item: match, score }] : [];
  });

  scored.sort((left, right) => right.score - left.score || left.item.name.localeCompare(right.item.name, 'ru'));
  return scored.slice(0, limit).map((entry) => entry.item);
}

/** Id от агента принимаются только если позиция есть в каталоге. Цена всегда из каталога. */
export function matchesFromAgent(
  catalog: CatalogRow[],
  remote: { id: string; price?: string }[] | null,
  query: string,
): CatalogMatch[] {
  const local = searchCatalog(catalog, query);
  if (!remote) return local;
  const byId = new Map(catalog.flatMap((item) => {
    const match = toMatch(item);
    return match ? [[item.id, match] as const] : [];
  }));
  const picked = remote.flatMap((item) => {
    const source = byId.get(item.id);
    return source ? [source] : [];
  });
  return picked.length ? picked : local;
}

function toMatch(item: CatalogRow): CatalogMatch | null {
  if (item.type !== 'product' && item.type !== 'service') return null;
  if (!isVat(item.vatRate)) return null;
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    type: item.type,
    price: item.price,
    vatRate: item.vatRate,
  };
}

function isVat(value: string): value is VatRate {
  return ['none', '0', '5', '7', '10', '20', '22'].includes(value);
}
