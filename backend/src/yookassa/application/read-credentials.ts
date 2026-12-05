import { ApiException } from '../../common/api.exception';
import {
  MODE_INVALID_CODE,
  MODE_INVALID_MESSAGE,
  SECRET_KEY_INVALID_CODE,
  SECRET_KEY_INVALID_MESSAGE,
  SHOP_ID_INVALID_CODE,
  SHOP_ID_INVALID_MESSAGE,
  SHOP_ID_PATTERN,
  ShopMode,
  VerifyYooKassaRequest,
} from '../contract';

export function readCredentials(body: unknown): VerifyYooKassaRequest {
  const record = body && typeof body === 'object' ? body as Record<string, unknown> : {};
  const shopId = typeof record.shopId === 'string' ? record.shopId.trim() : '';
  const secretKey = typeof record.secretKey === 'string' ? record.secretKey.trim() : '';
  const mode = record.mode;
  if (!SHOP_ID_PATTERN.test(shopId)) {
    throw new ApiException(422, SHOP_ID_INVALID_CODE, SHOP_ID_INVALID_MESSAGE);
  }
  if (!secretKey || secretKey.length > 256 || /\s/.test(secretKey)) {
    throw new ApiException(422, SECRET_KEY_INVALID_CODE, SECRET_KEY_INVALID_MESSAGE);
  }
  if (!isShopMode(mode)) {
    throw new ApiException(422, MODE_INVALID_CODE, MODE_INVALID_MESSAGE);
  }
  return { shopId, secretKey, mode };
}

function isShopMode(value: unknown): value is ShopMode {
  return value === 'test' || value === 'live';
}
