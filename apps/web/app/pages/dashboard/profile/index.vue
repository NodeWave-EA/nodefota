<script setup lang="ts">
import { useAuthActions } from '~/composables/auth/use-auth-actions'
import { useAuthSession } from '~/composables/auth/use-auth-session'
import { useSupabaseData } from '~/composables/supabase/use-supabase-data'

definePageMeta({
  name: 'DashboardProfile',
  layout: 'dashboard',
})

useSeoMeta({
  title: 'Personal Information | NODEFOTA',
})

interface AvatarOption {
  id: string
  label: string
  provider: string
  url: string
  icon: string
}

const toast = useToast()
const supabase = useSupabaseClient()
const { user, fetchVerifiedUser } = useAuthSession()
const { updateProfileMetadata, updateEmail } = useAuthActions()
const { uploadOperatorAvatar, getPublicFileUrl, removeFiles, listFiles } = useSupabaseData()

const fileInputRef = ref<HTMLInputElement | null>(null)
const uploadingAvatar = ref(false)
const switchingAvatar = ref(false)
const savingProfile = ref(false)
const savingEmail = ref(false)

const meta = computed(() => (user.value?.user_metadata || {}) as Record<string, any>)
const operatorId = computed(() => user.value?.id || (user.value as any)?.sub || '')

const resolvedIdentities = ref<Array<Record<string, any>>>(
  ((user.value?.identities || []) as Array<Record<string, any>>),
)
const uploadedAvatarUrl = ref<string>(meta.value.custom_avatar_url || '')
const selectedAvatarSource = ref<string>(meta.value.avatar_source || '')

const profileForm = reactive({
  fullName: meta.value.full_name || '',
  jobTitle: meta.value.job_title || 'Firmware & IoT Security Engineer',
  organization: meta.value.organization || 'NodeWave',
  phone: meta.value.phone || '',
  timezone: meta.value.timezone || 'Africa/Nairobi',
  avatarUrl: meta.value.avatar_url || '',
})

const emailForm = reactive({
  newEmail: user.value?.email || '',
})

const providerDisplayMap: Record<string, { label: string, icon: string }> = {
  google: { label: 'Google', icon: 'i-simple-icons-google' },
  github: { label: 'GitHub', icon: 'i-simple-icons-github' },
}

const linkedProviderAvatars = computed<AvatarOption[]>(() => {
  const identities = resolvedIdentities.value.length > 0
    ? resolvedIdentities.value
    : ((user.value?.identities || []) as Array<Record<string, any>>)

  const seen = new Set<string>()
  const options: AvatarOption[] = []

  for (const identity of identities) {
    const provider = String(identity.provider || '').toLowerCase()
    if (!provider || provider === 'email' || seen.has(provider))
      continue

    const idData = (identity.identity_data || {}) as Record<string, any>
    const url = String(
      idData.avatar_url
      || idData.picture
      || idData.photo_url
      || (provider === 'google'
        ? meta.value.picture
        : '')
      || '',
    ).trim()

    if (!url)
      continue

    seen.add(provider)
    const info = providerDisplayMap[provider] || {
      label: provider.charAt(0).toUpperCase() + provider.slice(1),
      icon: 'i-lucide-link',
    }

    options.push({
      id: provider,
      label: info.label,
      provider,
      url,
      icon: info.icon,
    })
  }

  return options
})

const avatarOptions = computed<AvatarOption[]>(() => {
  const options: AvatarOption[] = []

  if (uploadedAvatarUrl.value) {
    options.push({
      id: 'upload',
      label: 'Uploaded',
      provider: 'upload',
      url: uploadedAvatarUrl.value,
      icon: 'i-lucide-upload',
    })
  }

  options.push(...linkedProviderAvatars.value)

  return options
})

const showAvatarSelector = computed(() => {
  return avatarOptions.value.length > 0
})

