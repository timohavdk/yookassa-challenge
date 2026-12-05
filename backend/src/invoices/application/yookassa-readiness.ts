/**
 * Подключение ЮKassa — use-case 3.
 * Панель агента и выставление счёта ждут сохранённый статус connected.
 * Живой вызов MCP сюда не входит: его делает вызов инструмента.
 * Отказ авторизации на этом вызове ставит статус disconnected.
 */

export interface YooKassaState {
  connected: boolean;
  receiptsEnabled: boolean;
}

export interface YooKassaReadiness {
  forBusiness(businessId: string): Promise<YooKassaState>;
}

export const YOOKASSA_READINESS = Symbol('YOOKASSA_READINESS');
