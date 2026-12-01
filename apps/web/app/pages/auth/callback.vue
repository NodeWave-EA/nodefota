<script setup lang="ts">
import type { ParsedOAuthError } from '~/utils/oauth-errors'
import { useAuthActions } from '~/composables/auth/use-auth-actions'
import { useAuthRedirect } from '~/composables/auth/use-auth-redirect'
import { parseOAuthCallbackError } from '~/utils/oauth-errors'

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

const initialError = parseOAuthCallbackError(
  route.query as Record<string, any>,
  (import.meta.client
    ? window.location.hash
    : '') || route.hash,
)

const callbackError = ref<ParsedOAuthError | null>(initialError)
const handled = ref(false)
let timeoutId: ReturnType<typeof setTimeout> | null = null

const isSignedIn = computed(() => Boolean(user.value?.id || (user.value as any)?.sub))

const safeNext = computed(() => {
  const raw = route.query.next
  return typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//')
    ? raw
    : undefined
})

const fallbackDestination = computed(() => {
  if (isSignedIn.value) {
    return {
      path: safeNext.value || '/dashboard',
      hash: '',
    }
  }

  return {
    path: '/auth/login',
    query: safeNext.value && safeNext.value !== '/dashboard'
      ? { next: safeNext.value }
      : undefined,
    hash: '',
  }
})

const fallbackReturnLabel = computed(() =>
  isSignedIn.value
    ? 'Return to Console'
    : 'Back to Sign In',
)

function clearHandshakeTimeout() {
  if (timeoutId) {
    clearTimeout(timeoutId)
    timeoutId = null
  }
}

async function handleOAuthError(parsed: ParsedOAuthError) {
  if (handled.value)
    return
  handled.value = true
  clearHandshakeTimeout()
  callbackError.value = parsed

  toast.add({
    title: parsed.title,
    description: parsed.description,
    color: parsed.isCancellation ? 'warning' : 'error',
    icon: parsed.isCancellation ? 'i-lucide-circle-slash' : 'i-lucide-shield-x',
  })

  // Return automatically when user cancelled OR when an already-signed-in operator failed an in-app action (e.g. linkIdentity)
  if (parsed.isCancellation || isSignedIn.value) {
    await nuxtApp.runWithContext(() =>
      navigateTo(fallbackDestination.value, { replace: true }),
    )
  }
}

if (import.meta.client && !initialError) {
  watch(
    user,
    async (currentUser) => {
      if (!currentUser || handled.value || callbackError.value)
        return

      handled.value = true
      clearHandshakeTimeout()

      const aal = await getAuthenticatorAssuranceLevel().catch(() => null)
      if (aal?.currentLevel !== 'aal2' && aal?.nextLevel === 'aal2') {
        await nuxtApp.runWithContext(() =>
          navigateTo({
            path: '/auth/verification',
            query: safeNext.value
              ? { next: safeNext.value }
              : undefined,
            hash: '',
          }, { replace: true }),
        )
        return
      }

      await redirectAfterAuth(safeNext.value || '/dashboard')
    },
    { immediate: true },
  )
}

onMounted(() => {
  const parsed = initialError || parseOAuthCallbackError(
    route.query as Record<string, any>,
    window.location.hash || route.hash,
  )

  if (parsed) {
    handleOAuthError(parsed)
    return
  }

  timeoutId = setTimeout(() => {
    if (!handled.value && !isSignedIn.value) {
      handleOAuthError({
        code: 'handshake_timeout',
        title: 'Verification Timed Out',
        description: 'No valid authorization code or active session was received. Please try signing in again.',
        isCancellation: false,
      })
    }
  }, 8000)
})

onBeforeUnmount(clearHandshakeTimeout)
</script>

<template>
  <div class="-mx-4 flex flex-col overflow-hidden border-y border-default bg-default sm:mx-0 sm:rounded-xs sm:border">
    <div class="flex items-center justify-between border-b border-default bg-elevated/40 px-5 py-3.5">
      <span class="font-mono text-[10px] font-bold tracking-wider text-primary uppercase">
        SESSION HANDSHAKE // CALLBACK
      </span>
      <UBadge
        :color="callbackError ? (callbackError.isCancellation ? 'warning' : 'error') : 'warning'"
        variant="outline"
        size="xs"
        class="rounded-xs font-mono text-[10px]"
      >
        {{ callbackError ? (callbackError.isCancellation ? 'Cancelled' : 'Failed') : 'In Progress' }}
      </UBadge>
    </div>

    <div class="p-6">
      <div v-if="callbackError" class="flex flex-col gap-4">
        <div class="flex flex-col gap-1">
          <p class="font-mono text-xs font-bold text-highlighted">
            {{ callbackError.title }}
          </p>
          <p class="font-sans text-xs leading-relaxed text-muted">
            {{ callbackError.description }}
          </p>
        </div>

        <UButton
          :to="fallbackDestination"
          color="neutral"
          variant="outline"
          size="md"
          block
          class="rounded-xs font-mono text-xs font-bold"
        >
          {{ fallbackReturnLabel }}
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
