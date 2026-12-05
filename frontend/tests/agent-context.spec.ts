import { Buffer } from 'node:buffer'
import { expect, test } from '@playwright/test'
import { createApiMock, installApi } from './support'

async function openSettings(page: import('@playwright/test').Page) {
  const mock = createApiMock()
  mock.authorized = true
  mock.onboardingCompleted = true
  await installApi(page, mock)
  await page.goto('/settings/agent')
  await expect(page.getByRole('heading', { name: 'Настройки агента' })).toBeVisible()
  await expectRemovedFieldsAbsent(page)
  return mock
}

async function fillBusiness(page: import('@playwright/test').Page) {
  await page.getByLabel('Название бизнеса').fill('Пекарня Север')
  await page.getByLabel('Описание бизнеса').fill('Торты на заказ')
}

async function expectRemovedFieldsAbsent(page: import('@playwright/test').Page) {
  await expect(page.getByLabel('Сфера деятельности')).toHaveCount(0)
  await expect(page.getByLabel('Сроки')).toHaveCount(0)
  await expect(page.getByLabel('Предоплата')).toHaveCount(0)
  await expect(page.getByLabel('Скидки')).toHaveCount(0)
  await expect(page.getByLabel('Единица измерения')).toHaveCount(0)
  await expect(page.getByRole('columnheader', { name: 'Единица' })).toHaveCount(0)
}

test('ручная позиция не добавляется без цены', async ({ page }) => {
  const mock = await openSettings(page)
  await fillBusiness(page)
  await page.getByLabel('Название позиции').fill('Медовик')
  await page.getByRole('button', { name: 'Добавить позицию' }).click()

  await expect(page.getByText('Укажите цену')).toBeVisible()
  await expect(page.getByLabel('Название позиции')).toHaveValue('Медовик')
  await expect(page.getByLabel(/Название, строка/)).toHaveCount(0)
  expect(mock.saveCalls).toBe(0)
})

test('CSV подсвечивает строку с ошибкой, пока её не исправят', async ({ page }) => {
  const mock = await openSettings(page)
  mock.previewRows = [
    {
      line: 2,
      name: 'Торт',
      description: 'Медовик',
      type: 'product',
      price: '',
      vatRate: '20',
      errors: ['Укажите цену'],
    },
  ]
  await fillBusiness(page)

  await page.getByLabel('CSV-файл').setInputFiles({
    name: 'catalog.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('name,description,type,price,vat\nТорт,Медовик,product,,20'),
  })

  const row = page.locator('tr[data-invalid="true"]')
  await expect(row).toBeVisible()
  await expect(row).toContainText('Укажите цену')
  await expect(page.getByRole('button', { name: 'Сохранить' })).toBeDisabled()
  expect(mock.saveCalls).toBe(0)

  await page.getByLabel('Цена, строка 2').fill('1500')
  await expect(page.locator('tr[data-invalid="true"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Сохранить' }).click()

  await expect.poll(() => mock.saveCalls).toBe(1)
  const catalog = (mock.lastSave?.catalog ?? []) as { name: string, price: string }[]
  expect(catalog).toEqual([
    expect.objectContaining({ name: 'Торт', price: '1500' }),
  ])
  expect(catalog[0]).not.toHaveProperty('unit')
  expect(mock.lastSave).not.toHaveProperty('activityField')
  expect(mock.lastSave).not.toHaveProperty('terms')
})

test('нераспознанный файл показывает ошибку и ссылку на шаблон', async ({ page }) => {
  const mock = await openSettings(page)
  mock.previewStatus = 422
  await page.getByLabel('CSV-файл').setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('это не каталог'),
  })

  await expect(page.getByRole('alert')).toHaveText('Файл не распознан')
  await expect(page.getByRole('link', { name: 'шаблон CSV' })).toHaveAttribute(
    'href',
    'http://localhost:3001/catalog/import/template',
  )
  expect(mock.previewCalls).toBe(1)
  expect(mock.saveCalls).toBe(0)
})

