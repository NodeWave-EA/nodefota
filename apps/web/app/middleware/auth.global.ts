import type { RouteLocationNormalized } from 'vue-router'
import { parseOAuthCallbackError } from '~/utils/oauth-errors'

const ALLOWED_AUTHENTICATED_AUTH_ROUTES = new Set([
  '/auth/callback',
  '/auth/logout',
  '/auth/reset-password',
  '/auth/verification',
])

const SESSION_REQUIRED_AUTH_REDIRECTS: Record<string, string> = {
  '/auth/reset-password': '/auth/forgot-password',
  '/auth/verification': '/auth/login',
}

function getSafeNextPath(rawNext: unknown): string {
  if (typeof rawNext !== 'string')
    return '/dashboard'
  return rawNext.startsWith('/') && !rawNext.startsWith('//')
    ? rawNext
    : '/dashboard'
}

function matchesRoutePrefix(path: string, base: string): boolean {
  return path === base || path.startsWith(`${base}/`)
}

async function checkAuthenticated(): Promise<boolean> {
  const user = useSupabaseUser()
  if (user.value?.id || (user.value as any)?.sub)
    return true

  const client = useSupabaseClient()
  const { data } = await client.auth.getSession().catch(() => ({ data: null }))
  return Boolean(data?.session?.user)
}

async function needsAal2StepUp(): Promise<boolean> {
  const client = useSupabaseClient()
  const { data: aal } = await client.auth.mfa.getAuthenticatorAssuranceLevel().catch(() => ({ data: null }))
  return aal?.currentLevel !== 'aal2' && aal?.nextLevel === 'aal2'
}

async function handleDashboardRoute(to: RouteLocationNormalized, isAuthenticated: boolean) {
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
}

async function handleAuthRoute(to: RouteLocationNormalized, isAuthenticated: boolean) {
  if (!isAuthenticated) {
    const fallbackPath = SESSION_REQUIRED_AUTH_REDIRECTS[to.path]
    if (fallbackPath) {
      return navigateTo({ path: fallbackPath }, { replace: true })
    }
    return
  }

  if (ALLOWED_AUTHENTICATED_AUTH_ROUTES.has(to.path))
    return

  const safeNext = getSafeNextPath(to.query.next)

  if (await needsAal2StepUp()) {
    return navigateTo({
      path: '/auth/verification',
      query: { next: safeNext },
    }, { replace: true })
  }

  return navigateTo(safeNext, { replace: true })
}

export default defineNuxtRouteMiddleware(async (to) => {
  // Catch OAuth errors when GoTrue falls back to Site URL (e.g. GitHub bad_oauth_state on `/`)
  if (to.path !== '/auth/callback') {
    const oauthErr = parseOAuthCallbackError(to.query as Record<string, any>, to.hash)
    if (oauthErr) {
      return navigateTo({
        path: '/auth/callback',
        query: to.query,
        hash: to.hash,
      }, { replace: true })
    }
  }

  const isDashboard = matchesRoutePrefix(to.path, '/dashboard')
  const isAuth = matchesRoutePrefix(to.path, '/auth')

  if (!isDashboard && !isAuth)
    return

  const isAuthenticated = await checkAuthenticated()

  return isDashboard
    ? handleDashboardRoute(to, isAuthenticated)
    : handleAuthRoute(to, isAuthenticated)
})
