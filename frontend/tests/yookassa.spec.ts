import { expect, test } from '@playwright/test'
import { createApiMock, installApi } from './support'

const SECRET = 'test_SuperSecretKeyValue1234'

test('инструкция, проверка ключа и подключение магазина', async ({ page }) => {
  const mock = createApiMock()
  mock.authorized = true
  mock.onboardingCompleted = true
  await installApi(page, mock)
  await page.goto('/connect/yookassa')

  await expect(page.getByRole('heading', { name: 'Платежи' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Ключи API' })).toHaveAttribute(
    'href',
    'https://yookassa.ru/my/merchant/integration/api-keys',
  )
  await expect(page.getByText('HTTP-уведомления')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Сохранить' })).toHaveCount(0)

  await page.getByLabel('shopId').fill('123456')
  await page.getByLabel('Секретный ключ').fill('bad-key')
  mock.yookassaVerifyStatus = 422
  await page.getByRole('button', { name: 'Проверить' }).click()
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('Секретный ключ недействителен')
  await expect(alert.getByRole('link', { name: 'инструкция' })).toHaveAttribute('href', '#instruction')
  expect(mock.yookassaSaveCalls).toBe(0)

  mock.yookassaVerifyStatus = 200
  await page.getByLabel('Тестовый магазин').check()
  await page.getByLabel('Секретный ключ').fill(SECRET)
  await page.getByRole('button', { name: 'Проверить' }).click()
  await expect(page.getByRole('status')).toHaveText('Пекарня Север')
  await expect(page.getByText('контакт покупателя')).toBeVisible()
  await expect(page.getByText('ставки НДС')).toBeVisible()

  await page.getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.getByRole('status')).toHaveText('ЮKassa подключена')
  await expect(page.getByText('test****1234')).toBeVisible()
  await expect(page.getByText('HTTP-уведомления')).toBeVisible()
  expect(await page.content()).not.toContain('SuperSecret')
  expect(mock.lastYooKassa).toMatchObject({
    shopId: '123456',
    secretKey: SECRET,
    mode: 'test',
  })
  expect(mock.yookassaSaveCalls).toBe(1)
})

test('другой магазин не подключается', async ({ page }) => {
  const mock = createApiMock()
  mock.authorized = true
  mock.onboardingCompleted = true
  mock.yookassaVerifyStatus = 409
  await installApi(page, mock)
  await page.goto('/connect/yookassa')

  await page.getByLabel('shopId').fill('654321')
  await page.getByLabel('Секретный ключ').fill(SECRET)
  await page.getByRole('button', { name: 'Проверить' }).click()
  await expect(page.getByRole('alert')).toContainText('Сменить магазин нельзя')
  await expect(page.getByRole('button', { name: 'Сохранить' })).toHaveCount(0)
  expect(mock.yookassaSaveCalls).toBe(0)
})

test('отозванный ключ показывает баннер, новый ключ того же магазина его снимает', async ({ page }) => {
  const mock = createApiMock()
  mock.authorized = true
  mock.onboardingCompleted = true
  mock.yookassaStatus = 'disconnected'
  await installApi(page, mock)
  await page.goto('/connect/yookassa')

  await expect(page.getByRole('alert')).toHaveText('ЮKassa отключена')
  await expect(page.getByText('Выставление счетов заблокировано')).toBeVisible()
  await expect(page.getByLabel('shopId')).toHaveCount(0)
  await page.getByLabel('Секретный ключ').fill('test_RotatedSecretKey9999')
  await page.getByRole('button', { name: 'Проверить' }).click()
  await expect(page.getByRole('status')).toHaveText('Пекарня Север')
  await page.getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.getByRole('status')).toHaveText('ЮKassa подключена')
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(mock.lastYooKassa).toMatchObject({
    shopId: '123456',
    mode: 'test',
    secretKey: 'test_RotatedSecretKey9999',
  })
})
