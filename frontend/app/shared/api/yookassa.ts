import { z } from 'zod'
import { apiFetch, parseResponse } from './client'

export const YOOKASSA_INSTRUCTION_URL = 'https://yookassa.ru/developers/payment-acceptance/integration-scenarios/mcp-server/quick-start'
export const YOOKASSA_QUERY_KEY = ['yookassa'] as const
export const YOOKASSA_CHANGED_EVENT = 'yookassa-changed'
export const YOOKASSA_EVENTS_PATH = '/yookassa/events'
export const YOOKASSA_CONNECTED_MESSAGE = 'ЮKassa подключена'
export const YOOKASSA_DISCONNECTED_MESSAGE = 'ЮKassa отключена'

export const verifyYooKassaRequestSchema = z.object({
  mcpToken: z.string().trim().min(1, 'Укажите токен MCP').max(2048, 'Токен MCP слишком длинный'),
})

export const verifyYooKassaResponseSchema = z.object({
  tokenMask: z.string(),
  tools: z.array(z.string()),
})

export const yooKassaViewSchema = z.object({
  status: z.enum(['empty', 'connected', 'disconnected']),
  tokenMask: z.string(),
})

export const yooKassaChangedEventSchema = z.object({
  status: z.enum(['empty', 'connected', 'disconnected']),
})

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
