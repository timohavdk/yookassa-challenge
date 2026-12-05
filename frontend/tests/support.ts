import type { Page, Route } from '@playwright/test'

export interface OnboardingStepMock {
  id: 'context' | 'bot' | 'yookassa'
  done: boolean
}

export interface PreviewRowMock {
  line: number
  name: string
  description: string
  type: string
  price: string
  vatRate: string
  errors: string[]
}

export interface MessageMock {
  id: string
  direction: 'in' | 'out'
  text: string
  media: 'photo' | 'voice' | 'file' | 'sticker' | 'other' | null
  status: 'received' | 'sending' | 'delivered' | 'failed'
  failure: 'blocked' | 'unavailable' | null
  createdAt: string
}

export interface InvoiceMock {
  id: string
  description: string
  amount: string
  status: 'draft' | 'pending' | 'paid' | 'canceled' | 'replaced' | 'partially_refunded' | 'refunded'
  createdAt: string
}

export interface DialogMock {
  id: string
  clientName: string
  clientUsername: string
  unreadCount: number
  lastMessageAt: string
  messages: MessageMock[]
  invoices: InvoiceMock[]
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
  contextStatus: 'empty' | 'indexing' | 'ready'
  previewStatus: number
  previewRows: PreviewRowMock[]
  previewCalls: number
  saveCalls: number
  lastSave: Record<string, unknown> | null
  sseCalls: number
  sseGate: Promise<void>
  botStatus: 'empty' | 'connected' | 'disconnected'
  botVerifyStatus: number
  botVerifyCode: string
  botConnectStatus: number
  verifyCalls: number
  connectCalls: number
  disconnectCalls: number
  lastConnect: Record<string, unknown> | null
  lastToken: string
  botGreeting: string
  dialogs: DialogMock[]
  readCalls: string[]
  sentMessages: { dialogId: string, text: string }[]
  replyFailure: 'blocked' | 'unavailable' | null
  dialogEvents: { dialogId: string }[]
  dialogEventsGate: Promise<void>
  dialogEventsCalls: number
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
    contextStatus: 'empty',
    previewStatus: 200,
    previewRows: [],
    previewCalls: 0,
    saveCalls: 0,
    lastSave: null,
    sseCalls: 0,
    sseGate: Promise.resolve(),
    botStatus: 'empty',
    botVerifyStatus: 200,
    botVerifyCode: 'bot_taken',
    botConnectStatus: 200,
    verifyCalls: 0,
    connectCalls: 0,
    disconnectCalls: 0,
    lastConnect: null,
    lastToken: '',
    botGreeting: '',
    dialogs: [],
    readCalls: [],
    sentMessages: [],
    replyFailure: null,
    dialogEvents: [],
    dialogEventsGate: Promise.resolve(),
    dialogEventsCalls: 0,
  }
}

export function dialogMock(
  id: string,
  clientName: string,
  lastMessageAt: string,
  messages: Partial<MessageMock>[],
  extra: Partial<DialogMock> = {},
): DialogMock {
  return {
    id,
    clientName,
    clientUsername: id.replace(/^d-/, ''),
    unreadCount: 0,
    lastMessageAt,
    messages: messages.map((message, index) => ({
      id: `${id}-m${index + 1}`,
      direction: 'in',
      text: '',
      media: null,
      status: message.direction === 'out'
        ? 'delivered'
        : 'received',
      failure: null,
      createdAt: lastMessageAt,
      ...message,
    })),
    invoices: [],
    ...extra,
  }
}

function dialogSummary(dialog: DialogMock) {
  return {
    id: dialog.id,
    clientName: dialog.clientName,
    clientUsername: dialog.clientUsername,
    lastMessage: dialog.messages.at(-1) ?? null,
    lastMessageAt: dialog.lastMessageAt,
    unreadCount: dialog.unreadCount,
  }
}

function sessionUser(mock: ApiMock) {
  return {
    email: 'owner@shop.ru',
    onboardingCompleted: mock.onboardingCompleted,
  }
}

