import type { z } from 'zod'
import type { ApiErrorBody } from './types'

export const API_BASE = 'http://localhost:3001'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly retryAfterSeconds?: number
  readonly templateUrl?: string
  readonly instructionUrl?: string
  readonly connectPath?: string
  readonly details: Record<string, unknown>

  constructor(status: number, body: ApiErrorBody) {
    super(body.message)
    this.name = 'ApiError'
    this.status = status
    this.code = body.code
    this.retryAfterSeconds = body.retryAfterSeconds
    this.templateUrl = body.templateUrl
    this.instructionUrl = body.instructionUrl
    this.connectPath = body.connectPath
    this.details = body.details ?? {}
  }
}

interface RequestOptions {
  method?: string
  body?: unknown
  formData?: FormData
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function readErrorBody(payload: unknown): ApiErrorBody {
  const record = isRecord(payload)
    ? payload
    : {}
  const retryAfterSeconds = typeof record.retryAfterSeconds === 'number'
    ? record.retryAfterSeconds
    : undefined

  return {
    code: typeof record.code === 'string'
      ? record.code
      : 'unknown',
    message: typeof record.message === 'string'
      ? record.message
      : 'Ошибка запроса',
    retryAfterSeconds,
    templateUrl: typeof record.templateUrl === 'string'
      ? record.templateUrl
      : undefined,
    instructionUrl: typeof record.instructionUrl === 'string'
      ? record.instructionUrl
      : undefined,
    connectPath: typeof record.connectPath === 'string'
      ? record.connectPath
      : undefined,
    details: record,
  }
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? 'GET',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(options.body !== undefined && !options.formData
          ? { 'Content-Type': 'application/json' }
          : {}),
      },
      body: options.formData
        ?? (options.body !== undefined
          ? JSON.stringify(options.body)
          : undefined),
    })
  }
  catch {
    throw new ApiError(0, { code: 'network', message: 'Нет связи с сервером' })
  }

  const text = await response.text()
  let payload: unknown = null
  if (text) {
    try {
      payload = JSON.parse(text)
    }
    catch {
      payload = null
    }
  }

  if (!response.ok) {
    const body = readErrorBody(payload)
    const retryHeader = Number(response.headers.get('Retry-After'))
    if (body.retryAfterSeconds === undefined && Number.isFinite(retryHeader)) {
      body.retryAfterSeconds = retryHeader
    }
    throw new ApiError(response.status, body)
  }

  return payload as T
}

export function parseResponse<T>(schema: z.ZodType<T>, payload: unknown): T {
  const parsed = schema.safeParse(payload)
  if (!parsed.success) {
    throw new ApiError(500, { code: 'invalid_response', message: 'Некорректный ответ сервера' })
  }
  return parsed.data
}
