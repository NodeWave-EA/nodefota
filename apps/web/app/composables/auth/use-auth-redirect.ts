export function useAuthRedirect() {
  const nuxtApp = useNuxtApp()
  const redirectInfo = useSupabaseCookieRedirect()

  async function redirectAfterAuth(fallback = '/dashboard') {
    const savedPath = redirectInfo.pluck()
    await nuxtApp.runWithContext(() =>
      navigateTo(savedPath || fallback, { replace: true }),
    )
  }

  return { redirectAfterAuth }
}
