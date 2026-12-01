import type { SessionUser } from './types'
import { apiFetch } from './client'

export function registerAccount(body: {
  email: string
  password: string
  passwordConfirmation: string
}) {
  return apiFetch<{ email: string }>('/auth/register', { method: 'POST', body })
}

export function resendVerification(body: { email: string }) {
  return apiFetch<{ ok: true }>('/auth/verify-email/resend', { method: 'POST', body })
}

export function verifyEmail(body: { token: string }) {
  return apiFetch<SessionUser>('/auth/verify-email', { method: 'POST', body })
}

export function login(body: { email: string, password: string }) {
  return apiFetch<SessionUser>('/auth/login', { method: 'POST', body })
}

export function requestPasswordReset(body: { email: string }) {
  return apiFetch<unknown>('/auth/password-reset', { method: 'POST', body })
}

export function confirmPasswordReset(body: {
  token: string
  password: string
  passwordConfirmation: string
}) {
  return apiFetch<unknown>('/auth/password-reset/confirm', { method: 'POST', body })
}

export function logout() {
  return apiFetch<unknown>('/auth/logout', { method: 'POST' })
}

export function fetchMe() {
  return apiFetch<SessionUser>('/auth/me')
}
