/**
 * Подключение магазина — use-case 3. Пока его нет, порт отвечает «не подключено».
 * Выставление счёта ждёт connected: true. Сетевого вызова в ЮKassa здесь нет.
 */

export interface YooKassaState {
  connected: boolean;
  receiptsEnabled: boolean;
}

export interface YooKassaReadiness {
  forBusiness(businessId: string): Promise<YooKassaState>;
}

export const YOOKASSA_READINESS = Symbol('YOOKASSA_READINESS');
