import { expect, test } from '@playwright/test'
import { createApiMock, installApi } from './support'

const TOKEN = 'test_SuperSecretKeyValue1234'

test('инструкция, ошибка неверного токена и подключение MCP', async ({ page }) => {
  const mock = createApiMock()
  mock.authorized = true
  mock.onboardingCompleted = true
  await installApi(page, mock)
  await page.goto('/connect/yookassa')

  await expect(page.getByRole('heading', { name: 'Платежи' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Быстрый старт MCP' })).toHaveAttribute(
    'href',
    'https://yookassa.ru/developers/payment-acceptance/integration-scenarios/mcp-server/quick-start',
  )
  await expect(page.getByText('Токены для MCP-сервера')).toBeVisible()
  await expect(page.getByText('HTTP-уведомления')).toBeVisible()
  await expect(page.getByLabel('shopId')).toHaveCount(0)
  await expect(page.getByLabel('Секретный ключ')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Сохранить' })).toHaveCount(0)

  await page.getByLabel('Токен MCP').fill('bad-token')
  mock.yookassaVerifyStatus = 422
  await page.getByRole('button', { name: 'Проверить' }).click()
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('Токен MCP недействителен')
  await expect(alert.getByRole('link', { name: 'инструкция' })).toHaveAttribute('href', '#instruction')
  expect(mock.yookassaSaveCalls).toBe(0)
  await expect(page.getByText('bad-token')).toHaveCount(0)

  mock.yookassaVerifyStatus = 200
  await page.getByLabel('Токен MCP').fill(TOKEN)
  await page.getByRole('button', { name: 'Проверить' }).click()
  await expect(page.getByRole('status')).toContainText('create_payment')
  await expect(page.getByRole('status')).toContainText('get_payment')
  await expect(page.getByText('test****1234')).toBeVisible()

  await page.getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.getByRole('status')).toHaveText('ЮKassa подключена')
  await expect(page.getByText('test****1234')).toBeVisible()
  await expect(page.getByText('HTTP-уведомления')).toBeVisible()
  expect(await page.content()).not.toContain('SuperSecret')
  expect(mock.lastYooKassa).toEqual({ mcpToken: TOKEN })
  expect(mock.yookassaSaveCalls).toBe(1)
})

test('отозванный токен показывает баннер, новый токен его снимает', async ({ page }) => {
  const mock = createApiMock()
  mock.authorized = true
  mock.onboardingCompleted = true
  mock.yookassaStatus = 'disconnected'
  await installApi(page, mock)
  await page.goto('/connect/yookassa')

  await expect(page.getByRole('alert')).toHaveText('ЮKassa отключена')
  await expect(page.getByText('Выставление счетов заблокировано')).toBeVisible()
  await expect(page.getByLabel('shopId')).toHaveCount(0)
  await page.getByLabel('Токен MCP').fill('test_RotatedSecretKey9999')
  await page.getByRole('button', { name: 'Проверить' }).click()
  await expect(page.getByRole('status')).toContainText('create_payment')
  await page.getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.getByRole('status')).toHaveText('ЮKassa подключена')
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(mock.lastYooKassa).toEqual({ mcpToken: 'test_RotatedSecretKey9999' })
})
