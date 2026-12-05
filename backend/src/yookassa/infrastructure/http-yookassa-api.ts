import { ShopProfile, YooKassaApi, YooKassaCallFailed, YooKassaShopDisabled, YooKassaUnauthorized } from '../application/yookassa-api';
import { ShopMode } from '../contract';

const YOOKASSA_TIMEOUT_MS = 10_000;

interface FiscalizationBody {
  enabled?: unknown;
}

/** Клиент ЮKassa API. Секретный ключ не попадает в текст ошибок. */
export class HttpYooKassaApi implements YooKassaApi {
  constructor(
    private readonly baseUrl: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async me(shopId: string, secretKey: string): Promise<ShopProfile> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}/me`, {
        method: 'GET',
        headers: { Authorization: basicAuth(shopId, secretKey) },
        redirect: 'manual',
        signal: AbortSignal.timeout(YOOKASSA_TIMEOUT_MS),
      });
    } catch {
      throw new YooKassaCallFailed();
    }
    if (response.status === 401 || response.status === 403) throw new YooKassaUnauthorized();
    if (!response.ok) throw new YooKassaCallFailed();
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new YooKassaCallFailed();
    }
    return readProfile(payload);
  }
}

function basicAuth(shopId: string, secretKey: string): string {
  return `Basic ${Buffer.from(`${shopId}:${secretKey}`).toString('base64')}`;
}

function readProfile(payload: unknown): ShopProfile {
  if (!payload || typeof payload !== 'object') throw new YooKassaCallFailed();
  const body = payload as Record<string, unknown>;
  if (typeof body.account_id !== 'string' || !body.account_id) throw new YooKassaCallFailed();
  if (typeof body.test !== 'boolean') throw new YooKassaCallFailed();
  if (body.status !== 'enabled') throw new YooKassaShopDisabled();
  const mode: ShopMode = body.test ? 'test' : 'live';
  const name = typeof body.name === 'string' && body.name.trim()
    ? body.name.trim()
    : `Магазин ${body.account_id}`;
  return {
    shopId: body.account_id,
    shopName: name,
    mode,
    receiptsEnabled: receiptsEnabled(body),
  };
}

function receiptsEnabled(body: Record<string, unknown>): boolean {
  const fiscal = body.fiscalization;
  if (fiscal && typeof fiscal === 'object' && 'enabled' in fiscal) {
    return (fiscal as FiscalizationBody).enabled === true;
  }
  return body.fiscalization_enabled === true;
}
