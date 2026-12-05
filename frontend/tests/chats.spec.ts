import type { Page } from '@playwright/test'
import type { ApiMock } from './support'
import { expect, test } from '@playwright/test'
import { createApiMock, dialogMock, installApi } from './support'

function connectedMock() {
  const mock = createApiMock()
  mock.authorized = true
  mock.onboardingCompleted = true
  mock.botStatus = 'connected'
  return mock
}

function withClients(mock: ApiMock) {
  mock.dialogs = [
    dialogMock('d-anna', 'Анна', '2026-01-15T10:00:00.000Z', [
      { text: '/start' },
      { direction: 'out', text: 'Здравствуйте! Что хотите заказать?' },
      { media: 'photo', text: 'Вот такой торт' },
      { media: 'voice' },
    ], {
      invoices: [
        {
          id: 'inv-1',
          description: 'Торт Медовик',
          amount: '2500.00',
          status: 'paid',
          createdAt: '2026-01-14T10:00:00.000Z',
        },
      ],
    }),
    dialogMock('d-boris', 'Борис', '2026-01-15T10:05:00.000Z', [
      { text: 'Добрый день' },
      { text: 'Нужен торт на субботу' },
    ], { unreadCount: 2 }),
  ]
  return mock
}

function dialogList(page: Page) {
  return page.getByRole('navigation', { name: 'Диалоги' })
}

function openDialog(page: Page) {
  return page.getByRole('region', { name: 'Открытый диалог' })
}

