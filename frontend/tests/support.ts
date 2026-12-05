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
  checkedAt?: string | null
  expiresAt?: string | null
  confirmationUrl?: string | null
  deliveryFailure?: 'blocked' | 'unavailable' | null
  doublePaid?: boolean
  stale?: boolean
  replacesInvoiceId?: string | null
}

export interface CatalogMatchMock {
  id: string
  name: string
  description: string
  type: 'product' | 'service'
  price: string
  vatRate: 'none' | '0' | '5' | '7' | '10' | '20' | '22'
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
  yookassaStatus: 'empty' | 'connected' | 'disconnected'
  yookassaVerifyStatus: number
  yookassaVerifyCalls: number
  yookassaSaveCalls: number
  lastYooKassaSecret: string
  lastYooKassa: Record<string, unknown> | null
  dialogs: DialogMock[]
  readCalls: string[]
  sentMessages: { dialogId: string, text: string }[]
  replyFailure: 'blocked' | 'unavailable' | null
  dialogEvents: { dialogId: string }[]
  dialogEventsGate: Promise<void>
  dialogEventsCalls: number
  agentConnected: boolean
  agentMatches: CatalogMatchMock[]
  agentManual: boolean
  agentStale: boolean
  agentChoice: boolean
  agentPaymentError: string | null
  agentDeliveryFailure: 'blocked' | 'unavailable' | null
  agentDiscountHint: string | null
  agentNotices: string[]
  agentQuestion: string | null
  payOnRefresh: boolean
  agentConfirmCalls: number
  agentContextIds: string[]
  agentTexts: string[]
  agentDraft: Record<string, unknown> | null
  agentMessages: { id: string, role: 'entrepreneur' | 'agent', text: string, createdAt: string }[]
  agentRefund: Record<string, unknown> | null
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
    yookassaStatus: 'empty',
    yookassaVerifyStatus: 200,
    yookassaVerifyCalls: 0,
    yookassaSaveCalls: 0,
    lastYooKassaSecret: '',
    lastYooKassa: null,
    dialogs: [],
    readCalls: [],
    sentMessages: [],
    replyFailure: null,
    dialogEvents: [],
    dialogEventsGate: Promise.resolve(),
    dialogEventsCalls: 0,
    agentConnected: false,
    agentMatches: [
      {
        id: 'item-honey',
        name: 'Медовик',
        description: 'Торт на меду',
        type: 'product',
        price: '2500.00',
        vatRate: '20',
      },
    ],
    agentManual: false,
    agentStale: false,
    agentChoice: false,
    agentPaymentError: null,
    agentDeliveryFailure: null,
    agentDiscountHint: 'По условиям бизнеса возможна скидка: скидка 10%. Размер скидки укажите в черновике.',
    agentNotices: [],
    agentQuestion: null,
    payOnRefresh: false,
    agentConfirmCalls: 0,
    agentContextIds: [],
    agentTexts: [],
    agentDraft: null,
    agentMessages: [],
    agentRefund: null,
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

function yooKassaPayload(mock: ApiMock) {
  if (mock.yookassaStatus === 'empty') {
    return {
      status: 'empty',
      tokenMask: '',
    }
  }
  return {
    status: mock.yookassaStatus,
    tokenMask: 'test****1234',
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
          'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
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

    if (method === 'GET' && path === '/yookassa/events') {
      await route.fulfill({
        status: 200,
        headers: {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache',
          'access-control-allow-origin': origin,
          'access-control-allow-credentials': 'true',
        },
        body: 'retry: 3600000\n\n',
      })
      return
    }

    if (method === 'GET' && path === '/yookassa') {
      await fulfill(route, 200, yooKassaPayload(mock))
      return
    }

    if (method === 'POST' && path === '/yookassa/verify') {
      mock.yookassaVerifyCalls += 1
      mock.lastYooKassaSecret = String(body.mcpToken ?? '')
      mock.lastYooKassa = body
      if (mock.yookassaVerifyStatus === 422) {
        await fulfill(route, 422, {
          code: 'invalid_token',
          message: 'Токен MCP недействителен',
          instructionUrl: 'https://yookassa.ru/developers/payment-acceptance/integration-scenarios/mcp-server/quick-start',
        })
        return
      }
      await fulfill(route, 200, {
        tokenMask: 'test****1234',
        tools: ['create_payment', 'get_payment', 'get_refunds_list'],
      })
      return
    }

    if (method === 'POST' && path === '/yookassa') {
      mock.yookassaSaveCalls += 1
      mock.lastYooKassaSecret = String(body.mcpToken ?? '')
      mock.lastYooKassa = body
      mock.yookassaStatus = 'connected'
      await fulfill(route, 200, yooKassaPayload(mock))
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
          invoices: dialog.invoices.map(invoice => invoicePayload(dialog.id, invoice)),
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

    const agentResponse = agentRoute(mock, method, path, body)
    if (agentResponse) {
      await fulfill(route, agentResponse.status, agentResponse.body)
      return
    }

    await fulfill(route, 404, { code: 'not_found', message: path })
  })
}

function invoicePayload(dialogId: string, invoice: InvoiceMock) {
  return {
    dialogId,
    checkedAt: null,
    expiresAt: null,
    confirmationUrl: null,
    deliveryFailure: null,
    doublePaid: false,
    stale: false,
    replacesInvoiceId: null,
    ...invoice,
  }
}

function sessionPayload(mock: ApiMock, dialogId: string) {
  const dialog = mock.dialogs.find(item => item.id === dialogId)
  return {
    id: `session-${dialogId}`,
    dialogId,
    messages: mock.agentMessages,
    draft: mock.agentDraft,
    refund: mock.agentRefund,
    invoices: (dialog?.invoices ?? []).map(invoice => invoicePayload(dialogId, invoice)),
    notices: mock.agentNotices,
    clientQuestion: mock.agentQuestion,
    discountHint: mock.agentDiscountHint,
    pendingChoice: mock.agentChoice && !mock.agentDraft,
    matches: mock.agentMatches,
  }
}

function issueMockDraft(mock: ApiMock, dialogId: string) {
  mock.agentConfirmCalls += 1
  if (mock.agentPaymentError && mock.agentConfirmCalls === 1) {
    if (mock.agentDraft)
      mock.agentDraft.paymentError = mock.agentPaymentError
    mock.agentMessages.push({
      id: `a-${mock.agentTexts.length}`,
      role: 'agent',
      text: mock.agentPaymentError,
      createdAt: '2026-12-05T11:00:01.000Z',
    })
    return
  }
  const dialog = mock.dialogs.find(item => item.id === dialogId)
  const issued: InvoiceMock = {
    id: 'issued-1',
    description: String(mock.agentDraft?.description ?? 'Счёт'),
    amount: String(mock.agentDraft?.amount ?? '0.00'),
    status: 'pending',
    createdAt: '2026-12-05T11:05:00.000Z',
    expiresAt: '2026-12-05T12:05:00.000Z',
    confirmationUrl: 'https://example.invalid/pay/local-1',
    deliveryFailure: mock.agentDeliveryFailure,
    checkedAt: '2026-12-05T11:05:00.000Z',
  }
  dialog?.invoices.push(issued)
  mock.agentDraft = null
  const delivery = mock.agentDeliveryFailure
    ? 'Клиент не получил сообщение. Передайте ссылку на оплату другим способом.'
    : 'Ссылка отправлена клиенту.'
  mock.agentMessages.push({
    id: `a-${mock.agentTexts.length}`,
    role: 'agent',
    text: `Ссылка на оплату: https://example.invalid/pay/local-1\n${delivery}`,
    createdAt: '2026-12-05T11:00:01.000Z',
  })
}

function reprice(draft: Record<string, unknown>) {
  const lines = Array.isArray(draft.lines)
    ? draft.lines as Record<string, unknown>[]
    : []
  let subtotal = 0
  for (const line of lines) {
    const amount = Math.round(Number(line.price) * Number(line.quantity) * 100)
    line.amount = (amount / 100).toFixed(2)
    subtotal += amount
  }
  const discount = Math.round(Number(draft.discount ?? 0) * 100)
  draft.subtotal = (subtotal / 100).toFixed(2)
  draft.amount = ((subtotal - discount) / 100).toFixed(2)
}

function buildDraft(mock: ApiMock, dialogId: string) {
  const match = mock.agentMatches[0]
  const lines = match
    ? [
        {
          catalogItemId: match.id,
          name: match.name,
          description: match.description,
          type: match.type,
          quantity: '2',
          price: match.price,
          vatRate: match.vatRate,
          manual: false,
          amount: (Number(match.price) * 2).toFixed(2),
        },
      ]
    : []
  if (mock.agentManual) {
    lines.push({
      catalogItemId: null as unknown as string,
      name: 'Надпись',
      description: 'Пожелание на торте',
      type: 'service',
      quantity: '1',
      price: '300.00',
      vatRate: 'none',
      manual: true,
      amount: '300.00',
    })
  }
  const draft: Record<string, unknown> = {
    id: 'draft-1',
    dialogId,
    status: 'draft',
    stale: mock.agentStale,
    replacesInvoiceId: null,
    lines,
    discount: '0.00',
    discountHint: mock.agentDiscountHint,
    subtotal: '0.00',
    amount: '0.00',
    description: lines.map(line => `${line.name} × ${line.quantity}`).join(', ').slice(0, 128),
    receiptContact: '',
    receiptRequired: false,
    linkTtlNotice: 'Срок ссылки задаёт ЮKassa. Инструмент create_payment его не возвращает: в карточке показаны ссылка и статус.',
    idempotencyKey: 'idem-1',
    paymentError: null,
  }
  reprice(draft)
  return draft
}

function agentRoute(mock: ApiMock, method: string, path: string, body: Record<string, unknown>) {
  if (method === 'POST' && path === '/invoices/sync') {
    return {
      status: 200,
      body: {
        invoices: mock.dialogs.flatMap(dialog => dialog.invoices.map(invoice => invoicePayload(dialog.id, invoice))),
      },
    }
  }

  const dialogSync = /^\/dialogs\/([^/]+)\/invoices\/sync$/.exec(path)
  if (method === 'POST' && dialogSync) {
    const dialogId = decodeURIComponent(dialogSync[1] ?? '')
    const dialog = mock.dialogs.find(item => item.id === dialogId)
    return {
      status: dialog ? 200 : 404,
      body: dialog
        ? {
            invoices: dialog.invoices.map(invoice => invoicePayload(dialog.id, invoice)),
          }
        : { code: 'dialog_not_found', message: 'Диалог не найден' },
    }
  }

  const invoiceSync = /^\/invoices\/([^/]+)\/sync$/.exec(path)
  if (method === 'POST' && invoiceSync) {
    const invoiceId = decodeURIComponent(invoiceSync[1] ?? '')
    for (const dialog of mock.dialogs) {
      const invoice = dialog.invoices.find(item => item.id === invoiceId)
      if (!invoice)
        continue
      if (mock.payOnRefresh) {
        invoice.status = 'paid'
        invoice.checkedAt = '2026-12-05T12:00:00.000Z'
      }
      return {
        status: 200,
        body: invoicePayload(dialog.id, invoice),
      }
    }
    return {
      status: 404,
      body: { code: 'invoice_not_found', message: 'Счёт не найден' },
    }
  }

  const sessionPath = /^\/dialogs\/([^/]+)\/agent\/(session|messages|context|mode)$/.exec(path)
  if (sessionPath) {
    const dialogId = decodeURIComponent(sessionPath[1] ?? '')
    const action = sessionPath[2]
    if (mock.yookassaStatus !== 'connected') {
      return {
        status: 409,
        body: {
          code: 'yookassa_required',
          message: 'Подключите ЮKassa, чтобы выставить счёт',
          connectPath: '/connect/yookassa',
        },
      }
    }
    if (action === 'messages') {
      const text = String(body.text ?? '')
      mock.agentTexts.push(text)
      mock.agentMessages.push({
        id: `u-${mock.agentTexts.length}`,
        role: 'entrepreneur',
        text,
        createdAt: '2026-12-05T11:00:00.000Z',
      })
      const pending = mock.dialogs.find(item => item.id === dialogId)?.invoices.some(invoice => invoice.status === 'pending')
      if ((text.includes('Выставить') || text.includes('Заменить')) && (mock.agentChoice || pending) && !mock.agentDraft && !text.includes('новый') && !text.includes('Замен')) {
        mock.agentMessages.push({
          id: `a-${mock.agentTexts.length}`,
          role: 'agent',
          text: 'Есть неоплаченный счёт. Выставить новый или заменить существующий?',
          createdAt: '2026-12-05T11:00:01.000Z',
        })
      }
      else if (text.includes('Собери') || text.includes('Пересоб')) {
        if (text.includes('Пересоб'))
          mock.agentStale = false
        mock.agentDraft = buildDraft(mock, dialogId)
        mock.agentMessages.push({
          id: `a-${mock.agentTexts.length}`,
          role: 'agent',
          text: 'Собрал счёт по переписке. Напишите «Выставить счёт», чтобы создать платёж.',
          createdAt: '2026-12-05T11:00:01.000Z',
        })
      }
      else if (text.includes('Выставить') || text.includes('Заменить')) {
        if (!mock.agentDraft)
          mock.agentDraft = buildDraft(mock, dialogId)
        issueMockDraft(mock, dialogId)
      }
      else if (text.includes('возврат')) {
        const dialog = mock.dialogs.find(item => item.id === dialogId)
        const invoice = dialog?.invoices[0]
        if (invoice)
          invoice.status = 'refunded'
        mock.agentMessages.push({
          id: `a-${mock.agentTexts.length}`,
          role: 'agent',
          text: 'Возврат через MCP создать нельзя. Оформите его в личном кабинете ЮKassa. По платежу найден полный возврат.',
          createdAt: '2026-12-05T11:00:01.000Z',
        })
      }
      else {
        mock.agentMessages.push({
          id: `a-${mock.agentTexts.length}`,
          role: 'agent',
          text: 'Могу выставить счёт по переписке, проверить оплату или оформить возврат.',
          createdAt: '2026-12-05T11:00:01.000Z',
        })
      }
    }
    if (action === 'context') {
      mock.agentContextIds = Array.isArray(body.messageIds)
        ? body.messageIds.map(String)
        : []
    }
    if (action === 'mode') {
      mock.agentChoice = false
      mock.agentDraft = buildDraft(mock, dialogId)
      if (mock.agentDraft) {
        mock.agentDraft.replacesInvoiceId = body.mode === 'replace'
          ? 'inv-old'
          : null
      }
    }
    if (action === 'session' && mock.agentMessages.length === 0) {
      mock.agentMessages.push({
        id: 'a-open',
        role: 'agent',
        text: 'Могу собрать счёт по переписке с клиентом.',
        createdAt: '2026-12-05T10:00:00.000Z',
      })
    }
    return {
      status: 200,
      body: sessionPayload(mock, dialogId),
    }
  }

  const patch = /^\/invoices\/([^/]+)$/.exec(path)
  if (method === 'PATCH' && patch && mock.agentDraft) {
    const incoming = Array.isArray(body.lines)
      ? body.lines as Record<string, unknown>[]
      : []
    const current = mock.agentDraft.lines as Record<string, unknown>[]
    mock.agentDraft.lines = incoming.map((line) => {
      const previous = current.find(item => item.catalogItemId && item.catalogItemId === line.catalogItemId)
      const manual = line.catalogItemId == null
      return {
        ...(previous ?? line),
        quantity: String(line.quantity ?? previous?.quantity ?? '1'),
        price: manual
          ? String(line.price ?? '')
          : String(previous?.price ?? line.price ?? ''),
        name: manual
          ? String(line.name ?? '')
          : String(previous?.name ?? line.name ?? ''),
        manual,
      }
    })
    mock.agentDraft.discount = String(body.discount ?? '0.00')
    mock.agentDraft.description = String(body.description ?? '')
    mock.agentDraft.receiptContact = String(body.receiptContact ?? '')
    reprice(mock.agentDraft)
    return { status: 200, body: mock.agentDraft }
  }

  const confirm = /^\/invoices\/([^/]+)\/confirm$/.exec(path)
  if (method === 'POST' && confirm) {
    mock.agentConfirmCalls += 1
    if (mock.agentPaymentError && mock.agentConfirmCalls === 1) {
      return {
        status: 422,
        body: { code: 'payment_failed', message: mock.agentPaymentError, draft: mock.agentDraft },
      }
    }
    const dialogId = String(mock.agentDraft?.dialogId ?? mock.dialogs[0]?.id ?? '')
    const dialog = mock.dialogs.find(item => item.id === dialogId)
    const existing = dialog?.invoices.find(item => item.id === 'issued-1')
    if (existing) {
      return {
        status: 200,
        body: {
          invoice: invoicePayload(dialogId, existing),
          deliveryFailure: existing.deliveryFailure ?? null,
          alreadyConfirmed: true,
        },
      }
    }
    const issued: InvoiceMock = {
      id: 'issued-1',
      description: String(mock.agentDraft?.description ?? 'Счёт'),
      amount: String(mock.agentDraft?.amount ?? '0.00'),
      status: 'pending',
      createdAt: '2026-12-05T11:05:00.000Z',
      expiresAt: '2026-12-05T12:05:00.000Z',
      confirmationUrl: 'https://example.invalid/pay/local-1',
      deliveryFailure: mock.agentDeliveryFailure,
      checkedAt: '2026-12-05T11:05:00.000Z',
    }
    dialog?.invoices.push(issued)
    mock.agentDraft = null
    return {
      status: 200,
      body: {
        invoice: invoicePayload(dialogId, issued),
        deliveryFailure: mock.agentDeliveryFailure,
        alreadyConfirmed: false,
      },
    }
  }

  const refund = /^\/refunds\/([^/]+)\/confirm$/.exec(path)
  if (method === 'POST' && refund && mock.agentRefund) {
    mock.agentRefund.status = 'confirmed'
    const dialog = mock.dialogs[0]
    const invoice = dialog?.invoices[0]
    if (invoice)
      invoice.status = 'refunded'
    return {
      status: 200,
      body: {
        invoice: invoice && dialog
          ? invoicePayload(dialog.id, invoice)
          : {
              id: 'inv',
              dialogId: dialog?.id ?? '',
              description: '',
              amount: '0.00',
              status: 'refunded',
              createdAt: '2026-12-05T11:00:00.000Z',
            },
        refund: mock.agentRefund,
      },
    }
  }

  if (method === 'POST' && /^\/dialogs\/[^/]+\/templates\/(?:payment-received|refund)$/.test(path)) {
    const dialogId = path.split('/')[2] ?? ''
    mock.sentMessages.push({
      dialogId,
      text: String(body.text ?? ''),
    })
    return {
      status: 200,
      body: {
        dialog: dialogSummary(mock.dialogs.find(item => item.id === dialogId) ?? mock.dialogs[0]!),
        messages: [],
      },
    }
  }

  return null
}
