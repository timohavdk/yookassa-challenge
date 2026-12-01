import type { SessionUser } from '~/shared/api/types'
import { useSessionStore } from '~/entities/session'
import { fetchMe } from '~/shared/api/auth'
import { ApiError } from '~/shared/api/client'
import { consumeAppPath, rememberReturnTo } from '~/shared/lib/navigation'

type SessionResult
  = | { status: 'user', user: SessionUser }
    | { status: 'guest' }
    | { status: 'unavailable' }

async function resolveSession(): Promise<SessionResult> {
  try {
    const user = await fetchMe()
    if (!user || typeof user.email !== 'string')
      return { status: 'unavailable' }
    return {
      status: 'user',
      user: {
        email: user.email,
        onboardingCompleted: Boolean(user.onboardingCompleted),
      },
    }
  }
  catch (error) {
    if (error instanceof ApiError && error.status === 401)
      return { status: 'guest' }
    return { status: 'unavailable' }
  }
}

export default defineNuxtRouteMiddleware(async (to) => {
  const session = useSessionStore()
  const result = await resolveSession()
  const isAuthPage = to.path.startsWith('/auth')

  if (result.status === 'user') {
    session.setUser(result.user)
    if (to.path === '/' || isAuthPage) {
      const target = consumeAppPath(result.user)
      if (target !== to.fullPath)
        return navigateTo(target)
    }
    return
  }

  session.setUser(null)

  if (isAuthPage)
    return

  if (result.status === 'guest' || result.status === 'unavailable') {
    if (result.status === 'guest')
      rememberReturnTo(to.fullPath)
    if (result.status === 'unavailable' && to.path !== '/')
      rememberReturnTo(to.fullPath)
    if (to.path !== '/auth/login')
      return navigateTo('/auth/login')
  }
})
