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
const { user, refreshSession } = useAuthSession()
const { linkOAuthIdentity, unlinkOAuthIdentity } = useAuthActions()

const busyProvider = ref<string | null>(null)
const loadingIdentities = ref(true)
const hasLoadedOnce = ref(false)
const fetchedIdentities = ref<UserIdentity[]>([])
let connectResetTimer: ReturnType<typeof setTimeout> | null = null

const providers: Array<{ id: OAuthProvider, label: string, icon: string, description: string }> = [
  {
    id: 'github',
    label: 'GitHub',
    icon: 'i-simple-icons-github',
    description: 'Link GitHub for SSO sign-in and firmware repository workflows.',
  },
  {
    id: 'google',
    label: 'Google',
    icon: 'i-simple-icons-google',
    description: 'Link your Google operator account for single sign-on.',
  },
]

function resetConnectState() {
  busyProvider.value = null
  if (connectResetTimer) {
    clearTimeout(connectResetTimer)
    connectResetTimer = null
  }
}

function handlePageShow(event: PageTransitionEvent) {
  if (event.persisted) {
    resetConnectState()
  }
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible' && busyProvider.value) {
    resetConnectState()
  }
}

async function loadIdentities() {
  loadingIdentities.value = true
  try {
    const { data, error } = await client.auth.getUserIdentities()
    if (!error && data?.identities) {
      fetchedIdentities.value = data.identities
      hasLoadedOnce.value = true
      return
    }
    const { data: userData } = await client.auth.getUser()
    fetchedIdentities.value = userData?.user?.identities || []
    hasLoadedOnce.value = true
  }
  finally {
    loadingIdentities.value = false
  }
}

onMounted(() => {
  loadIdentities()
  window.addEventListener('pageshow', handlePageShow)
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onBeforeUnmount(() => {
  window.removeEventListener('pageshow', handlePageShow)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  resetConnectState()
})

const identities = computed<UserIdentity[]>(() => {
  if (hasLoadedOnce.value)
    return fetchedIdentities.value
  return (user.value?.identities as UserIdentity[] | undefined) || []
})

const linkedProviderNames = computed<string[]>(() => {
  if (hasLoadedOnce.value) {
    return Array.from(new Set(fetchedIdentities.value.map(i => i.provider)))
  }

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

function getIdentityDetails(providerId: string) {
  const identity = findIdentity(providerId)
  if (!identity)
    return null

  const meta = (identity.identity_data || {}) as Record<string, any>
  const username = meta.user_name || meta.preferred_username || meta.login || null
  const fullName = meta.full_name || meta.name || null
  const email = meta.email || null
  const avatarUrl = meta.avatar_url || meta.picture || null
  const providerUid = meta.sub || meta.provider_id || identity.id || null

  return {
    avatarUrl: typeof avatarUrl === 'string'
      ? avatarUrl
      : null,
    displayName: typeof fullName === 'string'
      ? fullName
      : null,
    handle: typeof username === 'string'
      ? `@${username.replace(/^@/, '')}`
      : null,
    email: typeof email === 'string'
      ? email
      : null,
    providerUid: providerUid
      ? String(providerUid)
      : null,
    linkedAt: identity.created_at
      ? new Date(identity.created_at).toLocaleDateString()
      : null,
    lastSignInAt: identity.last_sign_in_at
      ? new Date(identity.last_sign_in_at).toLocaleString()
      : null,
  }
}

async function handleConnect(provider: OAuthProvider) {
  if (busyProvider.value)
    return

  busyProvider.value = provider
  try {
    await linkOAuthIdentity(provider)

    connectResetTimer = setTimeout(() => {
      resetConnectState()
    }, 4000)
  }
  catch (err: any) {
    resetConnectState()
    toast.add({
      title: 'Connection Failed',
      description: err?.message || `Failed to link ${provider}.`,
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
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
    await refreshSession().catch(() => {})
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
    resetConnectState()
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
              <div class="flex flex-col gap-1.5">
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

                <!-- Connected Account Details -->
                <div
                  v-if="isProviderConnected(item.id) && getIdentityDetails(item.id)"
                  class="mt-1 flex flex-wrap items-center gap-2 rounded-xs border border-default bg-elevated/40 px-3 py-2"
                >
                  <UAvatar
                    v-if="getIdentityDetails(item.id)?.avatarUrl"
                    :src="getIdentityDetails(item.id)!.avatarUrl!"
                    :alt="getIdentityDetails(item.id)?.displayName || item.label"
                    size="2xs"
                    class="rounded-xs"
                  />

                  <div class="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-muted">
                    <span
                      v-if="getIdentityDetails(item.id)?.displayName"
                      class="font-semibold text-highlighted"
                    >
                      {{ getIdentityDetails(item.id)?.displayName }}
                    </span>

                    <span
                      v-if="getIdentityDetails(item.id)?.handle"
                      class="text-primary"
                    >
                      {{ getIdentityDetails(item.id)?.handle }}
                    </span>

                    <template v-if="getIdentityDetails(item.id)?.email">
                      <span v-if="getIdentityDetails(item.id)?.displayName || getIdentityDetails(item.id)?.handle">•</span>
                      <span>{{ getIdentityDetails(item.id)?.email }}</span>
                    </template>

                    <template v-if="getIdentityDetails(item.id)?.linkedAt">
                      <span>•</span>
                      <span>Linked {{ getIdentityDetails(item.id)?.linkedAt }}</span>
                    </template>

                    <template v-if="getIdentityDetails(item.id)?.lastSignInAt">
                      <span>•</span>
                      <span>Last used {{ getIdentityDetails(item.id)?.lastSignInAt }}</span>
                    </template>
                  </div>
                </div>
              </div>
            </div>

            <div class="shrink-0">
              <UButton
                v-if="isProviderConnected(item.id)"
                color="error"
                variant="outline"
                size="xs"
                :loading="busyProvider === item.id || loadingIdentities"
                :disabled="linkedProviderNames.length <= 1 || (busyProvider !== null && busyProvider !== item.id)"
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
                :disabled="busyProvider !== null && busyProvider !== item.id"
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
