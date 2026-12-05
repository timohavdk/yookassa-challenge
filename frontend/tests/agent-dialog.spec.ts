import { expect, test } from '@playwright/test'
import { createApiMock, dialogMock, installApi } from './support'

function readyMock() {
  const mock = createApiMock()
  mock.authorized = true
  mock.onboardingCompleted = true
  mock.botStatus = 'connected'
  mock.agentConnected = true
  mock.dialogs = [
    dialogMock('d-anna', 'Анна', '2026-12-05T10:00:00.000Z', [
      { text: 'Хочу 2 медовика' },
    ]),
  ]
  return mock
}

test('без ЮKassa панель агента просит подключить магазин', async ({ page }) => {
  const mock = readyMock()
  mock.agentConnected = false
  await installApi(page, mock)
  await page.goto('/chats?dialog=d-anna')

  await page.getByRole('button', { name: 'AI' }).click()
  const panel = page.getByRole('region', { name: 'Панель агента' })
  await expect(panel.getByRole('alert')).toContainText('Подключите ЮKassa, чтобы выставить счёт')
  await expect(panel.getByRole('link', { name: 'Подключить ЮKassa' })).toHaveAttribute('href', '/connect/yookassa')
})

test('черновик собирается из каталога, правится и отправляется один раз', async ({ page }) => {
  const mock = readyMock()
  mock.agentManual = true
  mock.agentDeliveryFailure = 'blocked'
  await installApi(page, mock)
  await page.goto('/chats?dialog=d-anna')

  await page.getByRole('button', { name: 'AI' }).click()
  const panel = page.getByRole('region', { name: 'Панель агента' })
  await page.getByRole('checkbox', { name: /В контекст агента/ }).check()
  await panel.getByRole('button', { name: 'Добавить в контекст' }).click()
  await expect.poll(() => mock.agentContextIds).toEqual(['d-anna-m1'])

  await panel.getByRole('button', { name: 'Выставить счёт' }).click()
  const found = panel.getByRole('list', { name: 'Найденные позиции' })
  await expect(found).toContainText('Медовик')
  await expect(found).toContainText(/2\s*500/)
  await expect(panel.getByText('Цена введена вручную')).toBeVisible()
  await expect(panel.getByText(/скидк/)).toBeVisible()

  await panel.getByLabel('Количество: Медовик').fill('3')
  await panel.getByRole('button', { name: 'Пересчитать' }).click()
  await expect(panel.getByText(/Итого/)).toContainText('7')

  await panel.getByRole('button', { name: 'Подтвердить и отправить' }).click()
  await expect(panel.getByText('Ожидает оплаты')).toBeVisible()
  await expect(panel.getByRole('link', { name: 'Ссылка на оплату' })).toHaveAttribute('href', 'https://example.invalid/pay/local-1')
  await expect(panel.getByText('Передайте ссылку на оплату другим способом')).toBeVisible()
  expect(mock.agentConfirmCalls).toBe(1)
})

test('устаревший черновик пересобирается, оплата и возврат подтверждаются кнопкой', async ({ page }) => {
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

  await panel.getByRole('button', { name: 'Выставить счёт' }).click()
  await expect(panel.getByText('Черновик мог устареть')).toBeVisible()
  await panel.getByRole('button', { name: 'Пересобрать' }).click()
  await expect(panel.getByText('Черновик мог устареть')).toHaveCount(0)

  await panel.getByRole('button', { name: 'Обновить' }).first().click()
  await expect(panel.getByText('Оплачен')).toBeVisible()
  await panel.getByLabel('Текст «Оплата получена»').fill('Оплата получена, Анна')
  await panel.getByRole('button', { name: 'Отправить «Оплата получена»' }).click()
  await expect.poll(() => mock.sentMessages.map(message => message.text)).toContain('Оплата получена, Анна')

  await panel.getByLabel('Сообщение агенту').fill('Оформи полный возврат')
  await panel.getByRole('button', { name: 'Спросить' }).click()
  await panel.getByRole('button', { name: 'Подтвердить возврат' }).click()
  await expect(panel.getByText('Возвращён')).toBeVisible()
})
