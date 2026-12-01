<script setup lang="ts">
import { useAuthActions } from '~/composables/auth/use-auth-actions'
import { useAuthRedirect } from '~/composables/auth/use-auth-redirect'
import { detectWebmailProvider } from '~/utils/email-providers'

definePageMeta({
  layout: 'auth',
})

useSeoMeta({
  title: 'Verify Your Email | NODEFOTA',
  description: 'Confirm your operator email address using a 6-digit verification code or magic link.',
})

const route = useRoute()
const toast = useToast()
const { verifyEmailOtp, resendVerificationEmail } = useAuthActions()
const { redirectAfterAuth } = useAuthRedirect()

const email = ref(typeof route.query.email === 'string'
  ? route.query.email.trim()
  : '')
const otpCode = ref('')
const verifying = ref(false)
const resending = ref(false)
const cooldown = ref(0)

let cooldownTimer: ReturnType<typeof setInterval> | null = null

const webmail = computed(() => detectWebmailProvider(email.value))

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

onMounted(() => {
  if (route.query.reason === 'unconfirmed') {
    toast.add({
      title: 'Email Verification Required',
      description: 'Your account email is not verified yet. Enter the 6-digit code from your inbox or request a new email.',
      color: 'info',
      icon: 'i-lucide-mail-check',
    })
  }
})

onUnmounted(() => {
  if (cooldownTimer)
    clearInterval(cooldownTimer)
})

async function onVerifyOtp() {
  if (!email.value) {
    toast.add({
      title: 'Email Required',
      description: 'Enter the email address you registered with.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
    return
  }

  verifying.value = true
  try {
    await verifyEmailOtp(email.value, otpCode.value)
    toast.add({
      title: 'Email Verified',
      description: 'Your operator account is now active.',
      color: 'success',
      icon: 'i-lucide-check-circle-2',
    })
    await redirectAfterAuth('/dashboard')
  }
  catch (err: any) {
    toast.add({
      title: 'Verification Failed',
      description: err?.message || 'Invalid or expired 6-digit verification code.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    verifying.value = false
  }
}

async function onResend() {
  if (!email.value) {
    toast.add({
      title: 'Email Required',
      description: 'Enter your email address first to resend verification.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
    return
  }

  resending.value = true
  try {
    await resendVerificationEmail(email.value)
    toast.add({
      title: 'Verification Email Sent',
      description: `A new 6-digit code and confirmation link were sent to ${email.value}.`,
      color: 'success',
      icon: 'i-lucide-mail-check',
    })
    startCooldown(60)
  }
  catch (err: any) {
    toast.add({
      title: 'Resend Failed',
      description: err?.message || 'Unable to resend verification email.',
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
          OPERATOR PROVISIONING // VERIFY EMAIL
        </span>
        <UBadge
          color="warning"
          variant="outline"
          size="xs"
          class="rounded-xs font-mono text-[10px]"
        >
          OTP or Link
        </UBadge>
      </div>
      <h1 class="font-sans text-xl font-bold text-highlighted sm:text-2xl">
        Verify your email
      </h1>
      <p class="font-sans text-xs leading-relaxed text-muted">
        <template v-if="email">
          We sent a 6-digit verification code and confirmation link to
          <span class="font-mono font-semibold text-highlighted">{{ email }}</span>.
        </template>
        <template v-else>
          Enter your email address and the 6-digit verification code sent to your inbox.
        </template>
      </p>
    </div>

    <!-- Body -->
    <div class="flex flex-col gap-4 p-5 sm:p-6">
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

      <!-- 6-Digit OTP Verification Form -->
      <form class="flex flex-col gap-4" @submit.prevent="onVerifyOtp">
        <UFormField
          v-if="!route.query.email"
          label="Work Email"
          class="font-mono text-xs font-bold text-highlighted"
        >
          <UInput
            v-model="email"
            type="email"
            autocomplete="email"
            placeholder="operator@domain.com"
            required
            class="w-full"
            :ui="{ base: 'rounded-xs font-sans text-xs' }"
          />
        </UFormField>

        <UFormField label="6-Digit Verification Code" class="font-mono text-xs font-bold text-highlighted">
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
        <span class="font-sans text-xs text-muted">
          Didn't receive the email?
        </span>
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

    <!-- Footer Bar -->
    <div class="border-t border-default bg-elevated/40 p-4 text-center font-sans text-xs text-muted">
      Already verified or want to switch accounts?
      <NuxtLink to="/auth/login" class="font-mono font-bold text-primary hover:underline">
        Back to sign in
      </NuxtLink>
    </div>
  </div>
</template>
