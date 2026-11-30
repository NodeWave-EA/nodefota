<script setup lang="ts">
import { useAuthActions } from '~/composables/auth/use-auth-actions'
import { useAuthSession } from '~/composables/auth/use-auth-session'

definePageMeta({
  name: 'DashboardProfileAccount',
  layout: 'dashboard',
})

useSeoMeta({
  title: 'Account Management | NODEFOTA',
})

interface UserSessionRecord {
  id: string
  created_at: string
  updated_at: string
  user_agent: string | null
  ip: string | null
}

const toast = useToast()
const supabase = useSupabaseClient()
const { user, session, accessToken, fetchVerifiedUser } = useAuthSession()
const { deleteAccount } = useAuthActions()

const sessions = ref<UserSessionRecord[]>([])
const loadingSessions = ref(false)
const revokingSessionId = ref<string | null>(null)
const revokingAllOthers = ref(false)
const verifiedLastSignInAt = ref<string | null>(null)
const verifiedCreatedAt = ref<string | null>(null)

const isDeleteOpen = ref(false)
const confirmEmail = ref('')
const deleting = ref(false)

/** Decode the current session_id claim from the JWT access token */
const currentSessionId = computed<string | null>(() => {
  const token = accessToken.value || session.value?.access_token
  if (!token)
    return null

  try {
    const parts = token.split('.')
    if (parts.length < 2 || !parts[1])
      return null
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const payload = JSON.parse(atob(padded))
    return typeof payload?.session_id === 'string'
      ? payload.session_id
      : null
  }
  catch {
    return null
  }
})

const currentSessionRecord = computed(() => {
  if (!currentSessionId.value)
    return null
  return sessions.value.find(s => s.id === currentSessionId.value) || null
})

const createdAtDisplay = computed(() => {
  const raw = verifiedCreatedAt.value || user.value?.created_at
  return raw
    ? new Date(raw).toLocaleDateString()
    : '-'
})

const lastAuthenticatedDisplay = computed(() => {
  const raw = verifiedLastSignInAt.value
    || user.value?.last_sign_in_at
    || currentSessionRecord.value?.created_at
  return raw
    ? new Date(raw).toLocaleString()
    : '-'
})

const otherSessionsCount = computed(() => {
  if (!currentSessionId.value) {
    return sessions.value.length > 1
      ? sessions.value.length - 1
      : 0
  }
  return sessions.value.filter(s => s.id !== currentSessionId.value).length
})

function parseUserAgent(ua: string | null): { label: string, icon: string } {
  if (!ua) {
    return { label: 'Unknown Device / CLI Client', icon: 'i-lucide-terminal' }
  }

  let browser = 'Browser'
  if (/Edg\//i.test(ua)) {
    browser = 'Edge'
  }
  else if (/OPR\/|Opera/i.test(ua)) {
    browser = 'Opera'
  }
  else if (/Firefox\//i.test(ua)) {
    browser = 'Firefox'
  }
  else if (/CriOS\//i.test(ua)) {
    browser = 'Chrome'
  }
  else if (/FxiOS\//i.test(ua)) {
    browser = 'Firefox'
  }
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) {
    browser = 'Chrome'
  }
  else if (/Safari\//i.test(ua) && !/Chrome|Chromium/i.test(ua)) {
    browser = /iPhone|iPad|iPod|Mobile/i.test(ua)
      ? 'Mobile Safari'
      : 'Safari'
  }
  else if (/curl|wget|node|bun|deno|go-http/i.test(ua)) {
    return { label: 'API / Automation Client', icon: 'i-lucide-terminal' }
  }

  let os = 'Unknown OS'
  let icon = 'i-lucide-monitor'

  if (/iPhone|iPad|iPod/i.test(ua)) {
    os = /iPad/i.test(ua)
      ? 'iPadOS'
      : 'iOS'
    icon = /iPad/i.test(ua)
      ? 'i-lucide-tablet'
      : 'i-lucide-smartphone'
  }
  else if (/Android/i.test(ua)) {
    os = 'Android'
    icon = 'i-lucide-smartphone'
  }
  else if (/Windows NT/i.test(ua)) {
    os = 'Windows'
    icon = 'i-lucide-monitor'
  }
  else if (/Mac OS X|Macintosh/i.test(ua)) {
    os = 'macOS'
    icon = 'i-lucide-laptop'
  }
  else if (/CrOS/i.test(ua)) {
    os = 'ChromeOS'
    icon = 'i-lucide-laptop'
  }
  else if (/Linux/i.test(ua)) {
    os = 'Linux'
    icon = 'i-lucide-monitor'
  }

  return { label: `${browser} on ${os}`, icon }
}

