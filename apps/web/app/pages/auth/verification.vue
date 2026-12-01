<script setup lang="ts">
import { useAuthActions } from '~/composables/auth/use-auth-actions'
import { useAuthRedirect } from '~/composables/auth/use-auth-redirect'

definePageMeta({
  layout: 'auth',
})

useSeoMeta({
  title: 'Two-Factor Verification | NODEFOTA',
  description: 'Complete second-factor verification to unlock the NODEFOTA control plane.',
})

const toast = useToast()
const route = useRoute()
const user = useSupabaseUser()
const {
  getAuthenticatorAssuranceLevel,
  listMfaFactors,
  listPasskeys,
  getRecoveryCodesStatus,
  challengeAndVerifyMfaFactor,
  verifyWebauthnMfaChallenge,
  verifyRecoveryCode,
  signOut,
} = useAuthActions()
const { redirectAfterAuth } = useAuthRedirect()

type VerificationMethod = 'totp' | 'webauthn' | 'recovery'

const initializing = ref(true)
const verifying = ref(false)

const activeMethod = ref<VerificationMethod>('totp')
const verifiedTotpFactors = ref<any[]>([])
const verifiedWebauthnFactors = ref<any[]>([])
const registeredPasskeys = ref<any[]>([])
const hasRecoveryCodes = ref(false)

const selectedFactorId = ref('')
const code = ref('')

const nextPath = computed(() =>
  typeof route.query.next === 'string' && route.query.next.startsWith('/')
    ? route.query.next
    : undefined,
)

const availableMethods = computed(() => {
  const methods: { id: VerificationMethod, label: string, icon: string }[] = []

  if (verifiedTotpFactors.value.length > 0) {
    methods.push({
      id: 'totp',
      label: 'Authenticator App',
      icon: 'i-lucide-smartphone',
    })
  }

  if (verifiedWebauthnFactors.value.length > 0) {
    methods.push({
      id: 'webauthn',
      label: 'Passkey / Security Key',
      icon: 'i-lucide-key-round',
    })
  }

  if (hasRecoveryCodes.value || verifiedTotpFactors.value.length > 0 || verifiedWebauthnFactors.value.length > 0) {
    methods.push({
      id: 'recovery',
      label: 'Recovery Code',
      icon: 'i-lucide-life-buoy',
    })
  }

  return methods
})

