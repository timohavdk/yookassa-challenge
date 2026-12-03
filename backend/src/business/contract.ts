/**
 * Контракт use-case «Заполнение контекста агента».
 * Frontend импортирует этот модуль через алиас `#contracts`.
 * Зеркало формы ответа агента: agent/contract.py.
 *
 * Цена хранится строкой с двумя знаками, чтобы не терять копейки на float.
 */

export const CATALOG_ITEM_TYPES = ['product', 'service'] as const
export type CatalogItemType = (typeof CATALOG_ITEM_TYPES)[number]

export const VAT_RATES = ['none', '0', '5', '7', '10', '20', '22'] as const
export type VatRate = (typeof VAT_RATES)[number]

export const CONTEXT_STATUSES = ['indexing', 'ready'] as const
export type ContextStatus = (typeof CONTEXT_STATUSES)[number]

export const CATALOG_TEMPLATE_PATH = '/catalog/import/template'
export const CONTEXT_READY_EVENT = 'context-ready'

export const CATALOG_TEMPLATE_CSV = [
  'name,description,type,price,vat',
  'Доставка,Доставка заказа,service,500,none',
  '',
].join('\n')

export interface CatalogItemInput {
  name: string
  description: string
  type: CatalogItemType
  price: string
  vatRate: VatRate
}

export interface CatalogItemView extends CatalogItemInput {
  id: string
}

export interface CatalogItemFields {
  name: string
  description: string
  type: string
  price: string
  vatRate: string
}

export interface CatalogIssue {
  field: 'name' | 'type' | 'price' | 'vatRate'
  message: string
}

export interface SaveBusinessContextRequest {
  name: string
  description: string
  catalog: CatalogItemInput[]
}

export interface SaveBusinessContextResponse {
  status: 'indexing'
  version: number
}

export interface CatalogPreviewRow {
  line: number
  name: string
  description: string
  type: string
  price: string
  vatRate: string
  errors: string[]
}

export interface CatalogPreviewResponse {
  rows: CatalogPreviewRow[]
}

export interface BusinessContextView {
  status: 'empty' | ContextStatus
  version: number | null
  readyVersion: number | null
  name: string
  description: string
  catalog: CatalogItemView[]
}

export interface ContextReadyEvent {
  status: 'ready'
  version: number
}

/** Форма, которую агент читает из готовой версии контекста. */
export interface AgentRetrieval {
  businessId: string
  version: number | null
  usingStaleContext: boolean
  catalogEmpty: boolean
  notices: string[]
  passages: string[]
}

export function emptyContextView(): BusinessContextView {
  return {
    status: 'empty',
    version: null,
    readyVersion: null,
    name: '',
    description: '',
    catalog: [],
  }
}

export function canonicalPrice(value: string): string | null {
  const normalized = value.trim().replace(/\s+/g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null
  const [whole] = normalized.split('.')
  if (!whole || whole.length > 10) return null
  const amount = Number(normalized)
  if (!Number.isFinite(amount) || amount < 0) return null
  return amount.toFixed(2)
}

export function priceError(value: string): string | null {
  if (!value.trim()) return 'Укажите цену'
  if (canonicalPrice(value) === null) return 'Неверный формат цены'
  return null
}

export function normalizeType(value: string): string {
  const token = value.trim().toLowerCase()
  if (token === 'product' || token === 'товар' || token === 'товары') return 'product'
  if (token === 'service' || token === 'услуга' || token === 'услуги') return 'service'
  return value.trim()
}

export function normalizeVat(value: string): string {
  const token = value.trim().toLowerCase().replace('%', '').replace(/\s+/g, '')
  if (token === 'none' || token === 'безндс' || token === 'нет' || token === 'no' || token === '-' || token === '—') {
    return 'none'
  }
  if ((VAT_RATES as readonly string[]).includes(token)) return token
  return value.trim()
}

export function interpretCatalogFields(raw: CatalogItemFields): CatalogItemFields {
  return {
    name: raw.name.trim(),
    description: raw.description.trim(),
    type: normalizeType(raw.type),
    price: canonicalPrice(raw.price) ?? raw.price.trim(),
    vatRate: normalizeVat(raw.vatRate),
  }
}

export function catalogItemIssues(input: CatalogItemFields): CatalogIssue[] {
  const issues: CatalogIssue[] = []
  if (!input.name.trim()) issues.push({ field: 'name', message: 'Укажите название' })
  if (input.type !== 'product' && input.type !== 'service') {
    issues.push({ field: 'type', message: 'Выберите тип: товар или услуга' })
  }
  const priceMessage = priceError(input.price)
  if (priceMessage) issues.push({ field: 'price', message: priceMessage })
  if (!(VAT_RATES as readonly string[]).includes(input.vatRate)) {
    issues.push({ field: 'vatRate', message: 'Укажите ставку НДС' })
  }
  return issues
}

export function isCatalogItemInput(input: CatalogItemFields): input is CatalogItemInput {
  return catalogItemIssues(input).length === 0
}
