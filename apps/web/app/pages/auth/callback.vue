<script setup lang="ts">
import { useAuthActions } from '~/composables/auth/use-auth-actions'
import { useAuthRedirect } from '~/composables/auth/use-auth-redirect'

definePageMeta({
  layout: 'auth',
})

useSeoMeta({
  title: 'Verifying Session | NODEFOTA',
})

const toast = useToast()
const nuxtApp = useNuxtApp()
const route = useRoute()
const user = useSupabaseUser()
const { getAuthenticatorAssuranceLevel } = useAuthActions()
const { redirectAfterAuth } = useAuthRedirect()

const hasError = ref(false)

if (import.meta.client) {
  watch(
    user,
    async (currentUser) => {
      if (!currentUser)
        return

      const next = typeof route.query.next === 'string'
        ? route.query.next
        : undefined

      const aal = await getAuthenticatorAssuranceLevel().catch(() => null)
      if (aal?.currentLevel !== 'aal2' && aal?.nextLevel === 'aal2') {
        await nuxtApp.runWithContext(() =>
          navigateTo({
            path: '/auth/verification',
            query: next
              ? { next }
              : undefined,
          }, { replace: true }),
        )
        return
      }

      await redirectAfterAuth(next || '/dashboard')
    },
    { immediate: true },
  )
}

onMounted(() => {
  if (typeof route.query.error_description === 'string') {
    hasError.value = true
    toast.add({
      title: 'Verification Failed',
      description: route.query.error_description,
      color: 'error',
      icon: 'i-lucide-shield-x',
    })
  }
})
</script>

<template>
  <div class="-mx-4 flex flex-col overflow-hidden border-y border-default bg-default sm:mx-0 sm:rounded-xs sm:border">
    <div class="flex items-center justify-between border-b border-default bg-elevated/40 px-5 py-3.5">
      <span class="font-mono text-[10px] font-bold tracking-wider text-primary uppercase">
        SESSION HANDSHAKE // CALLBACK
      </span>
      <UBadge
        :color="hasError ? 'error' : 'warning'"
        variant="outline"
        size="xs"
        class="rounded-xs font-mono text-[10px]"
      >
        {{ hasError ? 'Failed' : 'In Progress' }}
      </UBadge>
    </div>

    <div class="p-6">
      <div v-if="hasError" class="flex flex-col gap-4">
        <p class="font-sans text-xs leading-relaxed text-muted">
          The identity provider returned an authentication error. Return to the sign-in screen to try again.
        </p>
        <UButton
          to="/auth/login"
          color="neutral"
          variant="outline"
          size="md"
          block
          class="rounded-xs font-mono text-xs font-bold"
        >
          Back to Sign In
        </UButton>
      </div>

      <div v-else class="flex flex-col items-center gap-3 py-6 text-center">
        <UIcon name="i-lucide-loader-2" class="size-6 animate-spin text-primary" />
        <p class="font-mono text-xs font-bold text-highlighted">
          Verifying cryptographic session...
        </p>
        <p class="font-sans text-xs text-muted">
          Redirecting you to the control plane once token exchange completes.
        </p>
      </div>
    </div>
  </div>
</template>
