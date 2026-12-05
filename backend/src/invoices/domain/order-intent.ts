/**
 * Команда предпринимателя и актуальный заказ из переписки.
 * Цена остаётся в каталоге. «На 4 дня» и «на 5 суток» — это количество.
 * «Передумал» оставляет только выбор после этой фразы.
 */

import { CatalogMatch } from '../contract';
import { quantitiesFor } from './quote';
import { CatalogRow, fold, tokens } from './search-catalog';

export type IntentName = 'build' | 'issue' | 'replace' | 'new' | 'remove' | 'payment' | 'refund' | 'clarify';

export interface CommandedItem {
  name: string;
  days: number | null;
}

export interface OrderCommand {
  intent: IntentName;
  items: CommandedItem[];
}

const CANCEL = ['передумал', 'передумала', 'не надо', 'отмен'];

export function localIntent(entrepreneurText: string, catalog: CatalogRow[]): IntentName {
  const folded = fold(entrepreneurText);
  if (folded.includes('возврат')) return 'refund';
  if (folded.includes('оплат')) return 'payment';
  if (folded.includes('убер') || folded.includes('удал')) return 'remove';
  if (folded.includes('замен')) return 'replace';
  if (folded.includes('новый')) return 'new';
  if (folded.includes('выстав') || folded.includes('подтверд')) return 'issue';
  if (folded.includes('пересоб') || folded.includes('собери счет') || folded.includes('собрать счет')) return 'build';
  if (catalog.some((item) => covers(item.name, entrepreneurText))) return 'build';
  return 'clarify';
}

export function resolveIntent(entrepreneurText: string, catalog: CatalogRow[], command: OrderCommand | null): IntentName {
  const local = localIntent(entrepreneurText, catalog);
  if (local !== 'clarify') return local;
  if (command && command.intent !== 'clarify') return command.intent;
  return 'clarify';
}

export function selectOrder(
  catalog: CatalogRow[],
  clientText: string,
  entrepreneurText: string,
  commanded: CommandedItem[] = [],
): { matches: CatalogMatch[]; quantities: Map<string, string | null> } {
  const named = commanded.flatMap((item) => {
    const hit = best(catalog.filter((row) => covers(row.name, item.name)), item.name, item.days);
    const source = `${item.name}\n${activeClientText(clientText)}`;
    return hit ? [{ row: hit, days: item.days, source }] : [];
  });
  const chosen = named.length
    ? named
    : fromText(catalog, clientText, entrepreneurText);
  const matches: CatalogMatch[] = [];
  const quantities = new Map<string, string | null>();
  for (const entry of chosen) {
    const match = asMatch(entry.row);
    if (!match) continue;
    matches.push(match);
    const fromDays = entry.days !== null && entry.days !== undefined ? String(entry.days) : null;
    const heard = fromDays ?? durationFor(entry.row, entry.source);
    quantities.set(match.id, heard ?? quantitiesFor([match], entry.source).get(match.id) ?? null);
  }
  return { matches, quantities };
}

function fromText(catalog: CatalogRow[], clientText: string, entrepreneurText: string): { row: CatalogRow; days: number | null; source: string }[] {
  const active = activeClientText(clientText);
  const source = `${entrepreneurText}\n${active}`;
  const days = firstDuration(source);
  const namedByEntrepreneur = bestGroup(
    catalog.filter((row) => covers(row.name, entrepreneurText)),
    source,
    days,
  );
  const pool = namedByEntrepreneur.length
    ? namedByEntrepreneur
    : bestGroup(catalog.filter((row) => covers(row.name, active)), active, days);
  return pool.map((row) => ({ row, days: null, source: namedByEntrepreneur.length ? source : active }));
}

function bestGroup(items: CatalogRow[], text: string, days: number | null): CatalogRow[] {
  if (!items.length) return [];
  const ranked = items.map((item) => ({ item, score: rank(item, text, days) }));
  const top = Math.max(...ranked.map((entry) => entry.score));
  return ranked.filter((entry) => entry.score === top).map((entry) => entry.item);
}

function best(items: CatalogRow[], text: string, days: number | null): CatalogRow | null {
  return bestGroup(items, text, days)[0] ?? null;
}

function activeClientText(text: string): string {
  const folded = fold(text);
  let cut = -1;
  for (const marker of CANCEL) {
    const at = folded.lastIndexOf(marker);
    if (at >= 0) cut = Math.max(cut, at + marker.length);
  }
  return cut < 0 ? text : text.slice(cut);
}

function covers(name: string, text: string): boolean {
  const words = distinctive(name);
  if (!words.length) return false;
  const folded = fold(text);
  const queryWords = tokens(text);
  return words.every((word) => folded.includes(word) || queryWords.some((query) => stemsMatch(word, query)));
}

function distinctive(name: string): string[] {
  return tokens(name).filter((word) => word.length >= 3 && !/^\d+$/.test(word));
}

function rank(item: CatalogRow, text: string, days: number | null): number {
  let score = distinctive(item.name).length;
  const year = /\d{4}/.exec(item.name);
  if (year && fold(text).includes(year[0])) score += 5;
  const range = dayRange(item.name);
  if (range && days !== null) score += days >= range.from && days <= range.to ? 8 : -20;
  return score;
}

function dayRange(name: string): { from: number; to: number } | null {
  const folded = fold(name);
  const between = /(\d+)\s*[–-]\s*(\d+)/.exec(folded);
  if (between) return { from: Number(between[1]), to: Number(between[2]) };
  const from = /от\s*(\d+)/.exec(folded);
  if (from) return { from: Number(from[1]), to: 10_000 };
  return null;
}

function durationFor(item: CatalogRow, text: string): string | null {
  const hits = durations(text);
  if (!hits.length) return null;
  if (hits.length === 1) return hits[0]?.value ?? null;
  const at = fold(text).indexOf(fold(distinctive(item.name)[0] ?? ''));
  let closest: { value: string; distance: number } | null = null;
  for (const hit of hits) {
    const distance = Math.abs(hit.index - Math.max(at, 0));
    if (!closest || distance < closest.distance) closest = { value: hit.value, distance };
  }
  return closest?.value ?? null;
}

function firstDuration(text: string): number | null {
  const hit = durations(text)[0];
  return hit ? Number(hit.value) : null;
}

function durations(text: string): { value: string; index: number }[] {
  const folded = fold(text);
  return [...folded.matchAll(/(\d+)\s*(?:сут\p{L}*|дн\p{L}*|день)/gu)].flatMap((match) => {
    const index = match.index ?? 0;
    return [{ value: match[1] ?? '', index }];
  }).filter((hit) => hit.value !== '');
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

function asMatch(item: CatalogRow): CatalogMatch | null {
  if (item.type !== 'product' && item.type !== 'service') return null;
  if (!['none', '0', '5', '7', '10', '20', '22'].includes(item.vatRate)) return null;
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    type: item.type,
    price: item.price,
    vatRate: item.vatRate as CatalogMatch['vatRate'],
  };
}
