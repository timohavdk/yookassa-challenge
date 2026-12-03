import { EMBEDDING_DIMENSIONS, embedText } from './embed-text';

describe('embedText', () => {
  it('is a deterministic local vector and does not need an API key', () => {
    const first = embedText('Пекарня Север торт медовик');
    const second = embedText('Пекарня Север торт медовик');
    expect(first).toEqual(second);
    expect(first).toHaveLength(EMBEDDING_DIMENSIONS);
    expect(first.every((value) => Number.isFinite(value))).toBe(true);
    expect(embedText('')).toEqual(Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0));
    expect(embedText('доставка')).not.toEqual(first);
  });
});
