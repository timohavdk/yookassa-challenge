import { ShopMode } from '../contract';

/** Профиль магазина из GET /me. Секрет сюда не входит. */
export interface ShopProfile {
  shopId: string;
  shopName: string;
  mode: ShopMode;
  receiptsEnabled: boolean;
}

export interface YooKassaApi {
  me(shopId: string, secretKey: string): Promise<ShopProfile>;
}

export class YooKassaUnauthorized extends Error {
  constructor() {
    super('yookassa unauthorized');
    this.name = 'YooKassaUnauthorized';
  }
}

export class YooKassaShopDisabled extends Error {
  constructor() {
    super('yookassa shop disabled');
    this.name = 'YooKassaShopDisabled';
  }
}

/** Сбой сети или ответ ЮKassa без годного профиля. Текст ошибки не содержит ключ. */
export class YooKassaCallFailed extends Error {
  constructor() {
    super('yookassa call failed');
    this.name = 'YooKassaCallFailed';
  }
}

export const YOOKASSA_API = Symbol('YOOKASSA_API');