function inferAvatarSource(url: string, m: Record<string, any>): string {
  if (m.avatar_source)
    return m.avatar_source
  if (!url)
    return ''
  if (uploadedAvatarUrl.value && url === uploadedAvatarUrl.value)
    return 'upload'
  const matchedProvider = linkedProviderAvatars.value.find(p => p.url === url)
  if (matchedProvider)
    return matchedProvider.id
  return 'custom'
}

function syncFromMetadata(m: Record<string, any>, email?: string, identities?: Array<Record<string, any>>) {
  if (identities && identities.length > 0)
    resolvedIdentities.value = identities
  if (m.full_name)
    profileForm.fullName = m.full_name
  if (m.job_title)
    profileForm.jobTitle = m.job_title
  if (m.organization)
    profileForm.organization = m.organization
  if (m.phone !== undefined)
    profileForm.phone = m.phone
  if (m.timezone)
    profileForm.timezone = m.timezone
  if (m.custom_avatar_url !== undefined)
    uploadedAvatarUrl.value = m.custom_avatar_url
  if (m.avatar_url !== undefined)
    profileForm.avatarUrl = m.avatar_url
  if (email)
    emailForm.newEmail = email

  selectedAvatarSource.value = inferAvatarSource(profileForm.avatarUrl, m)
}

watch(user, (u) => {
  if (!u)
    return
  syncFromMetadata(
    (u.user_metadata || {}) as Record<string, any>,
    u.email,
    (u.identities || []) as Array<Record<string, any>>,
  )
}, { immediate: true })

onMounted(async () => {
  try {
    const [verified, identitiesRes] = await Promise.all([
      fetchVerifiedUser(),
      supabase.auth.getUserIdentities().catch(() => ({ data: null })),
    ])

    const freshIdentities = (
      identitiesRes?.data?.identities
      || verified?.identities
      || []
    ) as Array<Record<string, any>>

    if (freshIdentities.length > 0) {
      resolvedIdentities.value = freshIdentities
    }

    if (!verified)
      return

    const m = (verified.user_metadata || {}) as Record<string, any>
    syncFromMetadata(m, verified.email, freshIdentities)

    // Hydrate uploaded avatar from Storage if it exists in the bucket
    if (verified.id) {
      const files = await listFiles('avatars', verified.id).catch(() => [])
      const avatarFile = files.find(f => f.name && !f.name.startsWith('.'))
      if (avatarFile) {
        const basePublicUrl = getPublicFileUrl('avatars', `${verified.id}/${avatarFile.name}`)
        if (!uploadedAvatarUrl.value || !uploadedAvatarUrl.value.startsWith(basePublicUrl)) {
          uploadedAvatarUrl.value = `${basePublicUrl}?v=${Date.now()}`
        }
        if (!profileForm.avatarUrl) {
          profileForm.avatarUrl = uploadedAvatarUrl.value
          selectedAvatarSource.value = 'upload'
          await updateProfileMetadata({
            avatar_url: uploadedAvatarUrl.value,
            custom_avatar_url: uploadedAvatarUrl.value,
            avatar_source: 'upload',
          }).catch(() => {})
        }
      }
    }
  }
  catch {
    // Ignore transient hydration errors
  }
})

function triggerAvatarPicker() {
  fileInputRef.value?.click()
}

