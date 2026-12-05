import { HttpYooKassaApi } from './http-yookassa-api';
import { YooKassaCallFailed, YooKassaShopDisabled, YooKassaUnauthorized } from '../application/yookassa-api';

const SECRET = 'test_SuperSecretKeyValue1234';

describe('клиент ЮKassa', () => {
  it('reads the shop, the mode and fiscalization without leaking the key', async () => {
    let authorization = '';
    const fetchImpl = async (_url: string | URL | Request, init?: RequestInit) => {
      authorization = new Headers(init?.headers).get('authorization') ?? '';
      return json({
        account_id: '123456',
        test: true,
        status: 'enabled',
        name: 'Пекарня Север',
        fiscalization: { enabled: true, provider: 'atol' },
      });
    };
    const profile = await new HttpYooKassaApi('https://api.yookassa.ru/v3', fetchImpl).me('123456', SECRET);
    expect(profile).toEqual({
      shopId: '123456',
      shopName: 'Пекарня Север',
      mode: 'test',
      receiptsEnabled: true,
    });
    expect(authorization.startsWith('Basic ')).toBe(true);
    expect(authorization).not.toContain(SECRET);
    expect(Buffer.from(authorization.slice('Basic '.length), 'base64').toString('utf8')).toBe(`123456:${SECRET}`);
  });

  it('uses account id as the name and the legacy fiscalization flag', async () => {
    const fetchImpl = async () => json({
      account_id: '123456',
      test: false,
      status: 'enabled',
      fiscalization_enabled: false,
    });
    await expect(new HttpYooKassaApi('https://api.yookassa.ru/v3', fetchImpl).me('123456', SECRET)).resolves.toEqual({
      shopId: '123456',
      shopName: 'Магазин 123456',
      mode: 'live',
      receiptsEnabled: false,
    });
  });

  it('treats 401 as an invalid key and hides the key from the error', async () => {
    const fetchImpl = async () => json({ description: SECRET }, 401);
    const error = await rejected(new HttpYooKassaApi('https://api.yookassa.ru/v3', fetchImpl).me('123456', SECRET));
    expect(error).toBeInstanceOf(YooKassaUnauthorized);
    expect(String(error)).not.toContain(SECRET);
  });

  it('reports a disabled shop separately from an outage', async () => {
    const disabled = async () => json({ account_id: '123456', test: true, status: 'disabled' });
    await expect(new HttpYooKassaApi('https://api.yookassa.ru/v3', disabled).me('123456', SECRET))
      .rejects.toBeInstanceOf(YooKassaShopDisabled);
    const down = async () => json({ type: 'error' }, 500);
    await expect(new HttpYooKassaApi('https://api.yookassa.ru/v3', down).me('123456', SECRET))
      .rejects.toBeInstanceOf(YooKassaCallFailed);
  });
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

async function rejected(run: Promise<unknown>) {
  try {
    await run;
    throw new Error('expected rejection');
  } catch (error) {
    if (error instanceof Error && error.message === 'expected rejection') throw error;
    return error;
  }
}
