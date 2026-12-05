import { canonicalPrice } from '../../business/contract';
import { CatalogMatch, PAYMENT_DESCRIPTION_LIMIT } from '../contract';
import { fold } from './search-catalog';

export interface QuoteLine {
  catalogItemId: string | null;
  name: string;
  description: string;
  type: 'product' | 'service';
  quantity: string;
  price: string;
  vatRate: CatalogMatch['vatRate'];
  manual: boolean;
}

export function parseMoney(value: string): number | null {
  const canonical = canonicalPrice(value);
  if (canonical === null) return null;
  const [whole, fraction] = canonical.split('.');
  return Number(whole) * 100 + Number(fraction);
}

export function formatMoney(kopecks: number): string {
  const negative = kopecks < 0;
  const absolute = Math.abs(Math.round(kopecks));
  const text = `${Math.floor(absolute / 100)}.${String(absolute % 100).padStart(2, '0')}`;
  return negative ? `-${text}` : text;
}

/** Число из базы может прийти с лишними нулями. Ввод предпринимателя проверяется строже. */
export function asMoney(value: string): string | null {
  const direct = canonicalPrice(value);
  if (direct) return direct;
  const trimmed = value.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const amount = Number(trimmed);
  if (!Number.isFinite(amount) || amount < 0) return null;
  return amount.toFixed(2);
}

export function parseQuantity(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,3})?$/.test(normalized)) return null;
  const quantity = Number(normalized);
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000) return null;
  return quantity;
}

export function normalizeQuantity(value: string): string | null {
  const quantity = parseQuantity(value);
  if (quantity === null) return null;
  return quantity.toFixed(3).replace(/\.?0+$/, '');
}

export function lineKopecks(price: string, quantity: string): number | null {
  const money = parseMoney(price) ?? (asMoney(price) ? parseMoney(asMoney(price) as string) : null);
  const qty = parseQuantity(quantity);
  if (money === null || qty === null) return null;
  return Math.round(money * qty);
}

export function paymentDescription(lines: { name: string; quantity: string }[]): string {
  const text = lines.map((line) => `${line.name} × ${line.quantity}`).join(', ');
  return text.slice(0, PAYMENT_DESCRIPTION_LIMIT);
}

export function discountHint(description: string): string | null {
  if (!fold(description).includes('скидк')) return null;
  const sentence = description.split(/(?<=[.!?])\s+/).find((part) => fold(part).includes('скидк')) ?? description;
  return `По условиям бизнеса возможна скидка: ${sentence.trim()} Размер скидки укажите в черновике.`;
}

export function isReceiptContact(value: string): boolean {
  const text = value.trim();
  if (!text) return false;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return true;
  const digits = text.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export interface QuotedLine extends QuoteLine {
  amount: string;
}

export function quoteLines(lines: QuoteLine[], discount: string): {
  lines: QuotedLine[];
  subtotal: string;
  amount: string;
  discount: string;
} | null {
  const discountMoney = parseMoney(discount);
  if (discountMoney === null) return null;
  let subtotal = 0;
  const quoted: QuotedLine[] = [];
  for (const line of lines) {
    const amount = lineKopecks(line.price, line.quantity);
    if (amount === null) return null;
    subtotal += amount;
    quoted.push({ ...line, amount: formatMoney(amount) });
  }
  if (discountMoney > subtotal) return null;
  return {
    lines: quoted,
    subtotal: formatMoney(subtotal),
    amount: formatMoney(subtotal - discountMoney),
    discount: formatMoney(discountMoney),
  };
}

/** Количество из текста. Число перед «руб» или ₽ — это цена клиента, её не берём. */
export function quantitiesFor(items: CatalogMatch[], query: string): Map<string, string | null> {
  const folded = fold(query);
  const hits: { value: string; index: number }[] = [];
  const pattern = /\d+(?:[.,]\d+)?/g;
  for (const match of folded.matchAll(pattern)) {
    const after = folded.slice(match.index + match[0].length, match.index + match[0].length + 8);
    if (/^\s*(₽|руб)/.test(after)) continue;
    const quantity = normalizeQuantity(match[0]);
    if (quantity) hits.push({ value: quantity, index: match.index });
  }

  const pairs: { itemId: string; hitIndex: number; distance: number; value: string }[] = [];
  for (const item of items) {
    const at = locate(folded, item);
    if (at < 0) continue;
    hits.forEach((hit, hitIndex) => {
      const distance = Math.min(Math.abs(hit.index - at), Math.abs(hit.index - (at + fold(item.name).length)));
      if (distance <= 40) pairs.push({ itemId: item.id, hitIndex, distance, value: hit.value });
    });
  }
  pairs.sort((left, right) => left.distance - right.distance || left.hitIndex - right.hitIndex);
  const result = new Map<string, string | null>(items.map((item) => [item.id, null]));
  const usedHits = new Set<number>();
  const usedItems = new Set<string>();
  for (const pair of pairs) {
    if (usedHits.has(pair.hitIndex) || usedItems.has(pair.itemId)) continue;
    result.set(pair.itemId, pair.value);
    usedHits.add(pair.hitIndex);
    usedItems.add(pair.itemId);
  }
  const only = items[0];
  if (items.length === 1 && hits.length === 1 && only && !result.get(only.id)) {
    result.set(only.id, hits[0]?.value ?? null);
  }
  return result;
}

function locate(foldedQuery: string, item: CatalogMatch): number {
  const name = fold(item.name);
  const direct = name.length >= 3 ? foldedQuery.indexOf(name) : -1;
  if (direct >= 0) return direct;
  const words = tokensOfName(item.name);
  for (const word of words) {
    const stem = word.length >= 4 ? word.slice(0, 4) : word;
    const found = foldedQuery.indexOf(stem);
    if (found >= 0) return found;
  }
  return -1;
}

function tokensOfName(name: string): string[] {
  return (fold(name).match(/[0-9a-zа-я]+/g) ?? []).filter((word) => word.length >= 4);
}
