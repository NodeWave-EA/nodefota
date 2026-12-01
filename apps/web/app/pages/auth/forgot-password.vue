<script setup lang="ts">
import { useAuthActions } from '~/composables/auth/use-auth-actions'
import { forgotPasswordSchema } from '~/types/auth'

definePageMeta({
  layout: 'auth',
})

useSeoMeta({
  title: 'Forgot Password | NODEFOTA',
  description: 'Request a secure password reset link for your NODEFOTA operator account.',
})

const toast = useToast()
const { requestPasswordReset } = useAuthActions()

const state = reactive({ email: '' })
const sent = ref(false)
const loading = ref(false)

async function onSubmit() {
  loading.value = true
  try {
    await requestPasswordReset(state.email)
    sent.value = true
    toast.add({
      title: 'Reset Link Dispatched',
      description: 'If an account exists for that email address, a password reset link has been sent.',
      color: 'success',
      icon: 'i-lucide-mail-check',
    })
  }
  catch (err: any) {
    toast.add({
      title: 'Reset Request Failed',
      description: err?.message || 'Unable to send reset email.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="-mx-4 flex flex-col overflow-hidden border-y border-default bg-default sm:mx-0 sm:rounded-xs sm:border">
    <!-- Top Header Tile -->
    <div class="flex flex-col gap-2 border-b border-default bg-elevated/40 p-5 sm:p-6">
      <div class="flex items-center justify-between">
        <span class="font-mono text-[10px] font-bold tracking-wider text-primary uppercase">
          CREDENTIAL RECOVERY // RESET
        </span>
        <UBadge color="warning" variant="outline" size="xs" class="rounded-xs font-mono text-[10px]">
          Email Token
        </UBadge>
      </div>
      <h1 class="font-sans text-xl font-bold text-highlighted sm:text-2xl">
        Reset your password
      </h1>
      <p class="font-sans text-xs text-muted leading-relaxed">
        Enter your account email to receive a one-time password reset link.
      </p>
    </div>

    <!-- Form / Sent State -->
    <div class="p-5 sm:p-6">
      <div v-if="sent" class="flex flex-col gap-3 rounded-xs border border-default bg-elevated/30 p-4">
        <div class="flex items-center gap-2 font-mono text-xs font-bold text-success">
          <UIcon name="i-lucide-check-circle-2" class="size-4 shrink-0" />
          <span>RESET LINK DISPATCHED</span>
        </div>
        <p class="font-sans text-xs leading-relaxed text-muted">
          Check your inbox for a one-time password reset link for
          <span class="font-mono font-semibold text-highlighted">{{ state.email }}</span>.
        </p>
      </div>

      <UForm v-else :schema="forgotPasswordSchema" :state="state" class="flex flex-col gap-4" @submit="onSubmit">
        <UFormField label="Work Email" name="email" class="font-mono text-xs font-bold text-highlighted">
          <UInput
            v-model="state.email"
            type="email"
            autocomplete="email"
            placeholder="operator@domain.com"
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
            Send Reset Link
          </UButton>
        </div>
      </UForm>
    </div>

    <!-- Footer Bar -->
    <div class="border-t border-default bg-elevated/40 p-4 text-center font-sans text-xs text-muted">
      Remembered your password?
      <NuxtLink to="/auth/login" class="font-mono font-bold text-primary hover:underline">
        Back to sign in
      </NuxtLink>
    </div>
  </div>
</template>
