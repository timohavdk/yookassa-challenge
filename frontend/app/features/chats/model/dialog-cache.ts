import type { QueryClient } from '@tanstack/vue-query'
import type { DialogInvoiceView, DialogListResponse, DialogSummary, DialogView } from '~/shared/api/dialogs'

export const DIALOGS_KEY = ['dialogs'] as const
export const OPEN_DIALOGS_KEY = ['dialog'] as const

export function dialogKey(id: string) {
  return [...OPEN_DIALOGS_KEY, id] as const
}

export function storeSummary(queryClient: QueryClient, summary: DialogSummary) {
  queryClient.setQueryData<DialogListResponse>(DIALOGS_KEY, (current) => {
    if (!current)
      return current
    const others = current.dialogs.filter(dialog => dialog.id !== summary.id)
    const dialogs = [summary, ...others].sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? ''))
    return { dialogs }
  })
  queryClient.setQueryData<DialogView>(dialogKey(summary.id), current => current && { ...current, dialog: summary })
}

export function storeInvoices(queryClient: QueryClient, invoices: DialogInvoiceView[]) {
  const dialogIds = new Set(invoices.map(invoice => invoice.dialogId).filter(Boolean))
  for (const dialogId of dialogIds) {
    const incoming = invoices.filter(invoice => invoice.dialogId === dialogId)
    queryClient.setQueryData<DialogView>(dialogKey(dialogId), (current) => {
      if (!current)
        return current
      const byId = new Map(incoming.map(invoice => [invoice.id, invoice]))
      const merged = current.invoices.map(invoice => byId.get(invoice.id) ?? invoice)
      for (const invoice of incoming) {
        if (!current.invoices.some(item => item.id === invoice.id))
          merged.push(invoice)
      }
      return { ...current, invoices: merged }
    })
  }
}
