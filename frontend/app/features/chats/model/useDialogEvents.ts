import { useQueryClient } from '@tanstack/vue-query'
import { API_BASE } from '~/shared/api/client'
import { DIALOG_CHANGED_EVENT, DIALOG_EVENTS_PATH, dialogChangedEventSchema } from '~/shared/api/dialogs'
import { dialogKey, DIALOGS_KEY, OPEN_DIALOGS_KEY } from './dialog-cache'

function readEvent(raw: string) {
  try {
    const parsed = dialogChangedEventSchema.safeParse(JSON.parse(raw))
    return parsed.success
      ? parsed.data
      : null
  }
  catch {
    return null
  }
}

export function useDialogEvents() {
  const queryClient = useQueryClient()
  let source: EventSource | null = null
  let connectedOnce = false

  onMounted(() => {
    source = new EventSource(`${API_BASE}${DIALOG_EVENTS_PATH}`, { withCredentials: true })
    source.addEventListener('open', () => {
      if (connectedOnce) {
        void queryClient.invalidateQueries({ queryKey: DIALOGS_KEY })
        void queryClient.invalidateQueries({ queryKey: OPEN_DIALOGS_KEY })
      }
      connectedOnce = true
    })
    source.addEventListener(DIALOG_CHANGED_EVENT, (event) => {
      const changed = readEvent((event as MessageEvent<string>).data)
      if (!changed)
        return
      void queryClient.invalidateQueries({ queryKey: DIALOGS_KEY })
      void queryClient.invalidateQueries({
        queryKey: dialogKey(changed.dialogId),
      })
    })
  })

  onBeforeUnmount(() => {
    source?.close()
    source = null
  })
}
