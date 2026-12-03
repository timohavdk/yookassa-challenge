import type { SessionUser } from '../api/types'

export const RETURN_TO_KEY = 'returnTo'

function isSafeReturn(path: string) {
  return path.startsWith('/')
    && path !== '/'
    && !path.startsWith('//')
    && !path.startsWith('/auth')
    && !path.includes('://')
    && !path.includes('\\')
}

export function rememberReturnTo(path: string) {
  if (!import.meta.client || !isSafeReturn(path))
    return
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
  if (!import.meta.client)
    return
  localStorage.removeItem(RETURN_TO_KEY)
}

export interface AppNavLink {
  label: string
  to: string
  later?: boolean
}

export interface AppNavGroup {
  label: string
  children: AppNavLink[]
}

export type AppNavEntry = AppNavLink | AppNavGroup

export function isNavGroup(item: AppNavEntry): item is AppNavGroup {
  return 'children' in item
}

export const appNav: AppNavEntry[] = [
  { label: 'Главная страница', to: '/onboarding' },
  { label: 'Чаты', to: '/chats' },
  {
    label: 'Настройки',
    children: [
      { label: 'Контекст агента', to: '/settings/agent' },
      { label: 'ЮKassa', to: '/connect/yookassa', later: true },
      { label: 'Telegram', to: '/connect/telegram', later: true },
    ],
  },
]