function botPayload(mock: ApiMock) {
  if (mock.botStatus === 'empty') {
    return {
      status: 'empty',
      telegramBotId: null,
      name: '',
      username: '',
      link: '',
      greeting: '',
      tokenMask: '',
    }
  }
  return {
    status: mock.botStatus,
    telegramBotId: '9001',
    name: 'Север',
    username: 'sever_bot',
    link: 'https://t.me/sever_bot',
    greeting: mock.botGreeting,
    tokenMask: mock.botStatus === 'connected'
      ? '9001:AA****wxyz'
      : '',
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
          'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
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

    if (method === 'GET' && path === '/business/context/events') {
      mock.sseCalls += 1
      await mock.sseGate
      await route.fulfill({
        status: 200,
        headers: {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache',
          'access-control-allow-origin': origin,
          'access-control-allow-credentials': 'true',
        },
        body: `event: context-ready\ndata: ${JSON.stringify({ status: 'ready', version: 1 })}\n\n`,
      })
      return
    }

    if (method === 'GET' && path === '/business/context') {
      const saved = mock.lastSave
      await fulfill(route, 200, {
        status: mock.contextStatus,
        version: saved ? 1 : null,
        readyVersion: mock.contextStatus === 'ready'
          ? 1
          : null,
        name: typeof saved?.name === 'string'
          ? saved.name
          : '',
        description: typeof saved?.description === 'string'
          ? saved.description
          : '',
        catalog: Array.isArray(saved?.catalog)
          ? saved.catalog
          : [],
      })
      return
    }

    if (method === 'PUT' && path === '/business/context') {
      mock.saveCalls += 1
      mock.lastSave = body
      mock.contextStatus = 'indexing'
      await fulfill(route, 202, { status: 'indexing', version: mock.saveCalls })
      return
    }

    if (method === 'POST' && path === '/catalog/import/preview') {
      mock.previewCalls += 1
      if (mock.previewStatus === 422) {
        await fulfill(route, 422, {
          code: 'file_unrecognized',
          message: 'Файл не распознан',
          templateUrl: '/catalog/import/template',
        })
        return
      }
      await fulfill(route, 200, { rows: mock.previewRows })
      return
    }

    if (method === 'GET' && path === '/onboarding/status') {
      await fulfill(route, 200, {
        completed: false,
        steps: mock.onboardingSteps,
      })
      return
    }

    if (method === 'GET' && path === '/bot') {
      await fulfill(route, 200, botPayload(mock))
      return
    }

    if (method === 'POST' && path === '/bot/verify') {
      mock.verifyCalls += 1
      mock.lastToken = String(body.token ?? '')
      if (mock.botVerifyStatus === 422) {
        await fulfill(route, 422, {
          code: 'invalid_token',
          message: 'Токен недействителен',
          instructionUrl: 'https://t.me/BotFather',
        })
        return
      }
      if (mock.botVerifyStatus === 409) {
        await fulfill(route, 409, {
          code: mock.botVerifyCode,
          message: mock.botVerifyCode === 'bot_taken'
            ? 'Этот бот уже подключён к другому аккаунту'
            : 'Заменить бота на другого нельзя',
        })
        return
      }
      await fulfill(route, 200, {
        telegramBotId: '9001',
        name: 'Север',
        username: 'sever_bot',
        link: 'https://t.me/sever_bot',
      })
      return
    }

    if (method === 'POST' && path === '/bot') {
      mock.connectCalls += 1
      mock.lastConnect = body
      if (mock.botConnectStatus !== 200) {
        await fulfill(route, mock.botConnectStatus, {
          code: 'webhook_failed',
          message: 'Не удалось зарегистрировать webhook в Telegram',
        })
        return
      }
      mock.botStatus = 'connected'
      mock.botGreeting = String(body.greeting ?? '')
      await fulfill(route, 200, botPayload(mock))
      return
    }

    if (method === 'DELETE' && path === '/bot') {
      mock.disconnectCalls += 1
      mock.botStatus = 'disconnected'
      await fulfill(route, 200, botPayload(mock))
      return
    }

    if (method === 'GET' && path === '/dialogs/events') {
      mock.dialogEventsCalls += 1
      await mock.dialogEventsGate
      const events = mock.dialogEvents.splice(0)
      await route.fulfill({
        status: 200,
        headers: {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache',
          'access-control-allow-origin': origin,
          'access-control-allow-credentials': 'true',
        },
        body: `retry: 3600000\n\n${events
          .map(event => `event: dialog-changed\ndata: ${JSON.stringify(event)}\n\n`)
          .join('')}`,
      })
      return
    }

    if (method === 'GET' && path === '/dialogs') {
      const dialogs = [...mock.dialogs]
        .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))
        .map(dialogSummary)
      await fulfill(route, 200, { dialogs })
      return
    }

    const dialogPath = /^\/dialogs\/([^/]+)(\/read|\/messages)?$/.exec(path)
    if (dialogPath) {
      const dialog = mock.dialogs.find(item => item.id === decodeURIComponent(dialogPath[1] ?? ''))
      if (!dialog) {
        await fulfill(route, 404, { code: 'dialog_not_found', message: 'Диалог не найден' })
        return
      }
      const action = dialogPath[2]
      if (method === 'GET' && !action) {
        await fulfill(route, 200, {
          dialog: dialogSummary(dialog),
          messages: dialog.messages,
          invoices: dialog.invoices,
        })
        return
      }
      if (method === 'POST' && action === '/read') {
        mock.readCalls.push(dialog.id)
        dialog.unreadCount = 0
        await fulfill(route, 200, dialogSummary(dialog))
        return
      }
      if (method === 'POST' && action === '/messages') {
        if (!mock.authorized) {
          await fulfill(route, 401, { code: 'unauthorized', message: 'Нет сессии' })
          return
        }
        const text = String(body.text ?? '').trim()
        mock.sentMessages.push({ dialogId: dialog.id, text })
        const createdAt = new Date().toISOString()
        const message: MessageMock = {
          id: `${dialog.id}-out${mock.sentMessages.length}`,
          direction: 'out',
          text,
          media: null,
          status: mock.replyFailure
            ? 'failed'
            : 'delivered',
          failure: mock.replyFailure,
          createdAt,
        }
        dialog.messages.push(message)
        dialog.lastMessageAt = createdAt
        await fulfill(route, 200, {
          dialog: dialogSummary(dialog),
          messages: [message],
        })
        return
      }
    }

    await fulfill(route, 404, { code: 'not_found', message: path })
  })
}
