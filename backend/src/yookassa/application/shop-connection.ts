import { randomUUID } from 'crypto';
import { SecretBox } from '../../bot/domain/secret-box';
import { ApiException } from '../../common/api.exception';
import {
  INVALID_KEY_CODE,
  INVALID_KEY_MESSAGE,
  MODE_MISMATCH_CODE,
  MODE_MISMATCH_MESSAGE,
  SHOP_CHANGE_CODE,
  SHOP_CHANGE_MESSAGE,
  SHOP_DISABLED_CODE,
  SHOP_DISABLED_MESSAGE,
  YOOKASSA_INSTRUCTION_URL,
  YOOKASSA_UNAVAILABLE_CODE,
  YOOKASSA_UNAVAILABLE_MESSAGE,
  VerifyYooKassaRequest,
  maskSecretKey,
} from '../contract';
import {
  ShopProfile,
  YooKassaApi,
  YooKassaCallFailed,
  YooKassaShopDisabled,
  YooKassaUnauthorized,
} from './yookassa-api';
import { YooKassaEvents } from './yookassa-events';
import { StoredYooKassaShop, YooKassaRepository } from './yookassa-repository';

export async function loadProfile(api: YooKassaApi, input: VerifyYooKassaRequest): Promise<ShopProfile> {
  let profile: ShopProfile;
  try {
    profile = await api.me(input.shopId, input.secretKey);
  } catch (error) {
    if (error instanceof YooKassaUnauthorized) {
      throw new ApiException(422, INVALID_KEY_CODE, INVALID_KEY_MESSAGE, {
        instructionUrl: YOOKASSA_INSTRUCTION_URL,
      });
    }
    if (error instanceof YooKassaShopDisabled) {
      throw new ApiException(422, SHOP_DISABLED_CODE, SHOP_DISABLED_MESSAGE, {
        instructionUrl: YOOKASSA_INSTRUCTION_URL,
      });
    }
    if (error instanceof YooKassaCallFailed) {
      throw new ApiException(502, YOOKASSA_UNAVAILABLE_CODE, YOOKASSA_UNAVAILABLE_MESSAGE);
    }
    throw error;
  }
  if (profile.shopId !== input.shopId) {
    throw new ApiException(422, INVALID_KEY_CODE, INVALID_KEY_MESSAGE, {
      instructionUrl: YOOKASSA_INSTRUCTION_URL,
    });
  }
  if (profile.mode !== input.mode) {
    throw new ApiException(422, MODE_MISMATCH_CODE, MODE_MISMATCH_MESSAGE, {
      instructionUrl: YOOKASSA_INSTRUCTION_URL,
    });
  }
  return profile;
}

/** Другой shopId не записывается: в MVP магазин один и его нельзя сменить. */
export function assertSameShop(existing: StoredYooKassaShop, profile: ShopProfile): void {
  if (existing.shopId !== profile.shopId) {
    throw new ApiException(409, SHOP_CHANGE_CODE, SHOP_CHANGE_MESSAGE);
  }
}

export function connectedShop(
  existing: StoredYooKassaShop | null,
  businessId: string,
  secretKey: string,
  profile: ShopProfile,
  secrets: SecretBox,
): StoredYooKassaShop {
  return {
    id: existing?.id ?? randomUUID(),
    businessId,
    shopId: profile.shopId,
    shopName: profile.shopName,
    mode: profile.mode,
    secretCiphertext: secrets.seal(secretKey),
    secretMask: maskSecretKey(secretKey),
    receiptsEnabled: profile.receiptsEnabled,
    status: 'connected',
    connectedAt: new Date(),
    disconnectedAt: null,
  };
}

/** Общая запись проверенного магазина для проверки повторного ключа и для «Сохранить». */
export async function storeConnectedShop(
  shops: YooKassaRepository,
  secrets: SecretBox,
  events: YooKassaEvents,
  businessId: string,
  secretKey: string,
  profile: ShopProfile,
  existing: StoredYooKassaShop | null,
): Promise<StoredYooKassaShop> {
  if (existing) assertSameShop(existing, profile);
  const saved = connectedShop(existing, businessId, secretKey, profile, secrets);
  await shops.save(saved);
  events.publish(businessId, { status: 'connected' });
  return saved;
}
