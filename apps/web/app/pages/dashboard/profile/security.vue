<script setup lang="ts">
import { useAuthActions } from '~/composables/auth/use-auth-actions'

definePageMeta({
  name: 'DashboardProfileSecurity',
  layout: 'dashboard',
  pageTransition: false,
})

useSeoMeta({
  title: 'Security, MFA & Passkeys | NODEFOTA',
})

const toast = useToast()

const {
  enrollPasskey,
  listPasskeys,
  deletePasskey,
  listMfaFactors,
  enrollTotpFactor,
  enrollSecurityKeyFactor,
  challengeAndVerifyMfaFactor,
  unenrollMfaFactor,
  getAuthenticatorAssuranceLevel,
  elevateToAal2,
  getRecoveryCodesStatus,
  generateRecoveryCodes,
  updatePassword,
  signOut,
} = useAuthActions()

interface CredentialItem {
  id: string
  friendly_name?: string
  created_at?: string
  status?: string
  factor_type?: string
}

const loadingSecurity = ref(true)
const assuranceLevel = ref<{ currentLevel: string | null, nextLevel: string | null }>({
  currentLevel: 'aal1',
  nextLevel: 'aal1',
})

// AAL2 Step-Up Verification
const isStepUpModalOpen = ref(false)
const stepUpCode = ref('')
const verifyingStepUp = ref(false)
const pendingAfterStepUp = ref<(() => Promise<void>) | null>(null)

// 1. WebAuthn Passkeys (Passwordless AAL1)
const passkeys = ref<CredentialItem[]>([])
const isPasskeyModalOpen = ref(false)
const passkeyName = ref('')
const enrollingPasskey = ref(false)

// 2. Authenticator App (TOTP MFA AAL2)
const totpFactors = ref<CredentialItem[]>([])
const isTotpModalOpen = ref(false)
const totpFriendlyName = ref('')
const totpEnrollment = ref<{ id: string, qrCode: string, secret: string } | null>(null)
const totpVerifyCode = ref('')
const enrollingTotp = ref(false)
const verifyingTotp = ref(false)
const copiedSecret = ref(false)

// 3. Hardware Security Keys (WebAuthn MFA AAL2)
const securityKeyFactors = ref<CredentialItem[]>([])
const isSecurityKeyModalOpen = ref(false)
const securityKeyName = ref('')
const enrollingSecurityKey = ref(false)

// 4. Recovery Codes
const recoveryStatus = ref<{ remaining?: number, total?: number, generated_at?: string } | null>(null)
const generatedCodes = ref<string[]>([])
const isRecoveryModalOpen = ref(false)
const generatingCodes = ref(false)
const copiedCodes = ref(false)

// 5. Password & Session Revocation
const updatingPassword = ref(false)
const revokingSessions = ref(false)
const passwordForm = reactive({
  newPassword: '',
  confirmPassword: '',
})

const hasVerifiedMfa = computed(() =>
  [
    ...totpFactors.value,
    ...securityKeyFactors.value,
  ].some(f => f.status === 'verified'),
)

const needsAal2StepUp = computed(() =>
  assuranceLevel.value.currentLevel !== 'aal2'
  && assuranceLevel.value.nextLevel === 'aal2',
)

async function refreshSecurityState() {
  loadingSecurity.value = true
  try {
    const [pkList, mfaData, aal, recStatus] = await Promise.allSettled([
      listPasskeys(),
      listMfaFactors(),
      getAuthenticatorAssuranceLevel(),
      getRecoveryCodesStatus(),
    ])

    if (pkList.status === 'fulfilled')
      passkeys.value = pkList.value

    if (mfaData.status === 'fulfilled') {
      totpFactors.value = mfaData.value.totp
      securityKeyFactors.value = mfaData.value.webauthn
    }

    if (aal.status === 'fulfilled' && aal.value) {
      assuranceLevel.value = {
        currentLevel: aal.value.currentLevel,
        nextLevel: aal.value.nextLevel,
      }
    }

    if (recStatus.status === 'fulfilled')
      recoveryStatus.value = recStatus.value
  }
  finally {
    loadingSecurity.value = false
  }
}

onMounted(refreshSecurityState)

function requireAal2(action: () => Promise<void>) {
  if (needsAal2StepUp.value) {
    stepUpCode.value = ''
    pendingAfterStepUp.value = action
    isStepUpModalOpen.value = true
    return
  }
  void action()
}

