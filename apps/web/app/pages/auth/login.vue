<script setup lang="ts">
import type { LoginInput } from '~/types/auth'
import { useAuthActions } from '~/composables/auth/use-auth-actions'
import { useAuthRedirect } from '~/composables/auth/use-auth-redirect'
import { loginSchema } from '~/types/auth'

definePageMeta({
  layout: 'auth',
})

useSeoMeta({
  title: 'Sign In | NODEFOTA',
  description: 'Authenticate to manage your IoT fleets, firmware releases, and OTA deployment campaigns.',
})

const toast = useToast()
const {
  signInWithPassword,
  signInWithPasskey,
  resendVerificationEmail,
  getAuthenticatorAssuranceLevel,
} = useAuthActions()

const { redirectAfterAuth } = useAuthRedirect()

const state = reactive<LoginInput>({ email: '', password: '' })
const loading = ref(false)
const passkeyLoading = ref(false)
const errorMsg = ref<string | null>(null)

const isBusy = computed(() => loading.value || passkeyLoading.value)

async function handlePostLogin(method: 'credentials' | 'passkey') {
  const aal = await getAuthenticatorAssuranceLevel().catch(() => null)
  if (aal?.currentLevel !== 'aal2' && aal?.nextLevel === 'aal2') {
    toast.add({
      title: '2FA Verification Required',
      description: 'Primary authentication succeeded. Complete second-factor verification to continue.',
      color: 'warning',
      icon: 'i-lucide-shield-alert',
    })
    await navigateTo('/auth/verification', { replace: true })
    return
  }

  toast.add({
    title: 'Signed In',
    description: method === 'passkey'
      ? 'Passkey verified. Welcome back to NODEFOTA.'
      : 'Operator authenticated. Welcome back to NODEFOTA.',
    color: 'success',
    icon: 'i-lucide-check-circle-2',
  })

  await redirectAfterAuth('/dashboard')
}

async function onSubmit() {
  loading.value = true
  errorMsg.value = null
  try {
    await signInWithPassword(state)
    await handlePostLogin('credentials')
  }
  catch (err: any) {
    const isUnconfirmed = err?.code === 'email_not_confirmed'
      || /email not confirmed/i.test(err?.message || '')

    if (isUnconfirmed) {
      const targetEmail = state.email.trim()
      await resendVerificationEmail(targetEmail).catch(() => {})
      await navigateTo({
        path: '/auth/verify-email',
        query: { email: targetEmail, reason: 'unconfirmed' },
      }, { replace: true })
      return
    }

    errorMsg.value = err?.message || 'Invalid credentials'
  }
  finally {
    loading.value = false
  }
}

async function onPasskeySignIn() {
  passkeyLoading.value = true
  errorMsg.value = null
  try {
    await signInWithPasskey()
    await handlePostLogin('passkey')
  }
  catch (err: any) {
    errorMsg.value = err?.message || 'Passkey authentication failed or was cancelled.'
  }
  finally {
    passkeyLoading.value = false
  }
}
</script>

<template>
  <div class="-mx-4 flex flex-col overflow-hidden border-y border-default bg-default sm:mx-0 sm:rounded-xs sm:border">
    <!-- Top Header Tile -->
    <div class="flex flex-col gap-2 border-b border-default bg-elevated/40 p-5 sm:p-6">
      <div class="flex items-center justify-between">
        <span class="font-mono text-[10px] font-bold tracking-wider text-primary uppercase">
          OPERATOR ACCESS // AUTH
        </span>
        <UBadge
          color="neutral"
          variant="outline"
          size="xs"
          class="rounded-xs font-mono text-[10px]"
        >
          WebAuthn / OAuth / JWT
        </UBadge>
      </div>
      <h1 class="font-sans text-xl font-bold text-highlighted sm:text-2xl">
        Sign in to NODEFOTA
      </h1>
      <p class="font-sans text-xs text-muted leading-relaxed">
        Authenticate with a registered passkey, connected identity provider, or operator credentials.
      </p>
    </div>

    <!-- Primary Credentials -->
    <div class="flex flex-col gap-4 p-5 sm:p-6">
      <UAlert
        v-if="errorMsg"
        color="error"
        variant="subtle"
        icon="i-lucide-alert-triangle"
        :title="errorMsg"
        class="rounded-xs text-xs"
      />

      <!-- Passkey Sign-In -->
      <UButton
        type="button"
        color="neutral"
        variant="outline"
        size="md"
        icon="i-lucide-fingerprint"
        :loading="passkeyLoading"
        :disabled="isBusy"
        block
        class="rounded-xs font-mono text-xs font-bold"
        @click="onPasskeySignIn"
      >
        Sign in with Passkey
      </UButton>

      <AuthOAuthButtons :disabled="isBusy" @error="errorMsg = $event" />

      <UForm :schema="loginSchema" :state="state" class="flex flex-col gap-4" @submit="onSubmit">
        <UFormField label="Work Email" name="email" class="font-mono text-xs font-bold text-highlighted">
          <UInput
            v-model="state.email"
            type="email"
            autocomplete="email webauthn"
            placeholder="operator@domain.com"
            size="sm"
            class="w-full rounded-xs font-sans text-xs"
          />
        </UFormField>

        <UFormField label="Password" name="password" class="font-mono text-xs font-bold text-highlighted">
          <template #hint>
            <NuxtLink to="/auth/forgot-password" class="font-mono text-[11px] font-normal text-primary hover:underline">
              Forgot password?
            </NuxtLink>
          </template>
          <UInput
            v-model="state.password"
            type="password"
            autocomplete="current-password"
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
            :disabled="isBusy"
            block
            class="rounded-xs font-mono text-xs font-bold"
          >
            Sign In
          </UButton>
        </div>
      </UForm>
    </div>

    <!-- Footer Bar -->
    <div class="border-t border-default bg-elevated/40 p-4 text-center font-sans text-xs text-muted">
      Don't have an operator account?
      <NuxtLink to="/auth/register" class="font-mono font-bold text-primary hover:underline">
        Create account
      </NuxtLink>
    </div>
  </div>
</template>
