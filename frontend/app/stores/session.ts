import { defineStore } from 'pinia'
import type { SessionUser } from '~/shared/api/types'

export const useSessionStore = defineStore('session', () => {
  const user = ref<SessionUser | null>(null)

  function setUser(value: SessionUser | null) {
    user.value = value
  }

  return { user, setUser }
})
