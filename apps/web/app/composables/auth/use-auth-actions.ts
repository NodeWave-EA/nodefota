import type { LoginInput, OAuthProvider, RegisterInput } from '~/types/auth'

export function useAuthActions() {
  const client = useSupabaseClient()
  const config = useRuntimeConfig()
  const siteUrl = (import.meta.client
    ? window.location.origin
    : '') || config.public.siteUrl

  /** 1. Password verification (Sign In) */
  async function signInWithPassword(input: LoginInput) {
    const { data, error } = await client.auth.signInWithPassword({
      email: input.email,
      password: input.password,
    })
    if (error)
      throw error
    return data
  }

  /** 2. OAuth provider sign in / sign up (Google & GitHub) */
  async function signInWithOAuth(provider: OAuthProvider, next: string = '/dashboard') {
    const redirectUrl = new URL('/auth/callback', siteUrl)
    if (next) {
      redirectUrl.searchParams.set('next', next)
    }

    const { data, error } = await client.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: redirectUrl.toString(),
      },
    })

    if (error)
      throw error
    return data
  }

  /** 3. User registration (triggers verification email) */
  async function signUp(input: RegisterInput) {
    const { data, error } = await client.auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        data: { full_name: input.fullName },
        emailRedirectTo: `${siteUrl}/auth/callback`,
      },
    })
    if (error)
      throw error
    return data
  }

  /** 4. Resend email verification link */
  async function resendVerificationEmail(email: string) {
    const { error } = await client.auth.resend({
      type: 'signup',
      email,
      options: {
        emailRedirectTo: `${siteUrl}/auth/callback`,
      },
    })
    if (error)
      throw error
  }

  /** 4b. Verify signup email using the 6-digit OTP code */
  async function verifyEmailOtp(email: string, token: string) {
    const { data, error } = await client.auth.verifyOtp({
      email: email.trim(),
      token: token.trim(),
      type: 'signup',
    })
    if (error)
      throw error
    return data
  }

  /** 5. Request password reset email */
  async function requestPasswordReset(email: string) {
    const { error } = await client.auth.resetPasswordForEmail(email, {
      redirectTo: `${siteUrl}/auth/callback?next=/auth/reset-password`,
    })
    if (error)
      throw error
  }

  /** 5b. Verify password reset email using the 6-digit recovery OTP code */
  async function verifyRecoveryOtp(email: string, token: string) {
    const { data, error } = await client.auth.verifyOtp({
      email: email.trim(),
      token: token.trim(),
      type: 'recovery',
    })
    if (error)
      throw error
    return data
  }

  /** 6. Complete password reset (or update password while signed in) */
  async function updatePassword(newPassword: string) {
    const { data, error } = await client.auth.updateUser({
      password: newPassword,
    })
    if (error)
      throw error
    await client.auth.refreshSession().catch(() => {})
    return data.user
  }

  /** 7. Update operator profile metadata (full_name, avatar_url, job_title, etc.) and refresh JWT session claims */
  async function updateProfileMetadata(metadata: Record<string, unknown>) {
    const { data, error } = await client.auth.updateUser({
      data: metadata,
    })
    if (error)
      throw error

    // Refresh session so updated user_metadata is written into the JWT and SSR cookie
    await client.auth.refreshSession().catch(() => {})
    return data.user
  }

  /** 8. Request email address change (sends confirmation to new address) */
  async function updateEmail(newEmail: string) {
    const { data, error } = await client.auth.updateUser(
      { email: newEmail },
      { emailRedirectTo: `${siteUrl}/auth/callback?next=/dashboard/profile` },
    )
    if (error)
      throw error
    return data.user
  }

  /** 9. Link an additional OAuth provider to the current operator account */
  async function linkOAuthIdentity(provider: OAuthProvider) {
    const { data, error } = await client.auth.linkIdentity({
      provider,
      options: {
        redirectTo: `${siteUrl}/auth/callback?next=/dashboard/profile/connections`,
      },
    })
    if (error)
      throw error
    return data
  }

  /** 10. Unlink a connected OAuth identity */
  async function unlinkOAuthIdentity(identity: any) {
    const { data, error } = await client.auth.unlinkIdentity(identity)
    if (error)
      throw error
    await client.auth.refreshSession().catch(() => {})
    return data
  }

  /** 11. Enroll a new WebAuthn Passkey (Passwordless AAL1) */
  async function enrollPasskey(friendlyName?: string) {
    const authAny = client.auth as any
    const label = friendlyName?.trim() || 'Operator Platform Passkey'

    if (typeof authAny.registerPasskey === 'function') {
      const { data, error } = await authAny.registerPasskey({
        friendlyName: label,
      })
      if (error)
        throw error
      return data
    }

    if (typeof authAny.passkeys?.register === 'function') {
      const { data, error } = await authAny.passkeys.register({
        friendlyName: label,
      })
      if (error)
        throw error
      return data
    }

    throw new Error('Passkey registration is not supported by this Supabase client version.')
  }

  /** 12. List registered WebAuthn Passkeys */
  async function listPasskeys() {
    const authAny = client.auth as any
    let rawList: any[] = []

    // 1. Check @supabase/auth-js passkeys namespace or top-level helper
    const listFn = authAny.passkeys?.list || authAny.listPasskeys
    if (typeof listFn === 'function') {
      const res = await listFn.call(authAny.passkeys || authAny)
      const payload = res?.data ?? res
      rawList = Array.isArray(payload)
        ? payload
        : (payload?.passkeys || payload?.items || payload?.credentials || [])
    }

    // 2. Fallback: Direct GoTrue GET /auth/v1/passkeys request
    if (rawList.length === 0) {
      const { data: sessionData } = await client.auth.getSession()
      const token = sessionData?.session?.access_token
      const supabaseUrl = (config.public as any)?.supabase?.url
      const supabaseKey = (config.public as any)?.supabase?.key

      if (token && supabaseUrl) {
        const res = await $fetch<any>(`${supabaseUrl}/auth/v1/passkeys`, {
          headers: {
            Authorization: `Bearer ${token}`,
            apikey: supabaseKey || '',
          },
        })
        rawList = Array.isArray(res)
          ? res
          : (res?.passkeys || res?.items || res?.credentials || [])
      }
    }

    return rawList.map((pk: any) => ({
      id: pk.id || pk.credential_id || pk.passkey_id || '',
      friendly_name: pk.friendly_name || pk.name || pk.device_name || 'Platform Passkey',
      created_at: pk.created_at,
      status: 'verified',
    }))
  }

  /** 13. Remove a registered WebAuthn Passkey */
  async function deletePasskey(passkeyId: string) {
    const authAny = client.auth as any
    const deleteFn = authAny.passkeys?.delete || authAny.passkeys?.remove || authAny.deletePasskey

    if (typeof deleteFn === 'function') {
      const { data, error } = await deleteFn.call(authAny.passkeys || authAny, passkeyId)
      if (error)
        throw error
      return data
    }

    const { data: sessionData } = await client.auth.getSession()
    const token = sessionData?.session?.access_token
    const supabaseUrl = (config.public as any)?.supabase?.url
    const supabaseKey = (config.public as any)?.supabase?.key

    if (token && supabaseUrl) {
      return await $fetch(`${supabaseUrl}/auth/v1/passkeys/${passkeyId}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: supabaseKey || '',
        },
      })
    }
  }

  /** 14. Sign in with passkey (WebAuthn) */
  async function signInWithPasskey() {
    const { data, error } = await client.auth.signInWithPasskey()
    if (error)
      throw error
    return data
  }

  /** 15. List all MFA factors (TOTP Authenticator Apps & WebAuthn Security Keys) */
  async function listMfaFactors() {
    const { data, error } = await client.auth.mfa.listFactors()
    if (error)
      throw error
    return {
      totp: data?.totp || [],
      webauthn: (data?.all || []).filter((f: any) => f.factor_type === 'webauthn'),
      all: data?.all || [],
    }
  }

  /** 16. Enroll an Authenticator App (TOTP) factor */
  async function enrollTotpFactor(friendlyName?: string) {
    const { data, error } = await client.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: friendlyName?.trim() || 'Authenticator App',
    })
    if (error)
      throw error
    return data
  }

  /** Helpers for WebAuthn base64url <-> ArrayBuffer conversion */
  function base64UrlToBuffer(base64url: string): ArrayBuffer {
    const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    const binary = atob(padded)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++)
      bytes[i] = binary.charCodeAt(i)
    return bytes.buffer
  }

  function bufferToBase64Url(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer)
    let binary = ''
    for (let i = 0; i < bytes.byteLength; i++)
      binary += String.fromCharCode(bytes[i]!)
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  }

  /** 17. Enroll a Hardware Security Key (WebAuthn MFA AAL2) factor */
  async function enrollSecurityKeyFactor(friendlyName?: string) {
    const authAny = client.auth as any
    const label = friendlyName?.trim() || 'Hardware Security Key'

    // 1. Use native SDK helper if available in @supabase/auth-js
    if (typeof authAny.mfa?.webauthn?.register === 'function') {
      const { data, error } = await authAny.mfa.webauthn.register({
        friendlyName: label,
      })
      if (error)
        throw error
      return data
    }

    // 2. Otherwise enroll the factor and run the WebAuthn creation ceremony
    const { data: enrolled, error: enrollError } = await authAny.mfa.enroll({
      factorType: 'webauthn',
      friendlyName: label,
    })
    if (enrollError)
      throw enrollError

    return enrolled
  }

  /** 18. Challenge and verify a TOTP or WebAuthn MFA factor to activate & elevate to AAL2 */
  async function challengeAndVerifyMfaFactor(factorId: string, code?: string) {
    const authAny = client.auth as any

    // TOTP path
    if (code) {
      const { data, error } = await authAny.mfa.challengeAndVerify({
        factorId,
        code: code.trim(),
      })
      if (error)
        throw error
      return data
    }

    // WebAuthn MFA path: request challenge options from GoTrue -> navigator.credentials.create -> verify
    const { data: challengeData, error: challengeErr } = await authAny.mfa.challenge({
      factorId,
    })
    if (challengeErr)
      throw challengeErr

    const options = challengeData?.webauthn?.credential_options?.publicKey
      || challengeData?.webauthn?.publicKey
      || challengeData?.credential_options?.publicKey
      || challengeData?.publicKey

    if (!options) {
      throw new Error('Auth server did not return WebAuthn credential creation options.')
    }

    const publicKey: PublicKeyCredentialCreationOptions = {
      ...options,
      challenge: base64UrlToBuffer(options.challenge),
      user: {
        ...options.user,
        id: base64UrlToBuffer(options.user.id),
      },
      excludeCredentials: Array.isArray(options.excludeCredentials)
        ? options.excludeCredentials.map((cred: any) => ({
            ...cred,
            id: base64UrlToBuffer(cred.id),
          }))
        : [],
    }

    const credential = (await navigator.credentials.create({
      publicKey,
    })) as PublicKeyCredential | null

    if (!credential) {
      throw new Error('Security key registration was cancelled or timed out.')
    }

    const attestation = credential.response as AuthenticatorAttestationResponse
    const credentialResponse = {
      id: credential.id,
      rawId: bufferToBase64Url(credential.rawId),
      type: credential.type,
      response: {
        attestationObject: bufferToBase64Url(attestation.attestationObject),
        clientDataJSON: bufferToBase64Url(attestation.clientDataJSON),
        ...(typeof attestation.getTransports === 'function'
          ? {
              transports: attestation.getTransports(),
            }
          : {}),
      },
      clientExtensionResults: credential.getClientExtensionResults?.() || {},
      authenticatorAttachment: credential.authenticatorAttachment || undefined,
    }

    const { data: verifyData, error: verifyErr } = await authAny.mfa.verify({
      factorId,
      challengeId: challengeData.id,
      webauthn: {
        credential_response: credentialResponse,
        rpId: window.location.hostname,
        rpOrigins: [window.location.origin],
      },
    })
    if (verifyErr)
      throw verifyErr
    return verifyData
  }

  /** 18b. Verify a Hardware Security Key (WebAuthn MFA AAL2) assertion during sign-in */
  async function verifyWebauthnMfaChallenge(factorId: string) {
    const authAny = client.auth as any

    const { data: challengeData, error: challengeErr } = await authAny.mfa.challenge({
      factorId,
    })
    if (challengeErr)
      throw challengeErr

    const options = challengeData?.webauthn?.credential_options?.publicKey
      || challengeData?.webauthn?.publicKey
      || challengeData?.credential_options?.publicKey
      || challengeData?.publicKey

    if (!options) {
      throw new Error('Auth server did not return WebAuthn assertion options.')
    }

    const publicKey: PublicKeyCredentialRequestOptions = {
      ...options,
      challenge: base64UrlToBuffer(options.challenge),
      allowCredentials: Array.isArray(options.allowCredentials)
        ? options.allowCredentials.map((cred: any) => ({
            ...cred,
            id: base64UrlToBuffer(cred.id),
          }))
        : [],
    }

    const credential = (await navigator.credentials.get({
      publicKey,
    })) as PublicKeyCredential | null

    if (!credential) {
      throw new Error('Security key verification was cancelled or timed out.')
    }

    const assertion = credential.response as AuthenticatorAssertionResponse
    const credentialResponse = {
      id: credential.id,
      rawId: bufferToBase64Url(credential.rawId),
      type: credential.type,
      response: {
        authenticatorData: bufferToBase64Url(assertion.authenticatorData),
        clientDataJSON: bufferToBase64Url(assertion.clientDataJSON),
        signature: bufferToBase64Url(assertion.signature),
        ...(assertion.userHandle
          ? {
              userHandle: bufferToBase64Url(assertion.userHandle),
            }
          : {}),
      },
      clientExtensionResults: credential.getClientExtensionResults?.() || {},
      authenticatorAttachment: credential.authenticatorAttachment || undefined,
    }

    const { data: verifyData, error: verifyErr } = await authAny.mfa.verify({
      factorId,
      challengeId: challengeData.id,
      webauthn: {
        credential_response: credentialResponse,
        rpId: window.location.hostname,
        rpOrigins: [window.location.origin],
      },
    })
    if (verifyErr)
      throw verifyErr
    return verifyData
  }

  /** 19. Unenroll an MFA factor (TOTP or WebAuthn Security Key) */
  async function unenrollMfaFactor(factorId: string) {
    const { data, error } = await client.auth.mfa.unenroll({ factorId })
    if (error)
      throw error
    return data
  }

  /** 20. Get MFA Authenticator Assurance Level (aal1 vs aal2) */
  async function getAuthenticatorAssuranceLevel() {
    const { data, error } = await client.auth.mfa.getAuthenticatorAssuranceLevel()
    if (error)
      throw error
    return data
  }

  /** 21. Elevate an AAL1 session to AAL2 using an enrolled verified TOTP factor */
  async function elevateToAal2(code: string) {
    const { data: factorsData, error: listErr } = await client.auth.mfa.listFactors()
    if (listErr)
      throw listErr

    const verifiedTotp = (factorsData?.totp || []).find((f: any) => f.status === 'verified')
    if (!verifiedTotp) {
      throw new Error('No verified TOTP authenticator app found to elevate session to AAL2.')
    }

    const { data, error } = await client.auth.mfa.challengeAndVerify({
      factorId: verifiedTotp.id,
      code: code.trim(),
    })
    if (error)
      throw error
    return data
  }

  /** 22. Check MFA Recovery Codes status */
  async function getRecoveryCodesStatus() {
    const authAny = client.auth as any
    if (typeof authAny.mfa?.recoveryCodes?.status === 'function') {
      const { data, error } = await authAny.mfa.recoveryCodes.status()
      if (error)
        throw error
      return data
    }
    return null
  }

  /** 23. Generate / regenerate single-use MFA Recovery Codes */
  async function generateRecoveryCodes() {
    const authAny = client.auth as any
    if (typeof authAny.mfa?.recoveryCodes?.generate === 'function') {
      const { data, error } = await authAny.mfa.recoveryCodes.generate()
      if (error)
        throw error
      return (data?.recovery_codes || data?.codes || data || []) as string[]
    }
    throw new Error('Recovery codes are not enabled on the Supabase Auth server (set GOTRUE_MFA_RECOVERY_CODES_ENROLL_ENABLED=true).')
  }

  /** 23b. Verify a single-use MFA Recovery Code during sign-in */
  async function verifyRecoveryCode(code: string) {
    const authAny = client.auth as any
    const cleanCode = code.trim()

    if (typeof authAny.mfa?.recoveryCodes?.verify === 'function') {
      const { data, error } = await authAny.mfa.recoveryCodes.verify({ code: cleanCode })
      if (error)
        throw error
      return data
    }

    const { data: sessionData } = await client.auth.getSession()
    const token = sessionData?.session?.access_token
    const supabaseUrl = (config.public as any)?.supabase?.url
    const supabaseKey = (config.public as any)?.supabase?.key

    if (!token || !supabaseUrl) {
      throw new Error('Active session required to verify a recovery code.')
    }

    return await $fetch(`${supabaseUrl}/auth/v1/mfa/recovery_codes/verify`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: supabaseKey || '',
      },
      body: { code: cleanCode },
    })
  }

  /** 24. Terminate session */
  async function signOut(scope: 'local' | 'global' = 'local', redirectTo: string = '/') {
    const { error } = await client.auth.signOut({ scope })
    if (error)
      throw error
    await navigateTo(redirectTo, { replace: true })
  }

  /** 25. Permanently delete the authenticated operator account and associated data */
  async function deleteAccount() {
    const { data: userData, error: userErr } = await client.auth.getUser()
    if (userErr || !userData?.user?.id) {
      throw new Error('Unable to verify active operator session.')
    }

    const uid = userData.user.id

    // Delete any uploaded avatar files from Supabase Storage (ignore errors if the bucket or files don't exist)
    const { data: avatarFiles } = await client.storage.from('avatars').list(uid).catch(() => ({ data: [] }))
    if (avatarFiles && avatarFiles.length > 0) {
      const paths = avatarFiles
        .filter(f => Boolean(f.name))
        .map(f => `${uid}/${f.name}`)
      if (paths.length > 0) {
        await client.storage.from('avatars').remove(paths).catch(() => {})
      }
    }

    // Delete the operator account from Supabase Auth (GoTrue) via RPC (ignore 401/403 since the user row is already deleted)
    const { error: rpcError } = await (client as any).rpc('delete_current_user')
    if (rpcError) {
      throw rpcError
    }

    // 3. Clear local JWT/cookies (ignore 401/403 from GoTrue since the user row is already deleted)
    await client.auth.signOut({ scope: 'local' }).catch(() => {})
    await navigateTo('/', { replace: true })
  }

  return {
    signInWithPassword,
    signInWithOAuth,
    signUp,
    resendVerificationEmail,
    verifyEmailOtp,
    requestPasswordReset,
    verifyRecoveryOtp,
    updatePassword,
    updateProfileMetadata,
    updateEmail,
    linkOAuthIdentity,
    unlinkOAuthIdentity,
    enrollPasskey,
    listPasskeys,
    deletePasskey,
    signInWithPasskey,
    listMfaFactors,
    enrollTotpFactor,
    enrollSecurityKeyFactor,
    challengeAndVerifyMfaFactor,
    verifyWebauthnMfaChallenge,
    unenrollMfaFactor,
    getAuthenticatorAssuranceLevel,
    elevateToAal2,
    getRecoveryCodesStatus,
    generateRecoveryCodes,
    verifyRecoveryCode,
    signOut,
    deleteAccount,
  }
}
