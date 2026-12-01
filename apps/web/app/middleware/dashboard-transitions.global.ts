import type { RouteLocationNormalized } from 'vue-router'

function isDashboardLayoutRoute(route: RouteLocationNormalized): boolean {
  return route.path === '/dashboard'
    || route.path.startsWith('/dashboard/')
    || route.meta.layout === 'dashboard'
}

export default defineNuxtRouteMiddleware((to, from) => {
  if (isDashboardLayoutRoute(to) || isDashboardLayoutRoute(from)) {
    to.meta.layoutTransition = false
    to.meta.pageTransition = false
  }
})
