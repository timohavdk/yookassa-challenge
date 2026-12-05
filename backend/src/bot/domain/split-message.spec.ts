import { TELEGRAM_TEXT_LIMIT } from '../contract';
import { splitMessage } from './split-message';

describe('splitMessage', () => {
  it('keeps a message within the limit whole', () => {
    expect(splitMessage('Здравствуйте')).toEqual(['Здравствуйте']);
    expect(splitMessage('я'.repeat(TELEGRAM_TEXT_LIMIT))).toEqual(['я'.repeat(TELEGRAM_TEXT_LIMIT)]);
  });

  it('splits on spaces and keeps every part within the limit', () => {
    const text = 'слово '.repeat(1500).trim();
    const parts = splitMessage(text);
    expect(parts).toHaveLength(3);
    for (const part of parts) expect(part.length).toBeLessThanOrEqual(TELEGRAM_TEXT_LIMIT);
    expect(parts.join(' ')).toBe(text);
  });

  it('prefers a line break to a space', () => {
    const text = `${'а'.repeat(3000)}\n${'б'.repeat(999)} ${'в'.repeat(1000)}`;
    expect(splitMessage(text)).toEqual(['а'.repeat(3000), `${'б'.repeat(999)} ${'в'.repeat(1000)}`]);
  });

  it('cuts a text without spaces exactly at the limit', () => {
    const text = 'a'.repeat(TELEGRAM_TEXT_LIMIT * 2 + 10);
    expect(splitMessage(text).map((part) => part.length)).toEqual([TELEGRAM_TEXT_LIMIT, TELEGRAM_TEXT_LIMIT, 10]);
  });

  it('does not break an emoji in half', () => {
    const text = `${'a'.repeat(TELEGRAM_TEXT_LIMIT - 1)}😀b`;
    expect(splitMessage(text)).toEqual(['a'.repeat(TELEGRAM_TEXT_LIMIT - 1), '😀b']);
  });
});
