/**
 * Контракт use-case «Подключение ЮKassa».
 * Зеркало запроса и ответа: frontend/app/shared/api/yookassa.ts и agent/contract.py.
 *
 * Секретный ключ в ответах не возвращается — только маска.
 * Подключение не меняет настройки магазина в ЮKassa, в том числе HTTP-уведомления.
 */

export const YOOKASSA_INSTRUCTION_URL = 'https://yookassa.ru/my/merchant/integration/api-keys';

export const SHOP_MODES = ['test', 'live'] as const;
export type ShopMode = (typeof SHOP_MODES)[number];

export const YOOKASSA_CONNECTION_STATUSES = ['empty', 'connected', 'disconnected'] as const;
export type YooKassaConnectionStatus = (typeof YOOKASSA_CONNECTION_STATUSES)[number];

export const SHOP_ID_PATTERN = /^\d{1,20}$/;

export const INVALID_KEY_CODE = 'invalid_key';
export const INVALID_KEY_MESSAGE = 'Секретный ключ недействителен';
export const SHOP_ID_INVALID_CODE = 'invalid_shop_id';
export const SHOP_ID_INVALID_MESSAGE = 'Укажите shopId магазина';
export const SECRET_KEY_INVALID_CODE = 'invalid_secret_key';
export const SECRET_KEY_INVALID_MESSAGE = 'Укажите секретный ключ';
export const MODE_INVALID_CODE = 'invalid_mode';
export const MODE_INVALID_MESSAGE = 'Выберите тестовый или боевой магазин';
export const MODE_MISMATCH_CODE = 'mode_mismatch';
export const MODE_MISMATCH_MESSAGE = 'Режим не совпадает с магазином ЮKassa';
export const SHOP_CHANGE_CODE = 'shop_change_forbidden';
export const SHOP_CHANGE_MESSAGE = 'Сменить магазин нельзя';
export const MODE_CHANGE_CODE = 'mode_change_forbidden';
export const MODE_CHANGE_MESSAGE = 'Переключить тестовый и боевой режим нельзя';
export const SHOP_DISABLED_CODE = 'shop_disabled';
export const SHOP_DISABLED_MESSAGE = 'Магазин ЮKassa отключён';
export const YOOKASSA_UNAVAILABLE_CODE = 'yookassa_unavailable';
export const YOOKASSA_UNAVAILABLE_MESSAGE = 'ЮKassa не ответила';
export const YOOKASSA_CONNECTED_MESSAGE = 'ЮKassa подключена';
export const YOOKASSA_DISCONNECTED_MESSAGE = 'ЮKassa отключена';
export const RECEIPTS_NOTICE = 'Магазин отправляет чеки через ЮKassa. В счетах будут обязательны контакт покупателя и ставки НДС.';

export const YOOKASSA_CHANGED_EVENT = 'yookassa-changed';
export const YOOKASSA_EVENTS_PATH = '/yookassa/events';

export interface VerifyYooKassaRequest {
  shopId: string;
  secretKey: string;
  mode: ShopMode;
}

export interface VerifyYooKassaResponse {
  shopId: string;
  shopName: string;
  mode: ShopMode;
  receiptsEnabled: boolean;
  receiptsNotice: string | null;
}

export interface YooKassaView {
  status: YooKassaConnectionStatus;
  shopId: string | null;
  shopName: string;
  mode: ShopMode | null;
  receiptsEnabled: boolean;
  secretKeyMask: string;
}

export interface YooKassaChangedEvent {
  status: YooKassaConnectionStatus;
}

export function emptyYooKassaView(): YooKassaView {
  return {
    status: 'empty',
    shopId: null,
    shopName: '',
    mode: null,
    receiptsEnabled: false,
    secretKeyMask: '',
  };
}

export function receiptsNotice(enabled: boolean): string | null {
  return enabled ? RECEIPTS_NOTICE : null;
}

/** Маска оставляет края ключа и скрывает середину. Короткий ключ скрывается целиком. */
export function maskSecretKey(secret: string): string {
  if (secret.length <= 8) return '****';
  return `${secret.slice(0, 4)}****${secret.slice(-4)}`;
}
