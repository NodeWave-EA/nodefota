<script setup lang="ts">
import type { UserIdentity } from '@supabase/supabase-js'
import type { OAuthProvider } from '~/types/auth'
import { useAuthActions } from '~/composables/auth/use-auth-actions'
import { useAuthSession } from '~/composables/auth/use-auth-session'

definePageMeta({
  name: 'DashboardProfileConnections',
  layout: 'dashboard',
})

useSeoMeta({
  title: 'Connected Identities | NODEFOTA',
})

const toast = useToast()
const client = useSupabaseClient()
const { user } = useAuthSession()
const { linkOAuthIdentity, unlinkOAuthIdentity } = useAuthActions()

const busyProvider = ref<string | null>(null)
const loadingIdentities = ref(true)
const fetchedIdentities = ref<UserIdentity[]>([])

const providers: Array<{ id: OAuthProvider, label: string, icon: string, description: string }> = [
  {
    id: 'github',
    label: 'GitHub',
    icon: 'i-lucide-github',
    description: 'Link GitHub for SSO sign-in and firmware repository workflows.',
  },
  {
    id: 'google',
    label: 'Google',
    icon: 'i-lucide-google',
    description: 'Link your Google operator account for single sign-on.',
  },
]

async function loadIdentities() {
  loadingIdentities.value = true
  try {
    const { data, error } = await client.auth.getUserIdentities()
    if (!error && data?.identities) {
      fetchedIdentities.value = data.identities
      return
    }
    const { data: userData } = await client.auth.getUser()
    fetchedIdentities.value = userData?.user?.identities || []
  }
  finally {
    loadingIdentities.value = false
  }
}

onMounted(loadIdentities)

const identities = computed<UserIdentity[]>(() => {
  if (fetchedIdentities.value.length > 0)
    return fetchedIdentities.value
  return (user.value?.identities as UserIdentity[] | undefined) || []
})

const linkedProviderNames = computed<string[]>(() => {
  const names = new Set<string>(identities.value.map(i => i.provider))
  const appMeta = (user.value?.app_metadata || {}) as Record<string, any>
  if (typeof appMeta.provider === 'string')
    names.add(appMeta.provider)
  if (Array.isArray(appMeta.providers)) {
    for (const p of appMeta.providers) {
      if (typeof p === 'string')
        names.add(p)
    }
  }
  return Array.from(names)
})

function isProviderConnected(providerId: string) {
  return linkedProviderNames.value.includes(providerId)
}

function findIdentity(providerId: string) {
  return identities.value.find(i => i.provider === providerId)
}

async function handleConnect(provider: OAuthProvider) {
  busyProvider.value = provider
  try {
    await linkOAuthIdentity(provider)
  }
  catch (err: any) {
    toast.add({
      title: 'Connection Failed',
      description: err?.message || `Failed to link ${provider}.`,
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
    busyProvider.value = null
  }
}

async function handleDisconnect(provider: OAuthProvider) {
  const identity = findIdentity(provider)
  if (!identity) {
    await loadIdentities()
    toast.add({
      title: 'Identities Refreshed',
      description: 'Refresh complete. Try disconnecting again if multiple providers are linked.',
      color: 'warning',
      icon: 'i-lucide-alert-triangle',
    })
    return
  }

  if (linkedProviderNames.value.length <= 1) {
    toast.add({
      title: 'Cannot Unlink',
      description: 'You cannot unlink your only active authentication method.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
    return
  }

  busyProvider.value = provider
  try {
    await unlinkOAuthIdentity(identity)
    await loadIdentities()
    toast.add({
      title: 'Identity Disconnected',
      description: `Disconnected ${provider} identity.`,
      color: 'success',
      icon: 'i-lucide-check-circle-2',
    })
  }
  catch (err: any) {
    toast.add({
      title: 'Disconnect Failed',
      description: err?.message || `Failed to disconnect ${provider}.`,
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    busyProvider.value = null
  }
}
</script>

<template>
  <UDashboardPanel id="profile-connections">
    <template #header>
      <UDashboardNavbar title="Connected Identities">
        <template #leading>
          <UDashboardSidebarCollapse class="rounded-xs" />
        </template>

        <template #right>
          <AppThemeToggle />
        </template>
      </UDashboardNavbar>

      <DashboardProfileNav />
    </template>

    <template #body>
      <div class="w-full space-y-6">
        <div class="divide-y divide-default overflow-hidden rounded-xs border border-default bg-default">
          <div
            v-for="item in providers"
            :key="item.id"
            class="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
          >
            <div class="flex items-start gap-3.5">
              <div class="flex size-9 shrink-0 items-center justify-center rounded-xs border border-default bg-elevated text-highlighted">
                <UIcon :name="item.icon" class="size-4" aria-hidden="true" />
              </div>
              <div class="flex flex-col gap-1">
                <div class="flex items-center gap-2">
                  <span class="font-mono text-xs font-bold text-highlighted">{{ item.label }}</span>
                  <UBadge
                    :color="isProviderConnected(item.id) ? 'success' : 'neutral'"
                    variant="subtle"
                    size="xs"
                    class="rounded-xs font-mono text-[10px]"
                  >
                    {{ isProviderConnected(item.id) ? 'Connected' : 'Not Linked' }}
                  </UBadge>
                </div>
                <p class="font-sans text-xs text-muted">
                  {{ item.description }}
                </p>
              </div>
            </div>

            <div class="shrink-0">
              <UButton
                v-if="isProviderConnected(item.id)"
                color="error"
                variant="outline"
                size="xs"
                :loading="busyProvider === item.id || loadingIdentities"
                :disabled="linkedProviderNames.length <= 1"
                class="rounded-xs font-mono text-xs"
                @click="handleDisconnect(item.id)"
              >
                Disconnect
              </UButton>
              <UButton
                v-else
                color="primary"
                variant="outline"
                size="xs"
                :loading="busyProvider === item.id"
                class="rounded-xs font-mono text-xs font-bold"
                @click="handleConnect(item.id)"
              >
                Connect
              </UButton>
            </div>
          </div>
        </div>
      </div>
    </template>
  </UDashboardPanel>
</template>
