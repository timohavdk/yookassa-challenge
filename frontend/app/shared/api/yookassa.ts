import { z } from 'zod'
import { apiFetch, parseResponse } from './client'

export const YOOKASSA_INSTRUCTION_URL = 'https://yookassa.ru/my/merchant/integration/api-keys'
export const YOOKASSA_QUERY_KEY = ['yookassa'] as const
export const YOOKASSA_CHANGED_EVENT = 'yookassa-changed'
export const YOOKASSA_EVENTS_PATH = '/yookassa/events'
export const YOOKASSA_CONNECTED_MESSAGE = 'ЮKassa подключена'
export const YOOKASSA_DISCONNECTED_MESSAGE = 'ЮKassa отключена'
export const RECEIPTS_NOTICE = 'Магазин отправляет чеки через ЮKassa. В счетах будут обязательны контакт покупателя и ставки НДС.'

export const shopModeSchema = z.enum(['test', 'live'])

export const verifyYooKassaRequestSchema = z.object({
  shopId: z.string().trim().regex(/^\d{1,20}$/, 'Укажите shopId магазина'),
  secretKey: z.string().trim().min(1, 'Укажите секретный ключ').max(256, 'Секретный ключ слишком длинный'),
  mode: shopModeSchema,
})

export const verifyYooKassaResponseSchema = z.object({
  shopId: z.string(),
  shopName: z.string(),
  mode: shopModeSchema,
  receiptsEnabled: z.boolean(),
  receiptsNotice: z.string().nullable(),
})

export const yooKassaViewSchema = z.object({
  status: z.enum(['empty', 'connected', 'disconnected']),
  shopId: z.string().nullable(),
  shopName: z.string(),
  mode: shopModeSchema.nullable(),
  receiptsEnabled: z.boolean(),
  secretKeyMask: z.string(),
})

export const yooKassaChangedEventSchema = z.object({
  status: z.enum(['empty', 'connected', 'disconnected']),
})

export type ShopMode = z.infer<typeof shopModeSchema>
export type VerifyYooKassaRequest = z.infer<typeof verifyYooKassaRequestSchema>
export type VerifyYooKassaResponse = z.infer<typeof verifyYooKassaResponseSchema>
export type YooKassaView = z.infer<typeof yooKassaViewSchema>

export async function fetchYooKassa() {
  return parseResponse(yooKassaViewSchema, await apiFetch<unknown>('/yookassa'))
}

export async function verifyYooKassa(body: VerifyYooKassaRequest) {
  return parseResponse(verifyYooKassaResponseSchema, await apiFetch<unknown>('/yookassa/verify', {
    method: 'POST',
    body,
  }))
}

export async function saveYooKassa(body: VerifyYooKassaRequest) {
  return parseResponse(yooKassaViewSchema, await apiFetch<unknown>('/yookassa', {
    method: 'POST',
    body,
  }))
}
