import { expect, test } from '@playwright/test'
import { createApiMock, dialogMock, installApi } from './support'

function readyMock() {
  const mock = createApiMock()
  mock.authorized = true
  mock.onboardingCompleted = true
  mock.botStatus = 'connected'
  mock.agentConnected = true
  mock.yookassaStatus = 'connected'
  mock.dialogs = [
    dialogMock('d-anna', 'Анна', '2026-12-05T10:00:00.000Z', [
      { text: 'Хочу 2 медовика' },
    ]),
  ]
  return mock
}

test('без ЮKassa панель агента просит подключить магазин', async ({ page }) => {
  const mock = readyMock()
  mock.agentConnected = true
  mock.yookassaStatus = 'empty'
  await installApi(page, mock)
  await page.goto('/chats?dialog=d-anna')

  await page.getByRole('button', { name: 'AI' }).click()
  const panel = page.getByRole('region', { name: 'Панель агента' })
  await expect(panel.getByRole('alert')).toContainText('Подключите ЮKassa, чтобы выставить счёт')
  await expect(panel.getByRole('link', { name: 'Подключить ЮKassa' })).toHaveAttribute('href', '/connect/yookassa')
})

test('отключённая ЮKassa снова просит подключить магазин, подключённая — нет', async ({ page }) => {
  const mock = readyMock()
  mock.agentConnected = true
  mock.yookassaStatus = 'disconnected'
  await installApi(page, mock)
  await page.goto('/chats?dialog=d-anna')

  await page.getByRole('button', { name: 'AI' }).click()
  const panel = page.getByRole('region', { name: 'Панель агента' })
  await expect(panel.getByRole('alert')).toContainText('Подключите ЮKassa, чтобы выставить счёт')

  mock.yookassaStatus = 'connected'
  await page.reload()
  await page.getByRole('button', { name: 'AI' }).click()
  await expect(page.getByRole('region', { name: 'Панель агента' }).getByRole('alert')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Выставить счёт' })).toBeVisible()
})

test('черновик собирается из каталога, правится и отправляется один раз', async ({ page }) => {
  const mock = readyMock()
  mock.agentManual = true
  mock.agentDeliveryFailure = 'blocked'
  mock.dialogs[0]?.messages.push({
    id: 'd-anna-m2',
    direction: 'out',
    text: 'Сейчас посчитаю',
    media: null,
    status: 'delivered',
    failure: null,
    createdAt: '2026-12-05T10:01:00.000Z',
  })
  await installApi(page, mock)
  await page.goto('/chats?dialog=d-anna')

  await page.getByRole('button', { name: 'AI' }).click()
  const panel = page.getByRole('region', { name: 'Панель агента' })
  await expect(page.getByRole('checkbox', { name: /В контекст агента/ })).toHaveCount(0)
  await expect(panel.getByRole('button', { name: 'Подтвердить и отправить' })).toHaveCount(0)

  await panel.getByRole('button', { name: 'Собрать счёт' }).click()
  const thread = panel.getByRole('list', { name: 'Переписка с агентом' })
  await expect(thread.getByText('Агент', { exact: true }).first()).toBeVisible()
  await expect(thread.getByText('Вы', { exact: true })).toBeVisible()
  const draft = panel.getByRole('region', { name: 'Черновик счёта' })
  await expect(draft).toContainText('Медовик')
  await expect(draft).toContainText(/2\s*500/)
  await expect(draft).toContainText('Цена введена вручную')
  await expect(panel.getByText(/скидк/)).toBeVisible()

  await panel.getByRole('button', { name: 'Выставить счёт' }).click()
  await expect(panel.getByText('Ожидает оплаты')).toBeVisible()
  await expect(panel.getByRole('link', { name: 'Ссылка на оплату' })).toHaveAttribute('href', 'https://example.invalid/pay/local-1')
  await expect(thread.getByText('Передайте ссылку на оплату другим способом')).toBeVisible()
  expect(mock.agentConfirmCalls).toBe(1)

  await panel.getByRole('button', { name: 'Выставить счёт' }).click()
  await expect(thread.getByText('Выставить новый или заменить')).toBeVisible()
  expect(mock.agentConfirmCalls).toBe(1)
})

test('устаревший черновик пересобирается, оплата обновляется, возврат читается из MCP', async ({ page }) => {
  const mock = readyMock()
  mock.agentStale = true
  mock.payOnRefresh = true
  mock.dialogs[0]?.invoices.push({
    id: 'inv-old',
    description: 'Старый счёт',
    amount: '2500.00',
    status: 'pending',
    createdAt: '2026-12-05T09:00:00.000Z',
  })
  await installApi(page, mock)
  await page.goto('/chats?dialog=d-anna')
  await page.getByRole('button', { name: 'AI' }).click()
  const panel = page.getByRole('region', { name: 'Панель агента' })

  await panel.getByRole('button', { name: 'Собрать счёт' }).click()
  await expect(panel.getByText('Черновик мог устареть')).toBeVisible()
  await panel.getByRole('button', { name: 'Пересобрать' }).click()
  await expect(panel.getByText('Черновик мог устареть')).toHaveCount(0)

  await panel.getByRole('button', { name: 'Обновить' }).first().click()
  await expect(panel.getByText('Оплачен')).toBeVisible()
  await panel.getByLabel('Текст «Оплата получена»').fill('Оплата получена, Анна')
  await panel.getByRole('button', { name: 'Отправить «Оплата получена»' }).click()
  await expect.poll(() => mock.sentMessages.map(message => message.text)).toContain('Оплата получена, Анна')

  await panel.getByLabel('Сообщение агенту').fill('Проверь возврат')
  await panel.getByRole('button', { name: 'Спросить' }).click()
  await expect(panel.getByText('личном кабинете ЮKassa')).toBeVisible()
  await expect(panel.getByText('Возвращён')).toBeVisible()
})
