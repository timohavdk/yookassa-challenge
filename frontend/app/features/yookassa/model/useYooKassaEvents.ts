import { useQueryClient } from '@tanstack/vue-query'
import { API_BASE } from '~/shared/api/client'
import { YOOKASSA_CHANGED_EVENT, YOOKASSA_EVENTS_PATH, YOOKASSA_QUERY_KEY, yooKassaChangedEventSchema } from '~/shared/api/yookassa'

function readEvent(raw: string) {
  try {
    const parsed = yooKassaChangedEventSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : null
  }
  catch {
    return null
  }
}

export function useYooKassaEvents() {
  const queryClient = useQueryClient()
  let source: EventSource | null = null

  onMounted(() => {
    source = new EventSource(`${API_BASE}${YOOKASSA_EVENTS_PATH}`, { withCredentials: true })
    source.addEventListener(YOOKASSA_CHANGED_EVENT, (event) => {
      if (!readEvent((event as MessageEvent<string>).data))
        return
      void queryClient.invalidateQueries({ queryKey: YOOKASSA_QUERY_KEY })
      void queryClient.invalidateQueries({
        queryKey: ['onboarding-status'],
      })
    })
  })

  onBeforeUnmount(() => {
    source?.close()
    source = null
  })
}
