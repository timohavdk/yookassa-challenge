import { SecretBox } from './secret-box';

describe('SecretBox', () => {
  const key = Buffer.alloc(32, 4);

  it('round-trips a token and rejects a tampered payload', () => {
    const box = new SecretBox(key);
    const sealed = box.seal('123456789:secret');
    expect(sealed).not.toContain('secret');
    expect(box.open(sealed)).toBe('123456789:secret');

    const other = new SecretBox(Buffer.alloc(32, 5));
    expect(() => other.open(sealed)).toThrow();

    const parts = sealed.split('.');
    parts[3] = Buffer.from('tampered').toString('base64url');
    expect(() => box.open(parts.join('.'))).toThrow();
  });

  it('refuses a key that is not 32 bytes', () => {
    expect(() => new SecretBox(Buffer.alloc(16))).toThrow(/32 bytes/);
  });
});
