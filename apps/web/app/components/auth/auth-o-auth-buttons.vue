<script setup lang="ts">
import type { OAuthProvider } from '~/types/auth'
import { useAuthActions } from '~/composables/auth/use-auth-actions'

defineOptions({
  name: 'AuthOAuthButtons',
})

const props = withDefaults(defineProps<{
  disabled?: boolean
  next?: string
}>(), {
  disabled: false,
  next: '/dashboard',
})

const emit = defineEmits<{
  error: [message: string]
}>()

const { signInWithOAuth } = useAuthActions()
const loadingProvider = ref<OAuthProvider | null>(null)
let resetTimer: ReturnType<typeof setTimeout> | null = null

function resetState() {
  loadingProvider.value = null
  if (resetTimer) {
    clearTimeout(resetTimer)
    resetTimer = null
  }
}

function handlePageShow(event: PageTransitionEvent) {
  if (event.persisted) {
    resetState()
  }
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible' && loadingProvider.value) {
    resetState()
  }
}

onMounted(() => {
  window.addEventListener('pageshow', handlePageShow)
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onBeforeUnmount(() => {
  window.removeEventListener('pageshow', handlePageShow)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  resetState()
})

async function handleOAuth(provider: OAuthProvider) {
  if (props.disabled || loadingProvider.value)
    return

  loadingProvider.value = provider
  try {
    await signInWithOAuth(provider, props.next)

    // Fallback reset in case navigation is blocked or user returns without full reload
    resetTimer = setTimeout(() => {
      loadingProvider.value = null
    }, 4000)
  }
  catch (err: any) {
    resetState()
    emit('error', err?.message || `Failed to initiate ${provider} sign-in.`)
  }
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="grid grid-cols-2 gap-2.5">
      <UButton
        type="button"
        color="neutral"
        variant="outline"
        size="md"
        icon="i-simple-icons-google"
        :loading="loadingProvider === 'google'"
        :disabled="disabled || (loadingProvider !== null && loadingProvider !== 'google')"
        block
        class="rounded-xs font-mono text-xs font-bold"
        @click="handleOAuth('google')"
      >
        Google
      </UButton>

      <UButton
        type="button"
        color="neutral"
        variant="outline"
        size="md"
        icon="i-simple-icons-github"
        :loading="loadingProvider === 'github'"
        :disabled="disabled || (loadingProvider !== null && loadingProvider !== 'github')"
        block
        class="rounded-xs font-mono text-xs font-bold"
        @click="handleOAuth('github')"
      >
        GitHub
      </UButton>
    </div>

    <div class="relative flex items-center py-1">
      <div class="grow border-t border-default" />
      <span class="mx-3 shrink font-mono text-[10px] tracking-wider text-muted uppercase">
        OR CONTINUE WITH EMAIL
      </span>
      <div class="grow border-t border-default" />
    </div>
  </div>
</template>
