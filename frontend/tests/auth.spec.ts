import { expect, test } from '@playwright/test'
import { createApiMock, installApi } from './support'

test('регистрация проверяет пароль на клиенте и открывает экран почты', async ({ page }) => {
  const mock = createApiMock()
  await installApi(page, mock)
  await page.goto('/auth/register')

  await page.getByLabel('Email').fill('not-an-email')
  await page.getByLabel('Пароль').fill('short')
  await page.getByLabel('Подтверждение пароля').fill('other')
  await page.getByRole('button', { name: 'Зарегистрироваться' }).click()

  await expect(page.getByText('Некорректный email')).toBeVisible()
  await expect(page.getByText('Минимум 8 символов')).toBeVisible()
  await expect(page.getByText('Пароли не совпадают')).toBeVisible()
  expect(mock.registerCalls).toBe(0)

  await page.getByLabel('Email').fill('owner@shop.ru')
  await page.getByLabel('Пароль').fill('abcdefgh')
  await page.getByLabel('Подтверждение пароля').fill('abcdefgh')
  await page.getByRole('button', { name: 'Зарегистрироваться' }).click()
  await expect(page.getByText('Добавьте хотя бы одну цифру')).toBeVisible()

  await page.getByLabel('Пароль').fill('12345678')
  await page.getByLabel('Подтверждение пароля').fill('12345678')
  await page.getByRole('button', { name: 'Зарегистрироваться' }).click()
  await expect(page.getByText('Добавьте хотя бы одну букву')).toBeVisible()
  expect(mock.registerCalls).toBe(0)

  await page.getByLabel('Пароль').fill('abcd1234')
  await page.getByLabel('Подтверждение пароля').fill('abcd1234')
  await page.getByRole('button', { name: 'Зарегистрироваться' }).click()

  await expect(page).toHaveURL(/\/auth\/check-email\?email=owner(%40|@)shop\.ru/)
  await expect(page.getByRole('heading', { name: 'Проверьте почту' })).toBeVisible()
  expect(mock.registerCalls).toBe(1)
})

test('логин показывает общую ошибку без указания поля', async ({ page }) => {
  const mock = createApiMock()
  await installApi(page, mock)
  await page.goto('/auth/login')

  await page.getByLabel('Email').fill('owner@shop.ru')
  await page.getByLabel('Пароль').fill('abcd1234')
  await page.getByRole('button', { name: 'Войти' }).click()

  await expect(page.getByRole('alert')).toHaveText('Неверный email или пароль')
  await expect(page.getByText('wrong')).toHaveCount(0)
  await expect(page).toHaveURL(/\/auth\/login$/)
})

