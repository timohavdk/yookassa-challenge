import { useLocalStorage } from '@vueuse/core'

export const DRAFT_CHATS_KEY = 'drafts:/chats'

export function useChatDraft() {
  return useLocalStorage(DRAFT_CHATS_KEY, '', {
    writeDefaults: false,
    serializer: {
      read: value => value,
      write: value => value,
    },
  })
}