async function handleSelectAvatarSource(option: AvatarOption) {
  if (switchingAvatar.value || profileForm.avatarUrl === option.url)
    return

  switchingAvatar.value = true
  try {
    profileForm.avatarUrl = option.url
    selectedAvatarSource.value = option.id

    await updateProfileMetadata({
      avatar_url: option.url,
      custom_avatar_url: uploadedAvatarUrl.value,
      avatar_source: option.id,
    })

    toast.add({
      title: 'Active Avatar Changed',
      description: `Now using your ${option.label} avatar across NODEFOTA.`,
      color: 'success',
      icon: 'i-lucide-check-circle-2',
    })
  }
  catch (err: any) {
    toast.add({
      title: 'Switch Failed',
      description: err?.message || 'Could not update active avatar.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    switchingAvatar.value = false
  }
}

async function handleAvatarFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file)
    return

  uploadingAvatar.value = true
  try {
    const publicAvatarUrl = await uploadOperatorAvatar(file)
    uploadedAvatarUrl.value = publicAvatarUrl
    profileForm.avatarUrl = publicAvatarUrl
    selectedAvatarSource.value = 'upload'

    await updateProfileMetadata({
      avatar_url: publicAvatarUrl,
      custom_avatar_url: publicAvatarUrl,
      avatar_source: 'upload',
    })

    toast.add({
      title: 'Avatar Uploaded',
      description: 'Uploaded avatar set as your active operator profile picture.',
      color: 'success',
      icon: 'i-lucide-check-circle-2',
    })
  }
  catch (err: any) {
    toast.add({
      title: 'Upload Failed',
      description: err?.message || 'Failed to upload avatar.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    uploadingAvatar.value = false
    input.value = ''
  }
}

async function handleRemoveUploadedAvatar() {
  if (!operatorId.value)
    return

  uploadingAvatar.value = true
  try {
    const existing = await listFiles('avatars', operatorId.value).catch(() => [])
    const paths = existing.map(f => `${operatorId.value}/${f.name}`)
    if (paths.length > 0) {
      await removeFiles('avatars', paths)
    }

    uploadedAvatarUrl.value = ''

    // Fall back to first linked provider avatar if available
    const fallbackProvider = linkedProviderAvatars.value[0]
    const nextUrl = fallbackProvider ? fallbackProvider.url : ''
    const nextSource = fallbackProvider ? fallbackProvider.id : ''

    profileForm.avatarUrl = nextUrl
    selectedAvatarSource.value = nextSource

    await updateProfileMetadata({
      avatar_url: nextUrl,
      custom_avatar_url: '',
      avatar_source: nextSource,
    })

    toast.add({
      title: 'Uploaded Avatar Removed',
      description: fallbackProvider
        ? `Reverted active avatar to ${fallbackProvider.label}.`
        : 'Operator avatar has been deleted.',
      color: 'success',
      icon: 'i-lucide-check-circle-2',
    })
  }
  catch (err: any) {
    toast.add({
      title: 'Removal Failed',
      description: err?.message || 'Failed to remove avatar.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    uploadingAvatar.value = false
  }
}

async function handleSaveProfile() {
  savingProfile.value = true
  try {
    const trimmedUrl = profileForm.avatarUrl.trim()
    const resolvedSource = inferAvatarSource(trimmedUrl, { avatar_source: '' })
    selectedAvatarSource.value = resolvedSource

    await updateProfileMetadata({
      full_name: profileForm.fullName.trim(),
      job_title: profileForm.jobTitle.trim(),
      organization: profileForm.organization.trim(),
      phone: profileForm.phone.trim(),
      timezone: profileForm.timezone,
      avatar_url: trimmedUrl,
      custom_avatar_url: uploadedAvatarUrl.value,
      avatar_source: resolvedSource,
    })

    toast.add({
      title: 'Profile Saved',
      description: 'Operator personal profile updated.',
      color: 'success',
      icon: 'i-lucide-check-circle-2',
    })
  }
  catch (err: any) {
    toast.add({
      title: 'Update Failed',
      description: err?.message || 'Failed to update profile.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    savingProfile.value = false
  }
}

async function handleUpdateEmail() {
  if (!emailForm.newEmail.trim() || emailForm.newEmail === user.value?.email)
    return
  savingEmail.value = true
  try {
    await updateEmail(emailForm.newEmail.trim())
    toast.add({
      title: 'Verification Sent',
      description: `Confirmation link sent to ${emailForm.newEmail.trim()}. Check both inboxes to complete the change.`,
      color: 'success',
      icon: 'i-lucide-mail-check',
    })
  }
  catch (err: any) {
    toast.add({
      title: 'Email Change Failed',
      description: err?.message || 'Failed to initiate email change.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    savingEmail.value = false
  }
}
</script>

<template>
  <UDashboardPanel id="profile-personal">
    <template #header>
      <UDashboardNavbar title="Operator Profile">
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
        <!-- Identity Header Card with S3 Avatar Upload & Provider Avatar Switcher -->
        <div class="flex flex-col gap-5 rounded-xs border border-default bg-default p-6">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex items-center gap-4">
              <div class="relative">
                <UAvatar
                  :src="profileForm.avatarUrl || undefined"
                  :alt="profileForm.fullName || user?.email || 'Operator'"
                  size="xl"
                  class="rounded-xs bg-primary/15 font-mono text-base font-bold text-primary"
                />
              </div>

              <div class="flex flex-col gap-1.5">
                <div class="flex items-center gap-2">
                  <h2 class="font-sans text-base font-bold text-highlighted">
                    {{ profileForm.fullName || 'Operator' }}
                  </h2>
                  <UBadge color="primary" variant="subtle" size="xs" class="rounded-xs font-mono text-[10px]">
                    OPERATOR
                  </UBadge>
                </div>
                <p class="font-mono text-xs text-muted">
                  {{ user?.email }} • ID: {{ operatorId ? operatorId.slice(0, 12) : 'op_local' }}
                </p>

                <!-- Hidden File Input + Upload/Remove Controls -->
                <input
                  ref="fileInputRef"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  class="hidden"
                  @change="handleAvatarFileChange"
                >

                <div class="flex flex-wrap items-center gap-2 pt-1">
                  <UButton
                    type="button"
                    color="neutral"
                    variant="outline"
                    size="xs"
                    icon="i-lucide-upload"
                    :loading="uploadingAvatar"
                    class="rounded-xs font-mono text-[11px] font-bold"
                    @click="triggerAvatarPicker"
                  >
                    {{ uploadedAvatarUrl ? 'Replace Uploaded Avatar' : 'Upload Avatar' }}
                  </UButton>

                  <UButton
                    v-if="uploadedAvatarUrl"
                    type="button"
                    color="error"
                    variant="ghost"
                    size="xs"
                    icon="i-lucide-trash-2"
                    :disabled="uploadingAvatar"
                    class="rounded-xs font-mono text-[11px]"
                    @click="handleRemoveUploadedAvatar"
                  >
                    Remove Upload
                  </UButton>

                  <span class="font-mono text-[10px] text-muted">
                    PNG, JPG, WEBP • Max 2 MB
                  </span>
                </div>
              </div>
            </div>

            <UBadge color="success" variant="outline" size="xs" class="w-fit rounded-xs font-mono text-[10px]">
              EMAIL VERIFIED
            </UBadge>
          </div>

          <!-- Active Avatar Source Switcher -->
          <div v-if="showAvatarSelector" class="border-t border-default pt-4">
            <div class="mb-2.5 flex items-center justify-between">
              <span class="font-mono text-[11px] font-bold tracking-wider text-muted uppercase">
                ACTIVE AVATAR SOURCE
              </span>
              <span class="font-mono text-[10px] text-muted">
                Choose between manual upload or linked identity picture
              </span>
            </div>

            <div class="flex flex-wrap items-center gap-2.5">
              <button
                v-for="option in avatarOptions"
                :key="option.id"
                type="button"
                :disabled="switchingAvatar || uploadingAvatar"
                class="flex items-center gap-2.5 rounded-xs border px-3 py-2 text-left transition-colors"
                :class="profileForm.avatarUrl === option.url
                  ? 'border-primary bg-primary/10 text-highlighted'
                  : 'border-default bg-elevated/40 text-muted hover:border-muted hover:text-highlighted'"
                @click="handleSelectAvatarSource(option)"
              >
                <UAvatar
                  :src="option.url"
                  :alt="option.label"
                  size="xs"
                  class="rounded-xs"
                />
                <div class="flex flex-col">
                  <span class="flex items-center gap-1.5 font-mono text-[11px] font-bold">
                    <UIcon :name="option.icon" class="size-3.5" />
                    {{ option.label }}
                  </span>
                  <span class="font-mono text-[9px] uppercase" :class="profileForm.avatarUrl === option.url ? 'text-primary' : 'text-muted'">
                    {{ profileForm.avatarUrl === option.url ? 'Active' : 'Use Avatar' }}
                  </span>
                </div>
              </button>

              <!-- Quick upload slot if user has linked providers but hasn't uploaded a custom photo yet -->
              <button
                v-if="!uploadedAvatarUrl"
                type="button"
                :disabled="uploadingAvatar"
                class="flex items-center gap-2 rounded-xs border border-dashed border-default px-3 py-2 font-mono text-[11px] text-muted transition-colors hover:border-primary hover:text-highlighted"
                @click="triggerAvatarPicker"
              >
                <UIcon name="i-lucide-plus" class="size-3.5" />
                Upload Custom
              </button>
            </div>
          </div>
        </div>

        <!-- Personal Details Form -->
        <form class="flex flex-col gap-5 rounded-xs border border-default bg-default p-6" @submit.prevent="handleSaveProfile">
          <div class="border-b border-default pb-3">
            <h3 class="font-mono text-xs font-bold tracking-wider text-highlighted uppercase">
              PERSONAL &amp; ORGANIZATIONAL METADATA
            </h3>
            <p class="mt-1 font-sans text-xs text-muted">
              Displayed in audit trails, campaign approvals, and firmware release signatures.
            </p>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <UFormField label="Full Name">
              <UInput v-model="profileForm.fullName" placeholder="e.g. Alex Kamau" :ui="{ base: 'rounded-xs font-sans text-xs' }" />
            </UFormField>

            <UFormField label="Engineering Role / Title">
              <UInput v-model="profileForm.jobTitle" placeholder="Firmware Engineer" :ui="{ base: 'rounded-xs font-sans text-xs' }" />
            </UFormField>

            <UFormField label="Organization / Team">
              <UInput v-model="profileForm.organization" placeholder="NodeWave" :ui="{ base: 'rounded-xs font-sans text-xs' }" />
            </UFormField>

            <UFormField label="Contact Phone (Optional)">
              <UInput v-model="profileForm.phone" type="tel" placeholder="+254 700 000 000" :ui="{ base: 'rounded-xs font-mono text-xs' }" />
            </UFormField>

            <UFormField label="Preferred Timezone">
              <USelect
                v-model="profileForm.timezone"
                :items="['UTC', 'Africa/Nairobi', 'Europe/London', 'America/New_York', 'Asia/Tokyo']"
                :ui="{ base: 'rounded-xs font-mono text-xs' }"
              />
            </UFormField>

            <UFormField label="Avatar URL">
              <UInput v-model="profileForm.avatarUrl" type="url" placeholder="https://..." :ui="{ base: 'rounded-xs font-mono text-xs' }" />
            </UFormField>
          </div>

          <div class="flex justify-end pt-2">
            <UButton type="submit" color="primary" variant="solid" size="sm" :loading="savingProfile" class="rounded-xs font-mono text-xs font-bold">
              Save Personal Information
            </UButton>
          </div>
        </form>

        <!-- Primary Email Address -->
        <form class="flex flex-col gap-4 rounded-xs border border-default bg-default p-6" @submit.prevent="handleUpdateEmail">
          <div class="border-b border-default pb-3">
            <h3 class="font-mono text-xs font-bold tracking-wider text-highlighted uppercase">
              PRIMARY SIGN-IN EMAIL
            </h3>
            <p class="mt-1 font-sans text-xs text-muted">
              Changing your email requires verification from your new email address before taking effect.
            </p>
          </div>

          <div class="flex flex-col gap-3 sm:flex-row sm:items-end">
            <UFormField label="Email Address" class="flex-1">
              <UInput v-model="emailForm.newEmail" type="email" required :ui="{ base: 'rounded-xs font-mono text-xs' }" />
            </UFormField>

            <UButton
              type="submit"
              color="neutral"
              variant="outline"
              size="sm"
              :loading="savingEmail"
              :disabled="emailForm.newEmail === user?.email"
              class="rounded-xs font-mono text-xs font-bold"
            >
              Update Email
            </UButton>
          </div>
        </form>
      </div>
    </template>
  </UDashboardPanel>
</template>
