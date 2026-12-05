import { useLocalStorage } from '@vueuse/core'

export function draftKey(dialogId: string) {
  return `drafts:/chats/${dialogId}`
}

/** Черновик ответа клиенту переживает истечение сессии и перезагрузку. */
export function useChatDraft(dialogId: string) {
  return useLocalStorage(draftKey(dialogId), '', {
    writeDefaults: false,
    serializer: {
      read: value => value,
      write: value => value,
    },
  })
}