test('без бота вместо списка диалогов — призыв подключить бота', async ({ page }) => {
  const mock = createApiMock()
  mock.authorized = true
  mock.onboardingCompleted = true
  await installApi(page, mock)
  await page.goto('/chats')

  await expect(page.getByRole('heading', { name: 'Чаты' })).toBeVisible()
  await expect(page.getByText('Подключите чат-бота, чтобы клиенты могли вам писать')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Подключить чат-бота' })).toHaveAttribute('href', '/connect/telegram')
  await expect(dialogList(page)).toHaveCount(0)
})

test('бот подключён, диалогов нет — ссылка на бота для клиентов', async ({ page }) => {
  const mock = connectedMock()
  await installApi(page, mock)
  await page.goto('/chats')

  await expect(page.getByText('Диалогов пока нет')).toBeVisible()
  await expect(page.getByRole('link', { name: 't.me/sever_bot' })).toHaveAttribute('href', 'https://t.me/sever_bot')
})

test('список диалогов, открытый диалог и ответ клиенту', async ({ page }) => {
  const mock = withClients(connectedMock())
  await installApi(page, mock)
  await page.goto('/chats')

  const list = dialogList(page)
  await expect(list.getByRole('link')).toHaveCount(2)
  await expect(list.getByRole('link').nth(0)).toContainText('Борис')
  await expect(list.getByRole('link').nth(0)).toContainText('Нужен торт на субботу')
  await expect(list.getByRole('link').nth(1)).toContainText('Анна')
  await expect(list.getByRole('link').nth(1)).toContainText('[Голосовое сообщение]')
  await expect(list.getByLabel('Непрочитанных: 2')).toBeVisible()
  await expect(page.getByText('Выберите диалог слева')).toBeVisible()
  await expect(page.getByLabel('Сообщение клиенту')).toHaveCount(0)

  await list.getByRole('link', { name: /Анна/ }).click()
  await expect(page).toHaveURL(/\/chats\?dialog=d-anna$/)
  const chat = openDialog(page)
  await expect(chat.getByRole('heading', { name: 'Анна' })).toBeVisible()
  await expect(chat.getByRole('link', { name: '@anna' })).toHaveAttribute('href', 'https://t.me/anna')
  const messages = chat.getByRole('list', { name: 'Сообщения' }).getByRole('listitem')
  await expect(messages).toHaveCount(4)
  await expect(messages.nth(0)).toContainText('/start')
  await expect(messages.nth(1)).toContainText('Здравствуйте! Что хотите заказать?')
  await expect(messages.nth(1)).toContainText('Доставлено')
  await expect(messages.nth(2)).toContainText('[Фото]')
  await expect(messages.nth(2)).toContainText('Вот такой торт')
  await expect(messages.nth(3)).toHaveText(/\[Голосовое сообщение\]/)
  const invoices = chat.getByRole('region', { name: 'Счета клиента' })
  await expect(invoices).toContainText('Торт Медовик')
  await expect(invoices).toContainText('Оплачен')
  await expect(chat.getByRole('button', { name: 'AI' })).toBeVisible()
  await expect(chat.getByLabel('Сообщение клиенту')).toBeVisible()

  await list.getByRole('link', { name: /Борис/ }).click()
  await expect(page).toHaveURL(/dialog=d-boris$/)
  await expect.poll(() => mock.readCalls).toContain('d-boris')
  await expect(list.getByLabel('Непрочитанных: 2')).toHaveCount(0)
  await expect(chat.getByRole('region', { name: 'Счета клиента' })).toContainText('Счетов пока нет')

  await chat.getByLabel('Сообщение клиенту').fill('Добрый день! На какой вес?')
  await chat.getByRole('button', { name: 'Отправить' }).click()
  await expect(messages.last()).toContainText('Добрый день! На какой вес?')
  await expect(messages.last()).toContainText('Доставлено')
  await expect(chat.getByLabel('Сообщение клиенту')).toHaveValue('')
  expect(mock.sentMessages).toEqual([
    { dialogId: 'd-boris', text: 'Добрый день! На какой вес?' },
  ])
  await expect(list.getByRole('link').nth(0)).toContainText('Добрый день! На какой вес?')
})

test('черновик ответа переживает перезагрузку страницы', async ({ page }) => {
  const mock = withClients(connectedMock())
  await installApi(page, mock)
  await page.goto('/chats?dialog=d-anna')

  await openDialog(page).getByLabel('Сообщение клиенту').fill('Торт будет готов в субботу')
  await page.reload()
  await expect(openDialog(page).getByLabel('Сообщение клиенту')).toHaveValue('Торт будет готов в субботу')

  await dialogList(page).getByRole('link', { name: /Борис/ }).click()
  await expect(openDialog(page).getByLabel('Сообщение клиенту')).toHaveValue('')
})

test('сессия истекла при ответе — после входа тот же диалог и черновик', async ({ page }) => {
  const mock = withClients(connectedMock())
  mock.loginStatus = 200
  await installApi(page, mock)
  await page.goto('/chats?dialog=d-anna')

  await openDialog(page).getByLabel('Сообщение клиенту').fill('Торт готов, можно забирать')
  mock.authorized = false
  await openDialog(page).getByRole('button', { name: 'Отправить' }).click()
  await expect(page.getByRole('heading', { name: 'Вход' })).toBeVisible()
  expect(mock.sentMessages).toEqual([])

  await page.getByLabel('Email').fill('owner@shop.ru')
  await page.getByLabel('Пароль').fill('abcd1234')
  await page.getByRole('button', { name: 'Войти' }).click()
  await expect(page).toHaveURL(/\/chats\?dialog=d-anna$/)
  await expect(openDialog(page).getByLabel('Сообщение клиенту')).toHaveValue('Торт готов, можно забирать')
})

test('клиент заблокировал бота — видно, что доставка невозможна', async ({ page }) => {
  const mock = withClients(connectedMock())
  mock.replyFailure = 'blocked'
  await installApi(page, mock)
  await page.goto('/chats?dialog=d-anna')

  const chat = openDialog(page)
  await chat.getByLabel('Сообщение клиенту').fill('Вы тут?')
  await chat.getByRole('button', { name: 'Отправить' }).click()
  const last = chat.getByRole('list', { name: 'Сообщения' }).getByRole('listitem').last()
  await expect(last).toContainText('Вы тут?')
  await expect(last).toContainText('Не доставлено')
  await expect(last).toContainText('Клиент заблокировал бота, доставка невозможна')
})

test('новые сообщения приходят без перезагрузки', async ({ page }) => {
  let release = () => {}
  const mock = withClients(connectedMock())
  mock.dialogEventsGate = new Promise((resolve) => {
    release = resolve
  })
  await installApi(page, mock)
  await page.goto('/chats?dialog=d-anna')

  const list = dialogList(page)
  const chat = openDialog(page)
  await expect(chat.getByRole('list', { name: 'Сообщения' }).getByRole('listitem')).toHaveCount(4)
  await expect.poll(() => mock.dialogEventsCalls).toBeGreaterThan(0)
  const readsBefore = mock.readCalls.filter(id => id === 'd-anna').length

  mock.dialogs.push(dialogMock('d-vera', 'Вера', '2026-01-15T10:10:00.000Z', [
    { text: 'Есть эклеры?' },
  ], { unreadCount: 1 }))
  const anna = mock.dialogs.find(dialog => dialog.id === 'd-anna')
  anna?.messages.push({
    id: 'd-anna-new',
    direction: 'in',
    text: 'Можно забрать к 18:00?',
    media: null,
    status: 'received',
    failure: null,
    createdAt: '2026-01-15T10:11:00.000Z',
  })
  if (anna) {
    anna.lastMessageAt = '2026-01-15T10:11:00.000Z'
    anna.unreadCount = 1
  }
  mock.dialogEvents = [
    { dialogId: 'd-vera' },
    { dialogId: 'd-anna' },
  ]
  release()

  await expect(list.getByRole('link').nth(0)).toContainText('Анна')
  await expect(list.getByRole('link').nth(1)).toContainText('Вера')
  await expect(list.getByRole('link', { name: /Вера/ }).getByLabel('Непрочитанных: 1')).toBeVisible()
  await expect(chat.getByRole('list', { name: 'Сообщения' }).getByRole('listitem').last())
    .toContainText('Можно забрать к 18:00?')
  await expect.poll(() => mock.readCalls.filter(id => id === 'd-anna').length).toBeGreaterThan(readsBefore)
})

test('бот отключён — история видна, отправка недоступна', async ({ page }) => {
  const mock = withClients(connectedMock())
  mock.botStatus = 'disconnected'
  await installApi(page, mock)
  await page.goto('/chats?dialog=d-anna')

  await expect(page.getByText('Бот отключён, новые сообщения не приходят и ответить нельзя')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Подключить чат-бота' })).toHaveAttribute('href', '/connect/telegram')
  await expect(dialogList(page).getByRole('link')).toHaveCount(2)
  const chat = openDialog(page)
  await expect(chat.getByRole('list', { name: 'Сообщения' }).getByRole('listitem')).toHaveCount(4)
  await expect(chat.getByLabel('Сообщение клиенту')).toBeDisabled()
  await expect(chat.getByRole('button', { name: 'Отправить' })).toBeDisabled()
})
