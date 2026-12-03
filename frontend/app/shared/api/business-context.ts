import type {
  BusinessContextView,
  CatalogPreviewResponse,
  SaveBusinessContextRequest,
  SaveBusinessContextResponse,
} from '#contracts'
import { apiFetch } from './client'

export function fetchBusinessContext() {
  return apiFetch<BusinessContextView>('/business/context')
}

export function saveBusinessContext(body: SaveBusinessContextRequest) {
  return apiFetch<SaveBusinessContextResponse>('/business/context', {
    method: 'PUT',
    body,
  })
}

export function previewCatalog(file: File) {
  const formData = new FormData()
  formData.append('file', file)
  return apiFetch<CatalogPreviewResponse>('/catalog/import/preview', {
    method: 'POST',
    formData,
  })
}
