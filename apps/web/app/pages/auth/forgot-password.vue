<script setup lang="ts">
import { useAuthActions } from '~/composables/auth/use-auth-actions'
import { forgotPasswordSchema } from '~/types/auth'
import { detectWebmailProvider } from '~/utils/email-providers'

definePageMeta({
  layout: 'auth',
})

useSeoMeta({
  title: 'Forgot Password | NODEFOTA',
  description: 'Request a secure password reset link or 6-digit recovery code for your NODEFOTA operator account.',
})

const toast = useToast()
const { requestPasswordReset, verifyRecoveryOtp } = useAuthActions()

const state = reactive({ email: '' })
const otpCode = ref('')
const sent = ref(false)
const loading = ref(false)
const verifying = ref(false)
const resending = ref(false)
const cooldown = ref(0)

let cooldownTimer: ReturnType<typeof setInterval> | null = null

const webmail = computed(() => detectWebmailProvider(state.email))

function startCooldown(seconds = 60) {
  cooldown.value = seconds
  if (cooldownTimer)
    clearInterval(cooldownTimer)
  cooldownTimer = setInterval(() => {
    if (cooldown.value <= 1) {
      cooldown.value = 0
      if (cooldownTimer)
        clearInterval(cooldownTimer)
    }
    else {
      cooldown.value -= 1
    }
  }, 1000)
}

onUnmounted(() => {
  if (cooldownTimer)
    clearInterval(cooldownTimer)
})

async function onSubmit() {
  loading.value = true
  try {
    await requestPasswordReset(state.email.trim())
    otpCode.value = ''
    sent.value = true
    startCooldown(60)
    toast.add({
      title: 'Recovery Code & Link Dispatched',
      description: 'Check your inbox for the 6-digit recovery code or one-time password reset link.',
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

async function onVerifyOtp() {
  const email = state.email.trim()
  const code = otpCode.value.trim()
  if (!email || code.length < 6)
    return

  verifying.value = true
  try {
    await verifyRecoveryOtp(email, code)
    toast.add({
      title: 'Recovery Code Verified',
      description: 'Session verified. Set your new operator password.',
      color: 'success',
      icon: 'i-lucide-shield-check',
    })
    await navigateTo('/auth/reset-password', { replace: true })
  }
  catch (err: any) {
    toast.add({
      title: 'Invalid Recovery Code',
      description: err?.message || 'The 6-digit recovery code is invalid or expired.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    verifying.value = false
  }
}

async function onResend() {
  if (!state.email.trim() || cooldown.value > 0)
    return

  resending.value = true
  try {
    await requestPasswordReset(state.email.trim())
    startCooldown(60)
    toast.add({
      title: 'Recovery Email Re-Sent',
      description: `A new 6-digit recovery code and reset link were sent to ${state.email.trim()}.`,
      color: 'success',
      icon: 'i-lucide-mail-check',
    })
  }
  catch (err: any) {
    toast.add({
      title: 'Resend Failed',
      description: err?.message || 'Unable to resend password reset email.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    resending.value = false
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
          OTP or Link
        </UBadge>
      </div>
      <h1 class="font-sans text-xl font-bold text-highlighted sm:text-2xl">
        Reset your password
      </h1>
      <p class="font-sans text-xs text-muted leading-relaxed">
        <template v-if="sent">
          We sent a 6-digit recovery code and password reset link to
          <span class="font-mono font-semibold text-highlighted">{{ state.email }}</span>.
        </template>
        <template v-else>
          Enter your account email to receive a 6-digit recovery code and one-time password reset link.
        </template>
      </p>
    </div>

    <!-- Form / Sent State -->
    <div class="p-5 sm:p-6">
      <div v-if="sent" class="flex flex-col gap-4">
        <!-- Direct Webmail Shortcut -->
        <UButton
          v-if="webmail"
          :href="webmail.url"
          target="_blank"
          rel="noopener noreferrer"
          color="neutral"
          variant="outline"
          size="md"
          :icon="webmail.icon"
          trailing-icon="i-lucide-external-link"
          block
          class="rounded-xs font-mono text-xs font-bold"
        >
          {{ webmail.name }}
        </UButton>

        <!-- 6-Digit Recovery Code Form -->
        <form class="flex flex-col gap-4" @submit.prevent="onVerifyOtp">
          <UFormField label="6-Digit Recovery Code" class="font-mono text-xs font-bold text-highlighted">
            <UInput
              v-model="otpCode"
              inputmode="numeric"
              autocomplete="one-time-code"
              maxlength="6"
              placeholder="000000"
              required
              class="w-full"
              :ui="{ base: 'rounded-xs font-mono text-base tracking-[0.35em] text-center' }"
            />
          </UFormField>

          <UButton
            type="submit"
            color="primary"
            variant="solid"
            size="md"
            :loading="verifying"
            :disabled="otpCode.trim().length < 6"
            block
            class="rounded-xs font-mono text-xs font-bold"
          >
            Verify Code &amp; Continue
          </UButton>
        </form>

        <div class="flex items-center justify-between gap-2 border-t border-default pt-3">
          <UButton
            type="button"
            color="neutral"
            variant="ghost"
            size="xs"
            icon="i-lucide-arrow-left"
            class="rounded-xs font-mono text-xs"
            @click="sent = false"
          >
            Change email
          </UButton>

          <UButton
            type="button"
            color="neutral"
            variant="ghost"
            size="xs"
            icon="i-lucide-refresh-cw"
            :loading="resending"
            :disabled="cooldown > 0"
            class="rounded-xs font-mono text-xs font-bold"
            @click="onResend"
          >
            {{ cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend Code & Link' }}
          </UButton>
        </div>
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
            Send Reset Code &amp; Link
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