async function loadVerificationState() {
  initializing.value = true
  try {
    if (!user.value) {
      await navigateTo('/auth/login', { replace: true })
      return
    }

    const aal = await getAuthenticatorAssuranceLevel()
    if (aal?.currentLevel === 'aal2' || aal?.nextLevel !== 'aal2') {
      await redirectAfterAuth(nextPath.value || '/dashboard')
      return
    }

    const [factorsRes, passkeysRes, recoveryRes] = await Promise.allSettled([
      listMfaFactors(),
      listPasskeys(),
      getRecoveryCodesStatus(),
    ])

    if (factorsRes.status === 'fulfilled') {
      verifiedTotpFactors.value = (factorsRes.value.totp || []).filter((f: any) => f.status === 'verified')
      verifiedWebauthnFactors.value = (factorsRes.value.webauthn || []).filter((f: any) => f.status === 'verified')
    }

    if (passkeysRes.status === 'fulfilled') {
      registeredPasskeys.value = passkeysRes.value || []
    }

    if (recoveryRes.status === 'fulfilled' && recoveryRes.value) {
      hasRecoveryCodes.value = (recoveryRes.value.remaining ?? 0) > 0
    }

    if (verifiedWebauthnFactors.value.length > 0 && verifiedTotpFactors.value.length === 0) {
      activeMethod.value = 'webauthn'
      selectedFactorId.value = verifiedWebauthnFactors.value[0].id
    }
    else if (verifiedTotpFactors.value.length > 0) {
      activeMethod.value = 'totp'
      selectedFactorId.value = verifiedTotpFactors.value[0].id
    }
    else {
      activeMethod.value = 'recovery'
    }
  }
  catch (err: any) {
    toast.add({
      title: 'Verification Initialization Failed',
      description: err?.message || 'Unable to initialize two-factor verification.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    initializing.value = false
  }
}

onMounted(loadVerificationState)

function switchMethod(method: VerificationMethod) {
  activeMethod.value = method
  code.value = ''

  if (method === 'totp') {
    selectedFactorId.value = verifiedTotpFactors.value[0]?.id || ''
  }
  else if (method === 'webauthn') {
    selectedFactorId.value = verifiedWebauthnFactors.value[0]?.id || ''
  }
}

async function handleVerify() {
  verifying.value = true
  try {
    if (activeMethod.value === 'totp') {
      const factorId = selectedFactorId.value || verifiedTotpFactors.value[0]?.id
      if (!factorId)
        throw new Error('No verified authenticator app found.')
      await challengeAndVerifyMfaFactor(factorId, code.value.trim())
    }
    else if (activeMethod.value === 'webauthn') {
      const factorId = selectedFactorId.value || verifiedWebauthnFactors.value[0]?.id
      if (!factorId)
        throw new Error('No verified security key or passkey MFA factor found.')
      await verifyWebauthnMfaChallenge(factorId)
    }
    else {
      await verifyRecoveryCode(code.value.trim())
    }

    toast.add({
      title: 'Identity Verified',
      description: 'Second-factor check completed. Unlocking control plane.',
      color: 'success',
      icon: 'i-lucide-shield-check',
    })

    await redirectAfterAuth(nextPath.value || '/dashboard')
  }
  catch (err: any) {
    toast.add({
      title: 'Verification Failed',
      description: err?.message || 'Verification failed. Check your credential and try again.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    verifying.value = false
  }
}

async function handleCancel() {
  await signOut('local')
}
</script>

<template>
  <div class="-mx-4 flex flex-col overflow-hidden border-y border-default bg-default sm:mx-0 sm:rounded-xs sm:border">
    <!-- Top Header Tile -->
    <div class="flex flex-col gap-2 border-b border-default bg-elevated/40 p-5 sm:p-6">
      <div class="flex items-center justify-between">
        <span class="font-mono text-[10px] font-bold tracking-wider text-primary uppercase">
          STEP 2 OF 2 // AAL2 VERIFICATION
        </span>
        <UBadge color="warning" variant="outline" size="xs" class="rounded-xs font-mono text-[10px]">
          2FA Required
        </UBadge>
      </div>
      <h1 class="font-sans text-xl font-bold text-highlighted sm:text-2xl">
        Verify your identity
      </h1>
      <p class="font-sans text-xs text-muted leading-relaxed">
        Complete two-factor verification using an enabled method on your account before continuing.
      </p>
    </div>

    <!-- Body -->
    <div class="flex flex-col gap-4 p-5 sm:p-6">
      <div v-if="initializing" class="flex flex-col items-center gap-3 py-6 text-center">
        <UIcon name="i-lucide-loader-2" class="size-6 animate-spin text-primary" />
        <p class="font-mono text-xs text-muted">
          Checking enrolled verification methods...
        </p>
      </div>

      <template v-else>
        <!-- Enabled Method Tabs -->
        <div v-if="availableMethods.length > 1" class="flex flex-wrap gap-1.5">
          <UButton
            v-for="method in availableMethods"
            :key="method.id"
            type="button"
            size="xs"
            :color="activeMethod === method.id ? 'primary' : 'neutral'"
            :variant="activeMethod === method.id ? 'solid' : 'outline'"
            :icon="method.icon"
            class="rounded-xs font-mono text-[11px]"
            @click="switchMethod(method.id)"
          >
            {{ method.label }}
          </UButton>
        </div>

        <!-- 1. AUTHENTICATOR APP (TOTP) -->
        <form v-if="activeMethod === 'totp'" class="flex flex-col gap-4" @submit.prevent="handleVerify">
          <UFormField
            v-if="verifiedTotpFactors.length > 1"
            label="Authenticator App"
            class="font-mono text-xs font-bold text-highlighted"
          >
            <USelect
              v-model="selectedFactorId"
              :items="verifiedTotpFactors.map(f => ({ label: f.friendly_name || 'Authenticator App', value: f.id }))"
              class="w-full rounded-xs font-mono text-xs"
            />
          </UFormField>

          <UFormField label="6-Digit Verification Code" class="font-mono text-xs font-bold text-highlighted">
            <UInput
              v-model="code"
              inputmode="numeric"
              autocomplete="one-time-code"
              maxlength="6"
              placeholder="000000"
              required
              class="w-full"
              :ui="{ base: 'rounded-xs font-mono text-sm tracking-widest' }"
            />
          </UFormField>

          <UButton
            type="submit"
            color="primary"
            variant="solid"
            size="md"
            :loading="verifying"
            :disabled="code.trim().length < 6"
            block
            class="rounded-xs font-mono text-xs font-bold"
          >
            Verify &amp; Continue
          </UButton>
        </form>

        <!-- 2. PASSKEY / HARDWARE SECURITY KEY (WEBAUTHN AAL2) -->
        <div v-else-if="activeMethod === 'webauthn'" class="flex flex-col gap-4">
          <UFormField
            v-if="verifiedWebauthnFactors.length > 1"
            label="Registered Security Key"
            class="font-mono text-xs font-bold text-highlighted"
          >
            <USelect
              v-model="selectedFactorId"
              :items="verifiedWebauthnFactors.map(f => ({ label: f.friendly_name || 'Security Key', value: f.id }))"
              class="w-full rounded-xs font-mono text-xs"
            />
          </UFormField>

          <p class="font-sans text-xs text-muted leading-relaxed">
            Touch your registered FIDO2 security key or verify with your platform authenticator when prompted by your browser.
          </p>

          <UButton
            type="button"
            color="primary"
            variant="solid"
            size="md"
            icon="i-lucide-fingerprint"
            :loading="verifying"
            block
            class="rounded-xs font-mono text-xs font-bold"
            @click="handleVerify"
          >
            Verify with Passkey / Security Key
          </UButton>
        </div>

        <!-- 3. SINGLE-USE RECOVERY CODE -->
        <form v-else class="flex flex-col gap-4" @submit.prevent="handleVerify">
          <UFormField label="Single-Use Recovery Code" class="font-mono text-xs font-bold text-highlighted">
            <UInput
              v-model="code"
              placeholder="XXXX-XXXX"
              required
              class="w-full"
              :ui="{ base: 'rounded-xs font-mono text-xs tracking-wider' }"
            />
          </UFormField>

          <UButton
            type="submit"
            color="primary"
            variant="solid"
            size="md"
            :loading="verifying"
            :disabled="code.trim().length < 6"
            block
            class="rounded-xs font-mono text-xs font-bold"
          >
            Redeem Recovery Code
          </UButton>
        </form>
      </template>
    </div>

    <!-- Footer Bar -->
    <div class="border-t border-default bg-elevated/40 p-4 text-center">
      <UButton
        type="button"
        color="neutral"
        variant="ghost"
        size="xs"
        class="rounded-xs font-mono text-xs text-muted hover:text-highlighted"
        @click="handleCancel"
      >
        Cancel &amp; Sign Out
      </UButton>
    </div>
  </div>
</template>
