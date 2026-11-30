export default defineNuxtRouteMiddleware((to, from) => {
  const isDashboardRoute = (route: typeof to) =>
    route.path === '/dashboard'
    || route.path.startsWith('/dashboard/')
    || route.meta.layout === 'dashboard'

  if (isDashboardRoute(to) || isDashboardRoute(from)) {
    to.meta.layoutTransition = false
    to.meta.pageTransition = false
  }
})
