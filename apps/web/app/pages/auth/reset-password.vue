<script setup lang="ts">
import { useAuthActions } from '~/composables/auth/use-auth-actions'
import { resetPasswordSchema } from '~/types/auth'

definePageMeta({
  layout: 'auth',
})

useSeoMeta({
  title: 'Set New Password | NODEFOTA',
  description: 'Update your operator account password.',
})

const client = useSupabaseClient()
const toast = useToast()
const { updatePassword } = useAuthActions()

const state = reactive({ password: '' })
const loading = ref(false)

async function onSubmit() {
  loading.value = true
  try {
    await updatePassword(state.password)
    toast.add({
      title: 'Password Updated',
      description: 'Your operator credentials have been rotated.',
      color: 'success',
      icon: 'i-lucide-check-circle-2',
    })
    await navigateTo('/dashboard', { replace: true })
  }
  catch (err: any) {
    toast.add({
      title: 'Password Update Failed',
      description: err?.message || 'Could not update password.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    loading.value = false
  }
}

onMounted(async () => {
  const { data } = await client.auth.getSession()
  if (!data?.session) {
    toast.add({
      title: 'Recovery Session Required',
      description: 'Verify your email reset link or 6-digit recovery code before setting a new password.',
      color: 'warning',
      icon: 'i-lucide-shield-alert',
    })
    await navigateTo('/auth/forgot-password', { replace: true })
  }
})
</script>

<template>
  <div class="-mx-4 flex flex-col overflow-hidden border-y border-default bg-default sm:mx-0 sm:rounded-xs sm:border">
    <!-- Top Header Tile -->
    <div class="flex flex-col gap-2 border-b border-default bg-elevated/40 p-5 sm:p-6">
      <div class="flex items-center justify-between">
        <span class="font-mono text-[10px] font-bold tracking-wider text-primary uppercase">
          CREDENTIAL UPDATE // NEW KEY
        </span>
        <UBadge color="success" variant="outline" size="xs" class="rounded-xs font-mono text-[10px]">
          Verified Session
        </UBadge>
      </div>
      <h1 class="font-sans text-xl font-bold text-highlighted sm:text-2xl">
        Set a new password
      </h1>
      <p class="font-sans text-xs text-muted leading-relaxed">
        Choose a strong password of at least 8 characters to secure your operator account.
      </p>
    </div>

    <!-- Form Body -->
    <div class="p-5 sm:p-6">
      <UForm :schema="resetPasswordSchema" :state="state" class="flex flex-col gap-4" @submit="onSubmit">
        <UFormField label="New Password" name="password" class="font-mono text-xs font-bold text-highlighted">
          <template #hint>
            <span class="font-mono text-[10px] font-normal text-muted">Min. 8 chars</span>
          </template>
          <UInput
            v-model="state.password"
            type="password"
            autocomplete="new-password"
            placeholder="••••••••"
            size="sm"
            class="w-full rounded-xs font-sans text-xs"
          />
        </UFormField>

        <div class="pt-1">
          <UButton
            type="submit"
            color="primary"
            variant="solid"
            size="md"
            :loading="loading"
            block
            class="rounded-xs font-mono text-xs font-bold"
          >
            Update Password
          </UButton>
        </div>
      </UForm>
    </div>
  </div>
</template>
