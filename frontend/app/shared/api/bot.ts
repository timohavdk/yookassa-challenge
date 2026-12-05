import { z } from 'zod'
import { apiFetch, parseResponse } from './client'

export const BOTFATHER_URL = 'https://t.me/BotFather'
export const BOT_QUERY_KEY = ['telegram-bot'] as const

export const verifyBotRequestSchema = z.object({
  token: z.string().trim().min(1, 'Вставьте токен бота'),
})

export const connectBotRequestSchema = z.object({
  token: z.string().trim().min(1, 'Вставьте токен бота'),
  greeting: z.string().trim().min(1, 'Напишите приветствие').max(4096, 'Приветствие длиннее 4096 символов'),
})

export const verifyBotResponseSchema = z.object({
  telegramBotId: z.string(),
  name: z.string(),
  username: z.string(),
  link: z.string(),
})

export const botViewSchema = z.object({
  status: z.enum(['empty', 'connected', 'disconnected']),
  telegramBotId: z.string().nullable(),
  name: z.string(),
  username: z.string(),
  link: z.string(),
  greeting: z.string(),
  tokenMask: z.string(),
})

export type VerifyBotRequest = z.infer<typeof verifyBotRequestSchema>
export type ConnectBotRequest = z.infer<typeof connectBotRequestSchema>
export type VerifyBotResponse = z.infer<typeof verifyBotResponseSchema>
export type BotView = z.infer<typeof botViewSchema>

export async function fetchBot() {
  return parseResponse(botViewSchema, await apiFetch<unknown>('/bot'))
}

export async function verifyBot(body: VerifyBotRequest) {
  return parseResponse(verifyBotResponseSchema, await apiFetch<unknown>('/bot/verify', {
    method: 'POST',
    body,
  }))
}

export async function connectBot(body: ConnectBotRequest) {
  return parseResponse(botViewSchema, await apiFetch<unknown>('/bot', {
    method: 'POST',
    body,
  }))
}

export async function disconnectBot() {
  return parseResponse(botViewSchema, await apiFetch<unknown>('/bot', { method: 'DELETE' }))
}
