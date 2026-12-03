import type { CatalogItemFields } from '#contracts'
import { z } from 'zod'
import { catalogItemIssues } from '#contracts'

/** Клиентская проверка позиции. Правила совпадают с контрактом бэкенда. */
export const catalogItemSchema = z.object({
  name: z.string(),
  description: z.string(),
  type: z.string(),
  price: z.string(),
  vatRate: z.string(),
}).superRefine((value, ctx) => {
  for (const issue of catalogItemIssues(value)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [issue.field],
      message: issue.message,
    })
  }
})

export const businessInfoSchema = z.object({
  name: z.string().trim().min(1, 'Укажите название'),
  description: z.string().trim(),
})

export function catalogRowErrors(row: CatalogItemFields): string[] {
  const parsed = catalogItemSchema.safeParse(row)
  if (parsed.success)
    return []
  const messages: string[] = []
  for (const issue of parsed.error.issues) {
    if (!messages.includes(issue.message))
      messages.push(issue.message)
  }
  return messages
}
