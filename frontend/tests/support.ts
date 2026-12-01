import type { Page, Route } from '@playwright/test'

export interface OnboardingStepMock {
  id: 'context' | 'bot' | 'yookassa'
  done: boolean
}

export interface ApiMock {
  authorized: boolean
  onboardingCompleted: boolean
  loginStatus: number
  registerCalls: number
  resetEmails: string[]
  resendEmails: string[]
  verifyStatus: number
  resetConfirmStatus: number
  onboardingSteps: OnboardingStepMock[]
}

export function createApiMock(): ApiMock {
  return {
    authorized: false,
    onboardingCompleted: false,
    loginStatus: 401,
    registerCalls: 0,
    resetEmails: [],
    resendEmails: [],
    verifyStatus: 410,
    resetConfirmStatus: 410,
    onboardingSteps: [
      { id: 'context', done: false },
      { id: 'bot', done: false },
      { id: 'yookassa', done: false },
    ],
  }
}

function sessionUser(mock: ApiMock) {
  return {
    email: 'owner@shop.ru',
    onboardingCompleted: mock.onboardingCompleted,
  }
}

async function fulfill(route: Route, status: number, body: unknown) {
  const origin = route.request().headers().origin ?? 'http://127.0.0.1:3000'
  await route.fulfill({
    status,
    contentType: 'application/json',
    headers: {
      'access-control-allow-origin': origin,
      'access-control-allow-credentials': 'true',
    },
    body: JSON.stringify(body),
  })
}

export async function installApi(page: Page, mock: ApiMock) {
  await page.route('http://localhost:3001/**', async (route) => {
    const request = route.request()
    const origin = request.headers().origin ?? 'http://127.0.0.1:3000'

    if (request.method() === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': origin,
          'access-control-allow-credentials': 'true',
          'access-control-allow-methods': 'GET,POST,OPTIONS',
          'access-control-allow-headers': 'content-type,accept',
        },
      })
      return
    }

    const path = new URL(request.url()).pathname
    const method = request.method()
    let body: Record<string, unknown> = {}
    const raw = request.postData()
    if (raw) {
      try {
        body = JSON.parse(raw) as Record<string, unknown>
      }
      catch {
        body = {}
      }
    }

    if (method === 'GET' && path === '/auth/me') {
      if (!mock.authorized) {
        await fulfill(route, 401, { code: 'unauthorized', message: 'Нет сессии' })
        return
      }
      await fulfill(route, 200, sessionUser(mock))
      return
    }

    if (method === 'POST' && path === '/auth/register') {
      mock.registerCalls += 1
      await fulfill(route, 201, {
        email: String(body.email ?? 'owner@shop.ru'),
      })
      return
    }

    if (method === 'POST' && path === '/auth/login') {
      if (mock.loginStatus !== 200) {
        await fulfill(route, mock.loginStatus, {
          code: 'invalid_credentials',
          message: 'wrong',
        })
        return
      }
      mock.authorized = true
      await fulfill(route, 200, sessionUser(mock))
      return
    }

    if (method === 'POST' && path === '/auth/logout') {
      mock.authorized = false
      await fulfill(route, 200, { ok: true })
      return
    }

    if (method === 'POST' && path === '/auth/password-reset') {
      mock.resetEmails.push(String(body.email ?? ''))
      await fulfill(route, 200, { ok: true })
      return
    }

    if (method === 'POST' && path === '/auth/password-reset/confirm') {
      if (mock.resetConfirmStatus === 200) {
        mock.authorized = true
        await fulfill(route, 200, { ok: true })
        return
      }
      await fulfill(route, 410, { code: 'token_invalid', message: 'expired' })
      return
    }

    if (method === 'POST' && path === '/auth/verify-email') {
      if (mock.verifyStatus === 200) {
        mock.authorized = true
        await fulfill(route, 200, sessionUser(mock))
        return
      }
      await fulfill(route, 410, { code: 'token_invalid', message: 'expired' })
      return
    }

    if (method === 'POST' && path === '/auth/verify-email/resend') {
      mock.resendEmails.push(String(body.email ?? ''))
      await fulfill(route, 200, { ok: true })
      return
    }

    if (method === 'GET' && path === '/onboarding/status') {
      await fulfill(route, 200, {
        completed: false,
        steps: mock.onboardingSteps,
      })
      return
    }

    await fulfill(route, 404, { code: 'not_found', message: path })
  })
}