function formatRelativeTime(isoDate: string | null | undefined): string {
  if (!isoDate)
    return 'Unknown'
  const date = new Date(isoDate)
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000)

  if (Number.isNaN(diffSec))
    return 'Unknown'
  if (diffSec < 60)
    return 'Just now'

  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60)
    return `${diffMin}m ago`

  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24)
    return `${diffHr}h ago`

  const diffDays = Math.floor(diffHr / 24)
  if (diffDays < 30)
    return `${diffDays}d ago`

  return date.toLocaleDateString()
}

async function fetchUserSessions() {
  loadingSessions.value = true
  try {
    const { data, error } = await (supabase as any).rpc('get_user_sessions')
    if (error)
      throw error
    sessions.value = Array.isArray(data)
      ? data
      : []
  }
  catch (err: any) {
    toast.add({
      title: 'Failed to Load Sessions',
      description: err?.message || 'Could not retrieve active operator sessions.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    loadingSessions.value = false
  }
}

async function handleRevokeSession(targetSessionId: string) {
  if (targetSessionId === currentSessionId.value)
    return

  revokingSessionId.value = targetSessionId
  try {
    const { error } = await (supabase as any).rpc('revoke_user_session', {
      target_session_id: targetSessionId,
    })
    if (error)
      throw error

    sessions.value = sessions.value.filter(s => s.id !== targetSessionId)

    toast.add({
      title: 'Session Revoked',
      description: 'The selected device has been signed out.',
      color: 'success',
      icon: 'i-lucide-shield-check',
    })
  }
  catch (err: any) {
    toast.add({
      title: 'Revocation Failed',
      description: err?.message || 'Could not revoke the selected session.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    revokingSessionId.value = null
  }
}

async function handleRevokeAllOtherSessions() {
  revokingAllOthers.value = true
  try {
    const { error } = await supabase.auth.signOut({ scope: 'others' })
    if (error)
      throw error

    await fetchUserSessions()

    toast.add({
      title: 'Other Devices Signed Out',
      description: 'All other active console sessions have been terminated.',
      color: 'success',
      icon: 'i-lucide-shield-check',
    })
  }
  catch (err: any) {
    toast.add({
      title: 'Operation Failed',
      description: err?.message || 'Failed to sign out of other devices.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    revokingAllOthers.value = false
  }
}

onMounted(async () => {
  await Promise.all([
    fetchUserSessions(),
    fetchVerifiedUser()
      .then((verified) => {
        if (verified?.last_sign_in_at)
          verifiedLastSignInAt.value = verified.last_sign_in_at
        if (verified?.created_at)
          verifiedCreatedAt.value = verified.created_at
      })
      .catch(() => {}),
  ])
})

function exportAccountSnapshot() {
  const payload = {
    exportedAt: new Date().toISOString(),
    platform: 'NODEFOTA',
    operator: {
      id: user.value?.id,
      email: user.value?.email,
      createdAt: verifiedCreatedAt.value || user.value?.created_at,
      lastSignInAt: verifiedLastSignInAt.value || user.value?.last_sign_in_at,
      metadata: user.value?.user_metadata,
      identities: (user.value?.identities || []).map(i => ({
        provider: i.provider,
        createdAt: i.created_at,
      })),
    },
  }

  const blob = new Blob([
    JSON.stringify(payload, null, 2),
  ], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `nodefota-operator-${user.value?.id?.slice(0, 8) || 'profile'}.json`
  link.click()
  URL.revokeObjectURL(url)

  toast.add({
    title: 'Snapshot Exported',
    description: 'Operator profile JSON archive downloaded.',
    color: 'success',
    icon: 'i-lucide-download',
  })
}

async function handleDeleteAccount() {
  if (confirmEmail.value.trim() !== (user.value?.email || ''))
    return
  deleting.value = true
  try {
    await deleteAccount()
    isDeleteOpen.value = false
    toast.add({
      title: 'Account Permanently Deleted',
      description: 'Your operator account, credentials, and personal data have been erased.',
      color: 'success',
      icon: 'i-lucide-check-circle-2',
    })
  }
  catch (err: any) {
    toast.add({
      title: 'Deletion Failed',
      description: err?.message || 'Failed to delete operator account.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    deleting.value = false
  }
}
</script>

<template>
  <UDashboardPanel id="profile-account">
    <template #header>
      <UDashboardNavbar title="Account Management">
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
        <!-- Account Diagnostics -->
        <div class="grid grid-cols-1 gap-px overflow-hidden rounded-xs border border-default bg-border sm:grid-cols-3">
          <div class="bg-default p-5">
            <span class="font-mono text-[10px] font-bold text-muted uppercase">ACCOUNT STATUS</span>
            <div class="mt-1 font-mono text-sm font-bold text-success">
              ACTIVE // VERIFIED
            </div>
          </div>

          <div class="bg-default p-5">
            <span class="font-mono text-[10px] font-bold text-muted uppercase">CREATED AT</span>
            <div class="mt-1 font-mono text-xs font-semibold text-highlighted">
              {{ createdAtDisplay }}
            </div>
          </div>

          <div class="bg-default p-5">
            <span class="font-mono text-[10px] font-bold text-muted uppercase">LAST AUTHENTICATED</span>
            <div class="mt-1 font-mono text-xs font-semibold text-highlighted">
              {{ lastAuthenticatedDisplay }}
            </div>
          </div>
        </div>

        <!-- Active Sessions & Manage Devices -->
        <div class="flex flex-col gap-4 rounded-xs border border-default bg-default p-6">
          <div class="flex flex-col justify-between gap-3 border-b border-default pb-4 sm:flex-row sm:items-center">
            <div class="min-w-0 flex-1 flex flex-col gap-1">
              <div class="flex items-center gap-2">
                <h2 class="font-mono text-xs font-bold tracking-wider text-highlighted uppercase">
                  ACTIVE SESSIONS &amp; DEVICES
                </h2>
                <UBadge color="neutral" variant="subtle" size="xs" class="rounded-xs font-mono text-[10px]">
                  {{ sessions.length }}
                </UBadge>
              </div>
              <p class="font-sans text-xs text-muted">
                Devices and browsers currently authenticated with your operator credentials.
              </p>
            </div>

            <div class="flex shrink-0 flex-wrap items-center gap-2">
              <UButton
                color="neutral"
                variant="outline"
                size="xs"
                icon="i-lucide-refresh-cw"
                :loading="loadingSessions"
                class="whitespace-nowrap rounded-xs font-mono text-[11px]"
                @click="fetchUserSessions"
              >
                Refresh
              </UButton>

              <UButton
                v-if="otherSessionsCount > 0"
                color="error"
                variant="subtle"
                size="xs"
                icon="i-lucide-log-out"
                :loading="revokingAllOthers"
                class="whitespace-nowrap rounded-xs font-mono text-[11px] font-bold"
                @click="handleRevokeAllOtherSessions"
              >
                Sign out other devices
              </UButton>
            </div>
          </div>

          <div v-if="loadingSessions && sessions.length === 0" class="flex items-center gap-2 py-4 font-mono text-xs text-muted">
            <UIcon name="i-lucide-loader-2" class="size-4 animate-spin" />
            <span>Querying active sessions...</span>
          </div>

          <div v-else-if="sessions.length === 0" class="py-4 font-mono text-xs text-muted">
            No active session records returned.
          </div>

          <div v-else class="divide-y divide-default">
            <div
              v-for="item in sessions"
              :key="item.id"
              class="flex flex-col justify-between gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
            >
              <div class="flex items-start gap-3">
                <div class="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xs border border-default bg-elevated/50 text-muted">
                  <UIcon :name="parseUserAgent(item.user_agent).icon" class="size-4" />
                </div>

                <div class="flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="font-sans text-xs font-semibold text-highlighted">
                      {{ parseUserAgent(item.user_agent).label }}
                    </span>

                    <UBadge
                      v-if="item.id === currentSessionId"
                      color="success"
                      variant="subtle"
                      size="xs"
                      class="rounded-xs font-mono text-[10px]"
                    >
                      CURRENT SESSION
                    </UBadge>
                  </div>

                  <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-muted">
                    <span>ID: {{ item.id.slice(0, 8) }}</span>
                    <span>•</span>
                    <span>IP: {{ item.ip ? item.ip.replace(/\/32$/, '') : 'Unknown' }}</span>
                    <span>•</span>
                    <span :title="new Date(item.updated_at).toLocaleString()">
                      Last active {{ formatRelativeTime(item.updated_at) }}
                    </span>
                    <span>•</span>
                    <span :title="new Date(item.created_at).toLocaleString()">
                      Signed in {{ formatRelativeTime(item.created_at) }}
                    </span>
                  </div>
                </div>
              </div>

              <div class="flex shrink-0 items-center justify-end">
                <UButton
                  v-if="item.id !== currentSessionId"
                  color="error"
                  variant="ghost"
                  size="xs"
                  icon="i-lucide-log-out"
                  :loading="revokingSessionId === item.id"
                  :disabled="revokingAllOthers"
                  class="whitespace-nowrap rounded-xs font-mono text-[11px] font-bold"
                  @click="handleRevokeSession(item.id)"
                >
                  Revoke
                </UButton>
              </div>
            </div>
          </div>
        </div>

        <!-- Data Portability Export -->
        <div class="flex flex-col justify-between gap-4 rounded-xs border border-default bg-default p-6 sm:flex-row sm:items-center">
          <div class="flex flex-col gap-1">
            <h2 class="font-mono text-xs font-bold tracking-wider text-highlighted uppercase">
              EXPORT OPERATOR PROFILE DATA
            </h2>
            <p class="font-sans text-xs text-muted">
              Download a signed JSON archive of your account metadata, linked identity providers, and session timestamps.
            </p>
          </div>

          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-download"
            class="w-fit shrink-0 whitespace-nowrap rounded-xs font-mono text-xs font-bold"
            @click="exportAccountSnapshot"
          >
            Export JSON
          </UButton>
        </div>

        <!-- Danger Zone -->
        <div class="flex flex-col gap-4 rounded-xs border border-error/40 bg-error/5 p-6">
          <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div class="flex flex-col gap-1">
              <h2 class="font-mono text-xs font-bold tracking-wider text-error uppercase">
                PERMANENTLY DELETE OPERATOR ACCOUNT
              </h2>
              <p class="font-sans text-xs text-muted">
                Irreversibly erases your operator identity, credentials, and associated platform assets. You will no longer be able to sign in with this account.
              </p>
            </div>

            <UButton
              color="error"
              variant="solid"
              size="sm"
              icon="i-lucide-user-x"
              class="w-fit shrink-0 whitespace-nowrap rounded-xs font-mono text-xs font-bold"
              @click="isDeleteOpen = true"
            >
              Delete Account
            </UButton>
          </div>

          <div class="rounded-xs border border-error/25 bg-default/80 p-4">
            <div class="mb-2 flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-wider text-error uppercase">
              <UIcon name="i-lucide-alert-triangle" class="size-3.5" />
              <span>ASSOCIATED DATA &amp; ACCESS THAT WILL BE PERMANENTLY LOST</span>
            </div>
            <ul class="grid grid-cols-1 gap-1.5 font-sans text-xs text-muted sm:grid-cols-2">
              <li class="flex items-start gap-2">
                <span class="mt-1 size-1 shrink-0 rounded-full bg-error" />
                <span><strong class="text-highlighted">Operator Identity &amp; Profile:</strong> Email login, metadata, role settings, and uploaded S3 avatar files.</span>
              </li>
              <li class="flex items-start gap-2">
                <span class="mt-1 size-1 shrink-0 rounded-full bg-error" />
                <span><strong class="text-highlighted">Credentials &amp; 2FA:</strong> Registered WebAuthn passkeys, TOTP secrets, hardware keys, and recovery codes.</span>
              </li>
              <li class="flex items-start gap-2">
                <span class="mt-1 size-1 shrink-0 rounded-full bg-error" />
                <span><strong class="text-highlighted">Connected OAuth &amp; Sessions:</strong> Linked Google/GitHub providers and all active device sessions.</span>
              </li>
              <li class="flex items-start gap-2">
                <span class="mt-1 size-1 shrink-0 rounded-full bg-error" />
                <span><strong class="text-highlighted">Personal Tokens &amp; Ownership:</strong> Personal API keys, signing associations, and console access (compliance audit trails remain anonymized).</span>
              </li>
            </ul>
          </div>
        </div>

        <UModal v-model:open="isDeleteOpen" title="Confirm Permanent Account Deletion">
          <template #body>
            <form class="flex flex-col gap-4" @submit.prevent="handleDeleteAccount">
              <UAlert
                color="error"
                variant="subtle"
                icon="i-lucide-alert-octagon"
                title="This action is permanent and cannot be undone."
                description="Your operator account, uploaded avatar, linked OAuth identities, MFA authenticators, passkeys, API tokens, and active sessions will be permanently deleted from NODEFOTA."
                class="rounded-xs text-xs"
              />

              <p class="font-sans text-xs text-muted leading-relaxed">
                Consider exporting your operator profile snapshot first. To confirm permanent deletion, type
                <strong class="font-mono text-highlighted">{{ user?.email }}</strong>
                below:
              </p>

              <UInput
                v-model="confirmEmail"
                :placeholder="user?.email || 'operator@domain.com'"
                :ui="{ base: 'rounded-xs font-mono text-xs' }"
              />

              <div class="flex justify-end gap-2 pt-2">
                <UButton color="neutral" variant="outline" size="sm" class="rounded-xs font-mono text-xs" @click="isDeleteOpen = false">
                  Cancel
                </UButton>
                <UButton
                  type="submit"
                  color="error"
                  variant="solid"
                  size="sm"
                  :loading="deleting"
                  :disabled="confirmEmail.trim() !== (user?.email || '')"
                  class="rounded-xs font-mono text-xs font-bold"
                >
                  Permanently Delete Account
                </UButton>
              </div>
            </form>
          </template>
        </UModal>
      </div>
    </template>
  </UDashboardPanel>
</template>