async function handleVerifyStepUp() {
  if (stepUpCode.value.trim().length < 6)
    return
  verifyingStepUp.value = true
  try {
    await elevateToAal2(stepUpCode.value.trim())
    await refreshSecurityState()
    isStepUpModalOpen.value = false
    stepUpCode.value = ''
    if (pendingAfterStepUp.value) {
      const nextAction = pendingAfterStepUp.value
      pendingAfterStepUp.value = null
      await nextAction()
    }
    else {
      toast.add({
        title: 'Session Elevated',
        description: 'Session elevated to AAL2.',
        color: 'success',
        icon: 'i-lucide-shield-check',
      })
    }
  }
  catch (err: any) {
    toast.add({
      title: 'Verification Failed',
      description: err?.message || 'Invalid 6-digit authenticator code.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    verifyingStepUp.value = false
  }
}

/* ---------------- PASSKEYS (AAL1) ---------------- */
function openPasskeyModal() {
  requireAal2(async () => {
    isPasskeyModalOpen.value = true
  })
}

async function handleEnrollPasskey() {
  enrollingPasskey.value = true
  try {
    const label = passkeyName.value.trim() || 'Operator Platform Passkey'
    await enrollPasskey(label)
    await refreshSecurityState()
    passkeyName.value = ''
    isPasskeyModalOpen.value = false
    toast.add({
      title: 'Passkey Registered',
      description: 'You can now use "Sign in with Passkey" on the login screen.',
      color: 'success',
      icon: 'i-lucide-fingerprint',
    })
  }
  catch (err: any) {
    if (err?.code === 'insufficient_aal') {
      isPasskeyModalOpen.value = false
      openPasskeyModal()
      return
    }
    toast.add({
      title: 'Passkey Error',
      description: err?.message || 'Unable to register passkey on this device or browser.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    enrollingPasskey.value = false
  }
}

function handleRemovePasskey(passkeyId: string) {
  requireAal2(async () => {
    try {
      await deletePasskey(passkeyId)
      passkeys.value = passkeys.value.filter(p => p.id !== passkeyId)
      toast.add({
        title: 'Passkey Removed',
        description: 'Passkey credential removed.',
        color: 'success',
        icon: 'i-lucide-check-circle-2',
      })
    }
    catch (err: any) {
      toast.add({
        title: 'Removal Failed',
        description: err?.message || 'Failed to remove passkey.',
        color: 'error',
        icon: 'i-lucide-alert-triangle',
      })
    }
  })
}

/* ---------------- AUTHENTICATOR APP (TOTP MFA) ---------------- */
function openTotpModal() {
  totpFriendlyName.value = ''
  totpEnrollment.value = null
  totpVerifyCode.value = ''
  copiedSecret.value = false
  isTotpModalOpen.value = true
}

async function handleStartTotpEnroll() {
  enrollingTotp.value = true
  try {
    const label = totpFriendlyName.value.trim() || 'Authenticator App'
    const data = await enrollTotpFactor(label)
    totpEnrollment.value = {
      id: data.id,
      qrCode: data.totp.qr_code,
      secret: data.totp.secret,
    }
  }
  catch (err: any) {
    toast.add({
      title: 'Enrollment Failed',
      description: err?.message || 'Failed to initialize TOTP enrollment.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
    isTotpModalOpen.value = false
  }
  finally {
    enrollingTotp.value = false
  }
}

async function handleVerifyTotpEnroll() {
  if (!totpEnrollment.value || totpVerifyCode.value.trim().length < 6)
    return
  verifyingTotp.value = true
  try {
    await challengeAndVerifyMfaFactor(totpEnrollment.value.id, totpVerifyCode.value.trim())
    await refreshSecurityState()
    isTotpModalOpen.value = false
    totpEnrollment.value = null
    totpVerifyCode.value = ''
    toast.add({
      title: 'Authenticator Enabled',
      description: 'Authenticator app verified and enabled. Your session is now elevated to AAL2.',
      color: 'success',
      icon: 'i-lucide-shield-check',
    })
  }
  catch (err: any) {
    toast.add({
      title: 'Verification Failed',
      description: err?.message || 'Invalid 6-digit verification code.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    verifyingTotp.value = false
  }
}

async function copyTotpSecret() {
  if (!totpEnrollment.value?.secret)
    return
  await navigator.clipboard.writeText(totpEnrollment.value.secret)
  copiedSecret.value = true
  toast.add({
    title: 'Copied',
    description: 'TOTP setup secret copied to clipboard.',
    color: 'neutral',
    icon: 'i-lucide-copy',
  })
}

/* ---------------- HARDWARE SECURITY KEYS (WEBAUTHN MFA) ---------------- */
async function handleEnrollSecurityKey() {
  enrollingSecurityKey.value = true
  try {
    const label = securityKeyName.value.trim() || 'Hardware Security Key'
    const enrolled = await enrollSecurityKeyFactor(label)
    if (enrolled?.id && enrolled?.status !== 'verified') {
      await challengeAndVerifyMfaFactor(enrolled.id)
    }
    await refreshSecurityState()
    securityKeyName.value = ''
    isSecurityKeyModalOpen.value = false
    toast.add({
      title: 'Security Key Registered',
      description: 'Hardware security key registered for two-factor (AAL2) verification.',
      color: 'success',
      icon: 'i-lucide-key-round',
    })
  }
  catch (err: any) {
    toast.add({
      title: 'Security Key Error',
      description: err?.message || 'Failed to enroll security key. Ensure GOTRUE_MFA_WEBAUTHN_ENROLL_ENABLED=true is set.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    enrollingSecurityKey.value = false
  }
}

async function handleUnenrollMfa(factorId: string, label: string) {
  try {
    await unenrollMfaFactor(factorId)
    await refreshSecurityState()
    toast.add({
      title: 'Factor Removed',
      description: `${label} removed from your account.`,
      color: 'success',
      icon: 'i-lucide-check-circle-2',
    })
  }
  catch (err: any) {
    toast.add({
      title: 'Removal Failed',
      description: err?.message || `Failed to remove ${label}.`,
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
}

/* ---------------- RECOVERY CODES ---------------- */
async function handleGenerateRecoveryCodes() {
  generatingCodes.value = true
  copiedCodes.value = false
  try {
    const codes = await generateRecoveryCodes()
    generatedCodes.value = Array.isArray(codes)
      ? codes
      : []
    isRecoveryModalOpen.value = true
    await refreshSecurityState()
  }
  catch (err: any) {
    toast.add({
      title: 'Generation Failed',
      description: err?.message || 'Failed to generate recovery codes.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    generatingCodes.value = false
  }
}

async function copyRecoveryCodes() {
  if (!generatedCodes.value.length)
    return
  await navigator.clipboard.writeText(generatedCodes.value.join('\n'))
  copiedCodes.value = true
  toast.add({
    title: 'Copied',
    description: 'Recovery codes copied to clipboard.',
    color: 'neutral',
    icon: 'i-lucide-copy',
  })
}

function downloadRecoveryCodes() {
  if (!generatedCodes.value.length)
    return
  const content = [
    'NODEFOTA - SINGLE-USE MFA RECOVERY CODES',
    `Generated: ${new Date().toISOString()}`,
    'Store these codes in an offline password manager or hardware vault.',
    'Each code can be used once if you lose access to your authenticator app or security key.',
    '',
    ...generatedCodes.value,
  ].join('\n')

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'nodefota-recovery-codes.txt'
  link.click()
  URL.revokeObjectURL(url)
}

/* ---------------- PASSWORD & SESSIONS ---------------- */
async function handleChangePassword() {
  if (passwordForm.newPassword.length < 8) {
    toast.add({
      title: 'Invalid Password',
      description: 'Password must be at least 8 characters.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
    return
  }
  if (passwordForm.newPassword !== passwordForm.confirmPassword) {
    toast.add({
      title: 'Mismatch',
      description: 'Passwords do not match.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
    return
  }

  updatingPassword.value = true
  try {
    await updatePassword(passwordForm.newPassword)
    passwordForm.newPassword = ''
    passwordForm.confirmPassword = ''
    toast.add({
      title: 'Password Updated',
      description: 'Operator password updated successfully.',
      color: 'success',
      icon: 'i-lucide-check-circle-2',
    })
  }
  catch (err: any) {
    toast.add({
      title: 'Update Failed',
      description: err?.message || 'Failed to update password.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
  }
  finally {
    updatingPassword.value = false
  }
}

async function handleSignOutAllSessions() {
  revokingSessions.value = true
  try {
    await signOut('global')
  }
  catch (err: any) {
    toast.add({
      title: 'Revocation Failed',
      description: err?.message || 'Failed to revoke sessions.',
      color: 'error',
      icon: 'i-lucide-alert-triangle',
    })
    revokingSessions.value = false
  }
}
</script>

<template>
  <div class="flex min-w-0 flex-1">
    <UDashboardPanel id="profile-security">
      <template #header>
        <UDashboardNavbar title="Security, MFA & Passkeys">
          <template #leading>
            <UDashboardSidebarCollapse class="rounded-xs" />
          </template>

          <template #right>
            <UButton
              v-if="needsAal2StepUp"
              color="warning"
              variant="subtle"
              size="xs"
              icon="i-lucide-shield-alert"
              class="rounded-xs font-mono text-[10px]"
              @click="() => { pendingAfterStepUp = null; stepUpCode = ''; isStepUpModalOpen = true }"
            >
              SESSION: AAL1 (VERIFY 2FA)
            </UButton>
            <UBadge
              v-else
              :color="assuranceLevel.currentLevel === 'aal2' ? 'success' : 'neutral'"
              variant="subtle"
              size="xs"
              class="rounded-xs font-mono text-[10px]"
            >
              SESSION: {{ (assuranceLevel.currentLevel || 'aal1').toUpperCase() }}
            </UBadge>
            <AppThemeToggle />
          </template>
        </UDashboardNavbar>

        <DashboardProfileNav />
      </template>

      <template #body>
        <div class="w-full space-y-6">
          <!-- 1. WEBAUTHN PASSKEYS (PASSWORDLESS SIGN-IN) -->
          <div class="overflow-hidden rounded-xs border border-default bg-default">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default bg-elevated/40 p-5">
              <div class="flex flex-col gap-1">
                <div class="flex items-center gap-2">
                  <UIcon name="i-lucide-fingerprint" class="size-4 text-primary" aria-hidden="true" />
                  <h2 class="font-mono text-xs font-bold tracking-wider text-highlighted uppercase">
                    PASSKEYS (PASSWORDLESS SIGN-IN)
                  </h2>
                </div>
                <p class="font-sans text-xs text-muted">
                  Sign in directly using Touch ID, Windows Hello, or a passkey without entering a password.
                </p>
              </div>

              <UButton
                color="primary"
                variant="solid"
                size="xs"
                icon="i-lucide-plus"
                class="rounded-xs font-mono text-xs font-bold"
                @click="openPasskeyModal"
              >
                Add Passkey
              </UButton>
            </div>

            <div v-if="loadingSecurity" class="p-5 font-mono text-xs text-muted">
              Loading credentials...
            </div>

            <div v-else-if="passkeys.length === 0" class="p-5">
              <p class="font-sans text-xs text-muted">
                No passkeys registered yet. Add a platform passkey to enable one-tap sign-in on the login screen.
              </p>
            </div>

            <div v-else class="divide-y divide-default">
              <div
                v-for="pk in passkeys"
                :key="pk.id"
                class="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
              >
                <div class="flex items-center gap-3">
                  <div class="flex size-8 items-center justify-center rounded-xs border border-primary/30 bg-primary/10 text-primary">
                    <UIcon name="i-lucide-fingerprint" class="size-4" aria-hidden="true" />
                  </div>
                  <div class="flex flex-col gap-0.5">
                    <div class="flex items-center gap-2">
                      <span class="font-mono text-xs font-bold text-highlighted">
                        {{ pk.friendly_name || 'Platform Passkey' }}
                      </span>
                      <UBadge color="primary" variant="subtle" size="xs" class="rounded-xs font-mono text-[10px]">
                        Passkey
                      </UBadge>
                    </div>
                    <span class="font-mono text-[11px] text-muted">
                      ID: {{ pk.id.slice(0, 14) }}...
                    </span>
                  </div>
                </div>

                <UButton
                  color="error"
                  variant="outline"
                  size="xs"
                  icon="i-lucide-trash-2"
                  class="w-fit rounded-xs font-mono text-xs"
                  @click="handleRemovePasskey(pk.id)"
                >
                  Remove
                </UButton>
              </div>
            </div>
          </div>

          <!-- 2. AUTHENTICATOR APP (TOTP 2FA) -->
          <div class="overflow-hidden rounded-xs border border-default bg-default">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default bg-elevated/40 p-5">
              <div class="flex flex-col gap-1">
                <div class="flex items-center gap-2">
                  <UIcon name="i-lucide-smartphone" class="size-4 text-primary" aria-hidden="true" />
                  <h2 class="font-mono text-xs font-bold tracking-wider text-highlighted uppercase">
                    AUTHENTICATOR APP (TOTP 2FA)
                  </h2>
                </div>
                <p class="font-sans text-xs text-muted">
                  Use an authenticator app (1Password, Google Authenticator, Authy) to generate 6-digit verification codes.
                </p>
              </div>

              <UButton
                color="neutral"
                variant="outline"
                size="xs"
                icon="i-lucide-qr-code"
                class="rounded-xs font-mono text-xs font-bold"
                @click="openTotpModal"
              >
                Set Up App
              </UButton>
            </div>

            <div v-if="totpFactors.length === 0" class="p-5">
              <p class="font-sans text-xs text-muted">
                No authenticator app configured. Enroll a TOTP app to protect firmware signing and PKI operations with AAL2.
              </p>
            </div>

            <div v-else class="divide-y divide-default">
              <div
                v-for="factor in totpFactors"
                :key="factor.id"
                class="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
              >
                <div class="flex items-center gap-3">
                  <div class="flex size-8 items-center justify-center rounded-xs border border-default bg-elevated text-highlighted">
                    <UIcon name="i-lucide-shield-check" class="size-4 text-success" aria-hidden="true" />
                  </div>
                  <div class="flex flex-col gap-0.5">
                    <div class="flex items-center gap-2">
                      <span class="font-mono text-xs font-bold text-highlighted">
                        {{ factor.friendly_name || 'Authenticator App' }}
                      </span>
                      <UBadge
                        :color="factor.status === 'verified' ? 'success' : 'warning'"
                        variant="subtle"
                        size="xs"
                        class="rounded-xs font-mono text-[10px]"
                      >
                        {{ factor.status === 'verified' ? 'Verified (AAL2)' : 'Unverified' }}
                      </UBadge>
                    </div>
                    <span class="font-mono text-[11px] text-muted">
                      Factor ID: {{ factor.id.slice(0, 14) }}...
                    </span>
                  </div>
                </div>

                <UButton
                  color="error"
                  variant="outline"
                  size="xs"
                  icon="i-lucide-trash-2"
                  class="w-fit rounded-xs font-mono text-xs"
                  @click="handleUnenrollMfa(factor.id, factor.friendly_name || 'Authenticator app')"
                >
                  Remove
                </UButton>
              </div>
            </div>
          </div>

          <!-- 3. HARDWARE SECURITY KEYS (WEBAUTHN MFA AAL2) -->
          <div class="overflow-hidden rounded-xs border border-default bg-default">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default bg-elevated/40 p-5">
              <div class="flex flex-col gap-1">
                <div class="flex items-center gap-2">
                  <UIcon name="i-lucide-key-round" class="size-4 text-primary" aria-hidden="true" />
                  <h2 class="font-mono text-xs font-bold tracking-wider text-highlighted uppercase">
                    HARDWARE SECURITY KEYS (2FA / AAL2)
                  </h2>
                </div>
                <p class="font-sans text-xs text-muted">
                  Register physical FIDO2 security keys (YubiKey, SoloKey, Titan) as a second authentication factor.
                </p>
              </div>

              <UButton
                color="neutral"
                variant="outline"
                size="xs"
                icon="i-lucide-plus"
                class="rounded-xs font-mono text-xs font-bold"
                @click="isSecurityKeyModalOpen = true"
              >
                Add Security Key
              </UButton>
            </div>

            <div v-if="securityKeyFactors.length === 0" class="p-5">
              <p class="font-sans text-xs text-muted">
                No hardware security keys enrolled for two-factor verification.
              </p>
            </div>

            <div v-else class="divide-y divide-default">
              <div
                v-for="sk in securityKeyFactors"
                :key="sk.id"
                class="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
              >
                <div class="flex items-center gap-3">
                  <div class="flex size-8 items-center justify-center rounded-xs border border-default bg-elevated text-highlighted">
                    <UIcon name="i-lucide-usb" class="size-4 text-primary" aria-hidden="true" />
                  </div>
                  <div class="flex flex-col gap-0.5">
                    <div class="flex items-center gap-2">
                      <span class="font-mono text-xs font-bold text-highlighted">
                        {{ sk.friendly_name || 'Hardware Security Key' }}
                      </span>
                      <UBadge
                        :color="sk.status === 'verified' ? 'success' : 'warning'"
                        variant="subtle"
                        size="xs"
                        class="rounded-xs font-mono text-[10px]"
                      >
                        {{ sk.status === 'verified' ? 'Verified (AAL2)' : 'Pending Verification' }}
                      </UBadge>
                    </div>
                    <span class="font-mono text-[11px] text-muted">
                      Factor ID: {{ sk.id.slice(0, 14) }}...
                    </span>
                  </div>
                </div>

                <UButton
                  color="error"
                  variant="outline"
                  size="xs"
                  icon="i-lucide-trash-2"
                  class="w-fit rounded-xs font-mono text-xs"
                  @click="handleUnenrollMfa(sk.id, sk.friendly_name || 'Security key')"
                >
                  Remove
                </UButton>
              </div>
            </div>
          </div>

          <!-- 4. MFA RECOVERY CODES -->
          <div class="flex flex-col justify-between gap-4 rounded-xs border border-default bg-default p-6 sm:flex-row sm:items-center">
            <div class="flex flex-col gap-1">
              <div class="flex items-center gap-2">
                <UIcon name="i-lucide-life-buoy" class="size-4 text-primary" aria-hidden="true" />
                <h2 class="font-mono text-xs font-bold tracking-wider text-highlighted uppercase">
                  SINGLE-USE RECOVERY CODES
                </h2>
                <UBadge
                  v-if="recoveryStatus?.remaining !== undefined"
                  :color="recoveryStatus.remaining > 2 ? 'success' : 'warning'"
                  variant="subtle"
                  size="xs"
                  class="rounded-xs font-mono text-[10px]"
                >
                  {{ recoveryStatus.remaining }} REMAINING
                </UBadge>
              </div>
              <p class="font-sans text-xs text-muted">
                Emergency single-use backup codes in case you lose access to your authenticator app or hardware security key.
                <span v-if="!hasVerifiedMfa" class="text-warning">
                  Verify at least one Authenticator App or Security Key first.
                </span>
              </p>
            </div>

            <UButton
              color="neutral"
              variant="outline"
              size="sm"
              icon="i-lucide-refresh-cw"
              :loading="generatingCodes"
              :disabled="!hasVerifiedMfa"
              class="w-fit shrink-0 rounded-xs font-mono text-xs font-bold"
              @click="handleGenerateRecoveryCodes"
            >
              {{ recoveryStatus?.remaining ? 'Regenerate Codes' : 'Generate Codes' }}
            </UButton>
          </div>

          <!-- 5. OPERATOR PASSWORD ROTATION -->
          <form class="flex flex-col gap-4 rounded-xs border border-default bg-default p-6" @submit.prevent="handleChangePassword">
            <div class="border-b border-default pb-3">
              <h3 class="font-mono text-xs font-bold tracking-wider text-highlighted uppercase">
                OPERATOR PASSWORD
              </h3>
              <p class="mt-1 font-sans text-xs text-muted">
                Rotate your account password. Use at least 12 characters with mixed case, digits, and symbols.
              </p>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <UFormField label="New Password">
                <UInput
                  v-model="passwordForm.newPassword"
                  type="password"
                  autocomplete="new-password"
                  placeholder="••••••••••••"
                  :ui="{ base: 'rounded-xs font-mono text-xs' }"
                />
              </UFormField>

              <UFormField label="Confirm New Password">
                <UInput
                  v-model="passwordForm.confirmPassword"
                  type="password"
                  autocomplete="new-password"
                  placeholder="••••••••••••"
                  :ui="{ base: 'rounded-xs font-mono text-xs' }"
                />
              </UFormField>
            </div>

            <div class="flex justify-end pt-2">
              <UButton type="submit" color="neutral" variant="outline" size="sm" :loading="updatingPassword" class="rounded-xs font-mono text-xs font-bold">
                Update Password
              </UButton>
            </div>
          </form>

          <!-- 6. GLOBAL SESSION REVOCATION -->
          <div class="flex flex-col justify-between gap-4 rounded-xs border border-default bg-default p-6 sm:flex-row sm:items-center">
            <div class="flex flex-col gap-1">
              <h3 class="font-mono text-xs font-bold tracking-wider text-highlighted uppercase">
                GLOBAL SESSION REVOCATION
              </h3>
              <p class="font-sans text-xs text-muted">
                Invalidate all active refresh tokens across every browser and workstation immediately.
              </p>
            </div>

            <UButton
              color="warning"
              variant="outline"
              size="sm"
              icon="i-lucide-log-out"
              :loading="revokingSessions"
              class="w-fit shrink-0 rounded-xs font-mono text-xs font-bold"
              @click="handleSignOutAllSessions"
            >
              Sign Out All Devices
            </UButton>
          </div>

          <!-- MODAL 1: ENROLL PASSKEY -->
          <UModal v-model:open="isPasskeyModalOpen" title="Register Passwordless Passkey">
            <template #body>
              <form class="flex flex-col gap-4" @submit.prevent="handleEnrollPasskey">
                <p class="font-sans text-xs text-muted leading-relaxed">
                  Your browser will prompt you to verify using Touch ID, Face ID, Windows Hello, or a hardware authenticator.
                </p>

                <UFormField label="Passkey Label">
                  <UInput
                    v-model="passkeyName"
                    placeholder="e.g. MacBook Touch ID"
                    :ui="{ base: 'rounded-xs font-mono text-xs' }"
                  />
                </UFormField>

                <div class="flex justify-end gap-2 pt-2">
                  <UButton color="neutral" variant="outline" size="sm" class="rounded-xs font-mono text-xs" @click="isPasskeyModalOpen = false">
                    Cancel
                  </UButton>
                  <UButton type="submit" color="primary" variant="solid" size="sm" icon="i-lucide-fingerprint" :loading="enrollingPasskey" class="rounded-xs font-mono text-xs font-bold">
                    Register Passkey
                  </UButton>
                </div>
              </form>
            </template>
          </UModal>

          <!-- MODAL 2: ENROLL & VERIFY TOTP AUTHENTICATOR APP -->
          <UModal v-model:open="isTotpModalOpen" title="Set Up Authenticator App (TOTP)">
            <template #body>
              <form v-if="!totpEnrollment" class="flex flex-col gap-4" @submit.prevent="handleStartTotpEnroll">
                <p class="font-sans text-xs text-muted leading-relaxed">
                  Generate a TOTP secret QR code to scan with 1Password, Google Authenticator, or Authy.
                </p>

                <UFormField label="App / Device Label">
                  <UInput
                    v-model="totpFriendlyName"
                    placeholder="e.g. 1Password Vault or Pixel Authenticator"
                    :ui="{ base: 'rounded-xs font-mono text-xs' }"
                  />
                </UFormField>

                <div class="flex justify-end gap-2 pt-2">
                  <UButton color="neutral" variant="outline" size="sm" class="rounded-xs font-mono text-xs" @click="isTotpModalOpen = false">
                    Cancel
                  </UButton>
                  <UButton type="submit" color="primary" variant="solid" size="sm" :loading="enrollingTotp" class="rounded-xs font-mono text-xs font-bold">
                    Generate QR Code
                  </UButton>
                </div>
              </form>

              <form v-else class="flex flex-col gap-4" @submit.prevent="handleVerifyTotpEnroll">
                <p class="font-sans text-xs text-muted leading-relaxed">
                  1. Scan this QR code in your authenticator app (or copy the setup key below).
                </p>

                <div class="flex flex-col items-center gap-3 rounded-xs border border-default bg-white p-4">
                  <img
                    :src="totpEnrollment.qrCode"
                    alt="TOTP Authenticator QR Code"
                    class="size-44"
                  >
                </div>

                <div class="flex items-center justify-between gap-2 rounded-xs border border-default bg-elevated/40 px-3 py-2">
                  <code class="truncate font-mono text-xs text-highlighted select-all">
                    {{ totpEnrollment.secret }}
                  </code>
                  <UButton
                    type="button"
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    :icon="copiedSecret ? 'i-lucide-check' : 'i-lucide-copy'"
                    class="shrink-0 rounded-xs font-mono text-xs"
                    @click="copyTotpSecret"
                  >
                    {{ copiedSecret ? 'Copied' : 'Copy' }}
                  </UButton>
                </div>

                <UFormField label="2. Enter 6-Digit Verification Code">
                  <UInput
                    v-model="totpVerifyCode"
                    inputmode="numeric"
                    maxlength="6"
                    placeholder="000000"
                    required
                    :ui="{ base: 'rounded-xs font-mono text-sm tracking-widest' }"
                  />
                </UFormField>

                <div class="flex justify-end gap-2 pt-2">
                  <UButton color="neutral" variant="outline" size="sm" class="rounded-xs font-mono text-xs" @click="isTotpModalOpen = false">
                    Cancel
                  </UButton>
                  <UButton
                    type="submit"
                    color="primary"
                    variant="solid"
                    size="sm"
                    :loading="verifyingTotp"
                    :disabled="totpVerifyCode.trim().length < 6"
                    class="rounded-xs font-mono text-xs font-bold"
                  >
                    Verify &amp; Activate
                  </UButton>
                </div>
              </form>
            </template>
          </UModal>

          <!-- MODAL 3: ENROLL HARDWARE SECURITY KEY (MFA) -->
          <UModal v-model:open="isSecurityKeyModalOpen" title="Register Hardware Security Key (2FA)">
            <template #body>
              <form class="flex flex-col gap-4" @submit.prevent="handleEnrollSecurityKey">
                <p class="font-sans text-xs text-muted leading-relaxed">
                  Insert and touch your FIDO2 hardware security key (e.g., YubiKey) when prompted by your browser.
                </p>

                <UFormField label="Security Key Label">
                  <UInput
                    v-model="securityKeyName"
                    placeholder="e.g. YubiKey 5C NFC (Primary)"
                    :ui="{ base: 'rounded-xs font-mono text-xs' }"
                  />
                </UFormField>

                <div class="flex justify-end gap-2 pt-2">
                  <UButton color="neutral" variant="outline" size="sm" class="rounded-xs font-mono text-xs" @click="isSecurityKeyModalOpen = false">
                    Cancel
                  </UButton>
                  <UButton type="submit" color="primary" variant="solid" size="sm" icon="i-lucide-key-round" :loading="enrollingSecurityKey" class="rounded-xs font-mono text-xs font-bold">
                    Continue with Key
                  </UButton>
                </div>
              </form>
            </template>
          </UModal>

          <!-- MODAL 4: DISPLAY GENERATED RECOVERY CODES -->
          <UModal v-model:open="isRecoveryModalOpen" title="Save Your Recovery Codes">
            <template #body>
              <div class="flex flex-col gap-4">
                <UAlert
                  color="warning"
                  variant="subtle"
                  icon="i-lucide-alert-triangle"
                  title="These single-use codes are shown only once. Store them securely offline."
                  class="rounded-xs text-xs"
                />

                <div class="grid grid-cols-2 gap-2 rounded-xs border border-default bg-elevated/40 p-4">
                  <code
                    v-for="code in generatedCodes"
                    :key="code"
                    class="rounded-xs border border-default bg-default px-2.5 py-1.5 text-center font-mono text-xs font-bold text-highlighted select-all"
                  >
                    {{ code }}
                  </code>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div class="flex gap-2">
                    <UButton
                      color="neutral"
                      variant="outline"
                      size="xs"
                      :icon="copiedCodes ? 'i-lucide-check' : 'i-lucide-copy'"
                      class="rounded-xs font-mono text-xs"
                      @click="copyRecoveryCodes"
                    >
                      {{ copiedCodes ? 'Copied' : 'Copy All' }}
                    </UButton>
                    <UButton
                      color="neutral"
                      variant="outline"
                      size="xs"
                      icon="i-lucide-download"
                      class="rounded-xs font-mono text-xs"
                      @click="downloadRecoveryCodes"
                    >
                      Download .TXT
                    </UButton>
                  </div>

                  <UButton
                    color="primary"
                    variant="solid"
                    size="sm"
                    class="rounded-xs font-mono text-xs font-bold"
                    @click="isRecoveryModalOpen = false"
                  >
                    I Have Saved These Codes
                  </UButton>
                </div>
              </div>
            </template>
          </UModal>

          <!-- MODAL 5: AAL2 STEP-UP VERIFICATION -->
          <UModal v-model:open="isStepUpModalOpen" title="Two-Factor Verification Required (AAL2)">
            <template #body>
              <form class="flex flex-col gap-4" @submit.prevent="handleVerifyStepUp">
                <p class="font-sans text-xs text-muted leading-relaxed">
                  Because 2FA is enabled on your account, enter the 6-digit code from your authenticator app to unlock passkey management.
                </p>

                <UFormField label="Authenticator Code">
                  <UInput
                    v-model="stepUpCode"
                    inputmode="numeric"
                    maxlength="6"
                    placeholder="000000"
                    required
                    :ui="{ base: 'rounded-xs font-mono text-sm tracking-widest' }"
                  />
                </UFormField>

                <div class="flex justify-end gap-2 pt-2">
                  <UButton color="neutral" variant="outline" size="sm" class="rounded-xs font-mono text-xs" @click="isStepUpModalOpen = false">
                    Cancel
                  </UButton>
                  <UButton
                    type="submit"
                    color="primary"
                    variant="solid"
                    size="sm"
                    :loading="verifyingStepUp"
                    :disabled="stepUpCode.trim().length < 6"
                    class="rounded-xs font-mono text-xs font-bold"
                  >
                    Verify &amp; Continue
                  </UButton>
                </div>
              </form>
            </template>
          </UModal>
        </div>
      </template>
    </UDashboardPanel>
  </div>
</template>
