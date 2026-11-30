import type { H3Event } from 'h3'
import { serverSupabaseClient, serverSupabaseSession, serverSupabaseUser } from '#supabase/server'

function ensureCompatibleHeaders(event: H3Event) {
  const headers = (event as any)?.req?.headers
  if (headers && typeof headers.get !== 'function') {
    Object.defineProperty(headers, 'get', {
      value: (name: string) => {
        const key = name.toLowerCase()
        const val = headers[key] ?? headers[name]
        return Array.isArray(val)
          ? val.join(', ')
          : (val ?? null)
      },
      enumerable: false,
      configurable: true,
      writable: true,
    })
  }
}

export async function requireAuthUser(event: H3Event) {
  ensureCompatibleHeaders(event)
  const user = await serverSupabaseUser(event)
  if (!user) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }

  // Enforce AAL2 on private API routes if the operator has MFA enabled
  const client = await serverSupabaseClient(event)
  const { data: aal } = await client.auth.mfa.getAuthenticatorAssuranceLevel()
  if (aal?.currentLevel !== 'aal2' && aal?.nextLevel === 'aal2') {
    throw createError({
      statusCode: 403,
      statusMessage: 'Two-factor authentication (AAL2) required',
    })
  }

  return user
}

export async function getAuthHeaders(event: H3Event) {
  ensureCompatibleHeaders(event)
  const session = await serverSupabaseSession(event)
  if (!session?.access_token) {
    throw createError({ statusCode: 401, statusMessage: 'Missing access token' })
  }
  return {
    Authorization: `Bearer ${session.access_token}`,
  }
}

export { serverSupabaseClient }