test('повторная загрузка CSV просит подтвердить замену каталога', async ({ page }) => {
  const mock = await openSettings(page)
  mock.previewRows = [
    {
      line: 2,
      name: 'Доставка',
      description: 'До двери',
      type: 'service',
      price: '500.00',
      vatRate: 'none',
      errors: [],
    },
  ]
  await page.getByLabel('Название позиции').fill('Медовик')
  await page.getByLabel('Цена', { exact: true }).fill('2500')
  await page.getByRole('button', { name: 'Добавить позицию' }).click()
  await expect(page.getByLabel('Название, строка 1')).toHaveValue('Медовик')

  const file = {
    name: 'catalog.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('name,description,type,price,vat\nДоставка,До двери,service,500,none'),
  }
  await page.getByLabel('CSV-файл').setInputFiles(file)
  await expect(page.getByRole('dialog')).toContainText('Файл заменит текущий каталог')
  expect(mock.previewCalls).toBe(0)

  await page.getByRole('button', { name: 'Отмена' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(mock.previewCalls).toBe(0)
  await expect(page.getByLabel('Название, строка 1')).toHaveValue('Медовик')

  await page.getByLabel('CSV-файл').setInputFiles(file)
  await page.getByRole('button', { name: 'Заменить' }).click()
  await expect.poll(() => mock.previewCalls).toBe(1)
  await expect(page.getByLabel('Название, строка 2')).toHaveValue('Доставка')
  await expect(page.getByLabel('Название, строка 1')).toHaveCount(0)
})

test('сохранение показывает индексацию, затем готовность контекста', async ({ page }) => {
  let release = () => {}
  const mock = await openSettings(page)
  mock.sseGate = new Promise((resolve) => {
    release = resolve
  })
  await fillBusiness(page)
  await page.getByRole('button', { name: 'Пропустить' }).click()
  await page.getByRole('button', { name: 'Сохранить' }).click()

  await expect(page.getByRole('status')).toHaveText('Индексируется')
  expect(mock.saveCalls).toBe(1)
  expect(mock.lastSave).toMatchObject({
    name: 'Пекарня Север',
    description: 'Торты на заказ',
    catalog: [],
  })
  expect(mock.lastSave).not.toHaveProperty('activityField')
  expect(mock.lastSave).not.toHaveProperty('terms')
  await expect.poll(() => mock.sseCalls).toBeGreaterThan(0)

  release()
  await expect(page.getByRole('status')).toHaveText('Контекст агента готов')
})

test('CSV после пропуска сохранённого каталога просит подтверждение', async ({ page }) => {
  const mock = await openSettings(page)
  await fillBusiness(page)
  await page.getByLabel('Название позиции').fill('Медовик')
  await page.getByLabel('Цена', { exact: true }).fill('2500')
  await page.getByRole('button', { name: 'Добавить позицию' }).click()
  await page.getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.getByRole('status')).toHaveText(/Индексируется|Контекст агента готов/)
  expect(mock.saveCalls).toBe(1)

  await page.getByRole('button', { name: 'Пропустить' }).click()
  await page.getByLabel('CSV-файл').setInputFiles({
    name: 'catalog.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('name,description,type,price,vat\n'),
  })
  await expect(page.getByRole('dialog')).toContainText('Файл заменит текущий каталог')
  expect(mock.previewCalls).toBe(0)
})

test('онбординг ведёт в разделы и не содержит форму контекста', async ({ page }) => {
  const mock = createApiMock()
  mock.authorized = true
  await installApi(page, mock)
  await page.goto('/onboarding')

  await expect(page.getByRole('heading', { name: 'Онбординг' })).toBeVisible()
  await expect(page.getByLabel('Название бизнеса')).toHaveCount(0)
  await expectRemovedFieldsAbsent(page)

  const sections = page.getByRole('navigation', { name: 'Разделы' })
  await expect(sections.getByRole('link', { name: 'Главная страница' })).toBeVisible()
  await expect(sections.getByRole('link', { name: 'Чаты' })).toBeVisible()
  await expect(sections.getByText('Настройки')).toBeVisible()
  await expect(sections.getByRole('link', { name: 'Контекст агента', exact: true })).toBeVisible()
  await expect(sections.getByRole('link', { name: 'Платежи' })).toBeVisible()
  await expect(sections.getByRole('link', { name: 'Платежи' })).not.toContainText('Скоро')
  await expect(sections.getByRole('link', { name: 'Чат-бот', exact: true })).toBeVisible()
  await expect(sections.getByRole('link', { name: 'Чат-бот', exact: true })).not.toContainText('Скоро')

  const steps = page.getByRole('navigation', { name: 'Шаги онбординга' })
  await expect(steps.getByRole('link')).toHaveCount(3)
  await expect(steps.getByRole('link', { name: 'Контекст агента' })).toBeVisible()
  await expect(steps.getByText('Будет в дальнейшем')).toHaveCount(0)

  await steps.getByRole('link', { name: 'Подключение ЮKassa' }).click()
  await expect(page.getByRole('heading', { name: 'Платежи' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Быстрый старт MCP' })).toBeVisible()
  await expect(page.getByText('пока недоступно')).toHaveCount(0)

  await sections.getByRole('link', { name: 'Чат-бот', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Чат-бот' })).toBeVisible()
  await expect(page.getByRole('link', { name: '@BotFather' })).toBeVisible()

  await sections.getByRole('link', { name: 'Контекст агента', exact: true }).click()
  await expect(page).toHaveURL(/\/settings\/agent$/)
  await expect(page.getByRole('heading', { name: 'Настройки агента' })).toBeVisible()
  await expectRemovedFieldsAbsent(page)

  await sections.getByRole('link', { name: 'Главная страница' }).click()
  await expect(page).toHaveURL(/\/onboarding$/)
  await expect(page.getByRole('heading', { name: 'Онбординг' })).toBeVisible()
})
