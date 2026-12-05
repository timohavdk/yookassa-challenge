import { randomUUID } from 'crypto';
import { ApiException } from '../../common/api.exception';
import { SecretBox } from '../../bot/domain/secret-box';
import {
  INVALID_KEY_CODE,
  INVALID_KEY_MESSAGE,
  MODE_CHANGE_CODE,
  MODE_CHANGE_MESSAGE,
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
import { StoredYooKassaShop } from './yookassa-repository';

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

/** Один магазин на аккаунт. Другой shopId или другой режим не записываются. */
export function assertSameShop(existing: StoredYooKassaShop, profile: ShopProfile): void {
  if (existing.shopId !== profile.shopId) {
    throw new ApiException(409, SHOP_CHANGE_CODE, SHOP_CHANGE_MESSAGE);
  }
  if (existing.mode !== profile.mode) {
    throw new ApiException(409, MODE_CHANGE_CODE, MODE_CHANGE_MESSAGE);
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
