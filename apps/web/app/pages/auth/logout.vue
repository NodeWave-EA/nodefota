<script setup lang="ts">
import { useAuthActions } from '~/composables/auth/use-auth-actions'

definePageMeta({
  layout: 'auth',
})

useSeoMeta({
  title: 'Signing Out | NODEFOTA',
})

const toast = useToast()
const route = useRoute()
const { signOut } = useAuthActions()

const status = ref<'signing-out' | 'signed-out' | 'error'>('signing-out')

async function performLogout() {
  status.value = 'signing-out'

  const scope = route.query.scope === 'global'
    ? 'global'
    : 'local'

  try {
    await signOut(scope, '/')
    status.value = 'signed-out'
    toast.add({
      title: 'Signed Out',
      description: 'Your operator session has been terminated.',
      color: 'success',
      icon: 'i-lucide-log-out',
    })
  }
  catch (err: any) {
    status.value = 'error'
    toast.add({
      title: 'Sign-Out Interrupted',
      description: err?.message || 'Unable to terminate operator session cleanly.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
}

onMounted(performLogout)
</script>

<template>
  <div class="-mx-4 flex flex-col overflow-hidden border-y border-default bg-default sm:mx-0 sm:rounded-xs sm:border">
    <!-- Top Header Tile -->
    <div class="flex flex-col gap-2 border-b border-default bg-elevated/40 p-5 sm:p-6">
      <div class="flex items-center justify-between">
        <span class="font-mono text-[10px] font-bold tracking-wider text-primary uppercase">
          OPERATOR SESSION // TERMINATE
        </span>
        <UBadge
          :color="status === 'error' ? 'error' : 'neutral'"
          variant="outline"
          size="xs"
          class="rounded-xs font-mono text-[10px]"
        >
          {{ status === 'error' ? 'Revocation Error' : 'Clearing Session' }}
        </UBadge>
      </div>
      <h1 class="font-sans text-xl font-bold text-highlighted sm:text-2xl">
        {{ status === 'error' ? 'Sign-out interrupted' : 'Signing you out...' }}
      </h1>
      <p class="font-sans text-xs text-muted leading-relaxed">
        Revoking local operator credentials and returning you to the NODEFOTA home page.
      </p>
    </div>

    <!-- Body -->
    <div class="flex flex-col gap-4 p-5 sm:p-6">
      <div v-if="status !== 'error'" class="flex items-center gap-3 rounded-xs border border-default bg-elevated/30 p-4">
        <UIcon name="i-lucide-loader-2" class="size-4 animate-spin text-primary" aria-hidden="true" />
        <span class="font-mono text-xs text-muted">
          Purging session tokens and redirecting to home...
        </span>
      </div>

      <div v-else class="flex flex-col gap-2 sm:flex-row">
        <UButton
          color="primary"
          variant="solid"
          size="sm"
          icon="i-lucide-refresh-cw"
          class="rounded-xs font-mono text-xs font-bold"
          @click="performLogout"
        >
          Retry Sign Out
        </UButton>
        <UButton
          to="/"
          color="neutral"
          variant="outline"
          size="sm"
          class="rounded-xs font-mono text-xs"
        >
          Return to Home
        </UButton>
      </div>
    </div>
  </div>
</template>
