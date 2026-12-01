import type { SessionUser } from '../api/types'

export const RETURN_TO_KEY = 'returnTo'
export const DRAFT_CHATS_KEY = 'drafts:/chats'

function isSafeReturn(path: string) {
  return path.startsWith('/')
    && path !== '/'
    && !path.startsWith('//')
    && !path.startsWith('/auth')
    && !path.includes('://')
    && !path.includes('\\')
}

export function rememberReturnTo(path: string) {
  if (!import.meta.client || !isSafeReturn(path)) return
  localStorage.setItem(RETURN_TO_KEY, path)
}

export function consumeAppPath(user: SessionUser) {
  if (import.meta.client) {
    const returnTo = localStorage.getItem(RETURN_TO_KEY)
    if (returnTo && isSafeReturn(returnTo)) {
      localStorage.removeItem(RETURN_TO_KEY)
      return returnTo
    }
  }
  return user.onboardingCompleted ? '/chats' : '/onboarding'
}

export function clearReturnTo() {
  if (!import.meta.client) return
  localStorage.removeItem(RETURN_TO_KEY)
}