test('выход открывает страницу входа', async ({ page }) => {
  const mock = createApiMock()
  mock.authorized = true
  mock.onboardingCompleted = true
  await installApi(page, mock)

  await page.goto('/chats')
  await expect(page.getByText('owner@shop.ru')).toBeVisible()
  await page.getByRole('button', { name: 'Выйти' }).click()

  await expect(page.getByRole('heading', { name: 'Вход' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Выйти' })).toHaveCount(0)
})

test('сброс пароля показывает один и тот же текст', async ({ page }) => {
  const mock = createApiMock()
  await installApi(page, mock)
  await page.goto('/auth/forgot')

  await page.getByLabel('Email').fill('nobody@shop.ru')
  await page.getByRole('button', { name: 'Отправить ссылку' }).click()
  await expect(page.getByText('Если email зарегистрирован, письмо отправлено')).toBeVisible()

  await page.getByLabel('Email').fill('owner@shop.ru')
  await page.getByRole('button', { name: 'Отправить ссылку' }).click()
  await expect(page.getByText('Если email зарегистрирован, письмо отправлено')).toHaveCount(1)
  expect(mock.resetEmails).toEqual(['nobody@shop.ru', 'owner@shop.ru'])
})

test('недействительная ссылка подтверждения и сброса', async ({ page }) => {
  const mock = createApiMock()
  await installApi(page, mock)

  await page.goto('/auth/verify?token=bad')
  await expect(page.getByRole('heading', { name: 'Ссылка недействительна' })).toBeVisible()
  await expect(page.getByLabel('Email')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Отправить письмо' })).toBeVisible()

  await page.goto('/auth/reset?token=bad')
  await page.getByLabel('Пароль').fill('abcd1234')
  await page.getByLabel('Подтверждение пароля').fill('abcd1234')
  await page.getByRole('button', { name: 'Сохранить пароль' }).click()
  await expect(page.getByRole('heading', { name: 'Ссылка недействительна' })).toBeVisible()
  await page.getByRole('link', { name: 'Запросить новую ссылку' }).click()
  await expect(page).toHaveURL(/\/auth\/forgot$/)
})

test('после истечения сессии вход возвращает в чаты', async ({ page }) => {
  const mock = createApiMock()
  mock.authorized = true
  mock.onboardingCompleted = false
  mock.loginStatus = 200
  await installApi(page, mock)

  await page.goto('/chats')
  await expect(page.getByRole('heading', { name: 'Чаты' })).toBeVisible()
  await expect(page.getByText('появится позже')).toBeVisible()

  mock.authorized = false
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Вход' })).toBeVisible()

  await page.getByLabel('Email').fill('owner@shop.ru')
  await page.getByLabel('Пароль').fill('abcd1234')
  await page.getByRole('button', { name: 'Войти' }).click()

  await expect(page).toHaveURL(/\/chats$/)
  await expect(page.getByRole('heading', { name: 'Чаты' })).toBeVisible()
  await expect(page.getByText('появится позже')).toBeVisible()
})

test('онбординг показывает статус шагов', async ({ page }) => {
  const mock = createApiMock()
  mock.authorized = true
  mock.onboardingCompleted = false
  mock.onboardingSteps = [
    { id: 'context', done: true },
    { id: 'bot', done: false },
    { id: 'yookassa', done: false },
  ]
  await installApi(page, mock)

  await page.goto('/onboarding')
  await expect(page.getByRole('heading', { name: 'Онбординг' })).toBeVisible()

  const steps = page.getByRole('navigation', { name: 'Шаги онбординга' })
  await expect(steps.getByRole('link')).toHaveCount(3)
  await expect(steps.getByRole('link', { name: 'Контекст агента' })).toBeVisible()
  await expect(steps.getByRole('link', { name: 'Подключение ЮKassa' })).toBeVisible()
  await expect(steps.getByRole('link', { name: 'Подключение Telegram' })).toBeVisible()
  await expect(steps.getByText('Готово')).toHaveCount(1)
  await expect(steps.getByText('Не сделано')).toHaveCount(0)
  await expect(steps.getByText('Будет в дальнейшем')).toHaveCount(2)
  await expect(page.getByText('Контекст бизнеса')).toHaveCount(0)
  await expect(page.getByText('Чат-бот')).toHaveCount(0)
})

test('повторная отправка письма подтверждения', async ({ page }) => {
  const mock = createApiMock()
  await installApi(page, mock)

  await page.goto('/auth/check-email?email=owner@shop.ru')
  await page.getByRole('button', { name: 'Отправить ещё раз' }).click()

  const success = page.getByRole('status')
  await expect(success).toHaveText('Письмо отправлено')
  await expect(success).toHaveCSS('color', 'rgb(0, 153, 115)')
  expect(mock.resendEmails).toEqual(['owner@shop.ru'])
})

test('подтверждение почты открывает онбординг', async ({ page }) => {
  const mock = createApiMock()
  mock.verifyStatus = 200
  await installApi(page, mock)

  await page.goto('/auth/verify?token=good')
  await expect(page).toHaveURL(/\/onboarding$/)
  await expect(page.getByRole('heading', { name: 'Онбординг' })).toBeVisible()
})

test('новый пароль по ссылке открывает кабинет', async ({ page }) => {
  const mock = createApiMock()
  mock.resetConfirmStatus = 200
  mock.onboardingCompleted = true
  await installApi(page, mock)

  await page.goto('/auth/reset?token=good')
  await page.getByLabel('Пароль').fill('abcd1234')
  await page.getByLabel('Подтверждение пароля').fill('abcd1234')
  await page.getByRole('button', { name: 'Сохранить пароль' }).click()

  await expect(page).toHaveURL(/\/chats$/)
  await expect(page.getByText('owner@shop.ru')).toBeVisible()
})
