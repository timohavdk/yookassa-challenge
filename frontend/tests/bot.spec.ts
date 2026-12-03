import { expect, test } from '@playwright/test'
import { createApiMock, installApi } from './support'

const TOKEN = '9001:AAHci8qFULLSECRET1234567890'

test('инструкция, проверка токена и подключение бота', async ({ page }) => {
  const mock = createApiMock()
  mock.authorized = true
  mock.onboardingCompleted = true
  await installApi(page, mock)
  await page.goto('/connect/telegram')

  await expect(page.getByRole('heading', { name: 'Чат-бот' })).toBeVisible()
  await expect(page.getByRole('link', { name: '@BotFather' })).toHaveAttribute('href', 'https://t.me/BotFather')
  await expect(page.getByText('/newbot')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Подключить' })).toHaveCount(0)

  await page.getByLabel('Токен бота').fill('not-a-token')
  mock.botVerifyStatus = 422
  await page.getByRole('button', { name: 'Проверить' }).click()
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('Токен недействителен')
  await expect(alert.getByRole('link', { name: 'инструкция' })).toHaveAttribute('href', '#instruction')
  expect(mock.connectCalls).toBe(0)

  mock.botVerifyStatus = 200
  await page.getByLabel('Токен бота').fill(TOKEN)
  await page.getByRole('button', { name: 'Проверить' }).click()
  await expect(page.getByRole('status')).toHaveText('Север (@sever_bot)')
  await expect(page.getByText('перестанет получать сообщения')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Подключить' })).toHaveAttribute('aria-describedby', 'webhook-warning')
  await expect(page.getByRole('button', { name: 'Подключить' })).toBeDisabled()

  await page.getByLabel('Приветствие на /start').fill('Здравствуйте! Напишите, что заказать.')
  await page.getByRole('button', { name: 'Подключить' }).click()

  await expect(page.getByRole('status')).toHaveText('Бот подключён')
  await expect(page.getByRole('link', { name: 't.me/sever_bot' })).toHaveAttribute('href', 'https://t.me/sever_bot')
  await expect(page.getByText('9001:AA****wxyz')).toBeVisible()
  await expect(page.getByText('История диалогов сохранится')).toBeVisible()
  expect(await page.content()).not.toContain('FULLSECRET')
  expect(mock.lastToken).toBe(TOKEN)
  expect(mock.lastConnect).toMatchObject({
    token: TOKEN,
    greeting: 'Здравствуйте! Напишите, что заказать.',
  })
  expect(mock.connectCalls).toBe(1)

  await page.getByRole('button', { name: 'Отключить бота' }).click()
  await expect(page.getByRole('status')).toContainText('История диалогов сохранена')
  await expect(page.getByText('@sever_bot')).toBeVisible()
  expect(mock.disconnectCalls).toBe(1)
})

test('бот другого аккаунта не подключается', async ({ page }) => {
  const mock = createApiMock()
  mock.authorized = true
  mock.onboardingCompleted = true
  mock.botVerifyStatus = 409
  mock.botVerifyCode = 'bot_taken'
  await installApi(page, mock)
  await page.goto('/connect/telegram')

  await page.getByLabel('Токен бота').fill(TOKEN)
  await page.getByRole('button', { name: 'Проверить' }).click()
  await expect(page.getByRole('alert')).toContainText('другому аккаунту')
  await expect(page.getByLabel('Приветствие на /start')).toHaveCount(0)
  expect(mock.connectCalls).toBe(0)
})
