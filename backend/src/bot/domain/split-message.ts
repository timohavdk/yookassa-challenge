import { TELEGRAM_TEXT_LIMIT } from '../contract';

/**
 * Делит текст на части не длиннее лимита Telegram.
 * Режет по переводу строки, затем по пробелу, если они не дальше середины части.
 */
export function splitMessage(text: string, limit = TELEGRAM_TEXT_LIMIT): string[] {
  const parts: string[] = [];
  let rest = text;
  while (rest.length > limit) {
    const cut = cutPosition(rest, limit);
    const part = rest.slice(0, cut).trimEnd();
    if (part) parts.push(part);
    rest = rest.slice(cut).trimStart();
  }
  if (rest) parts.push(rest);
  return parts;
}

function cutPosition(text: string, limit: number): number {
  const half = Math.floor(limit / 2);
  const lineBreak = text.lastIndexOf('\n', limit);
  if (lineBreak >= half) return lineBreak;
  const space = text.lastIndexOf(' ', limit);
  if (space >= half) return space;
  const code = text.charCodeAt(limit - 1);
  return code >= 0xd800 && code <= 0xdbff ? limit - 1 : limit;
}
