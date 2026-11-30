const ALLOWED_AUTHENTICATED_AUTH_ROUTES = new Set([
  '/auth/callback',
  '/auth/logout',
  '/auth/reset-password',
  '/auth/verification',
])

function getSafeNextPath(rawNext: unknown): string {
  if (typeof rawNext !== 'string')
    return '/dashboard'
  return rawNext.startsWith('/') && !rawNext.startsWith('//')
    ? rawNext
    : '/dashboard'
}

async function checkAuthenticated(): Promise<boolean> {
  const user = useSupabaseUser()
  if (user.value?.id || (user.value as any)?.sub)
    return true

  const client = useSupabaseClient()
  const { data } = await client.auth.getSession()
  return Boolean(data?.session?.user)
}

async function needsAal2StepUp(): Promise<boolean> {
  const client = useSupabaseClient()
  const { data: aal } = await client.auth.mfa.getAuthenticatorAssuranceLevel()
  return aal?.currentLevel !== 'aal2' && aal?.nextLevel === 'aal2'
}

export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server)
    return

  const isDashboardRoute = to.path === '/dashboard' || to.path.startsWith('/dashboard/')
  const isAuthRoute = to.path === '/auth' || to.path.startsWith('/auth/')

  if (!isDashboardRoute && !isAuthRoute)
    return

  const isAuthenticated = await checkAuthenticated()

  if (isDashboardRoute) {
    if (!isAuthenticated) {
      return navigateTo({
        path: '/auth/login',
        query: { next: to.fullPath },
      }, { replace: true })
    }

    if (await needsAal2StepUp()) {
      return navigateTo({
        path: '/auth/verification',
        query: { next: to.fullPath },
      }, { replace: true })
    }

    return
  }

  if (!isAuthenticated || ALLOWED_AUTHENTICATED_AUTH_ROUTES.has(to.path))
    return

  const safeNext = getSafeNextPath(to.query.next)

  if (await needsAal2StepUp()) {
    return navigateTo({
      path: '/auth/verification',
      query: { next: safeNext },
    }, { replace: true })
  }

  return navigateTo(safeNext, { replace: true })
})
