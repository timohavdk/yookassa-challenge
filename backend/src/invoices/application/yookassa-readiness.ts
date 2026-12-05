/**
 * Подключение магазина — use-case 3.
 * Выставление счёта ждёт connected: true.
 * Реализация ходит в ЮKassa с сохранённым ключом и при 401 отключает магазин.
 */

export interface YooKassaState {
  connected: boolean;
  receiptsEnabled: boolean;
}

export interface YooKassaReadiness {
  forBusiness(businessId: string): Promise<YooKassaState>;
}

export const YOOKASSA_READINESS = Symbol('YOOKASSA_READINESS');
