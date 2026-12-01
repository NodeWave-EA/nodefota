export interface ParsedOAuthError {
  code: string
  title: string
  description: string
  isCancellation: boolean
}

const OAUTH_ERROR_CATALOG: Record<string, { title: string, description: string, isCancellation?: boolean }> = {
  access_denied: {
    title: 'Sign-In Cancelled',
    description: 'You cancelled or denied access at the identity provider. No session was created.',
    isCancellation: true,
  },
  user_cancelled: {
    title: 'Sign-In Cancelled',
    description: 'Authentication was cancelled before completion.',
    isCancellation: true,
  },
  bad_oauth_state: {
    title: 'Authentication Session Expired',
    description: 'The OAuth handshake state expired or was already used. Please try signing in again.',
    isCancellation: true,
  },
  identity_already_exists: {
    title: 'Identity Already Linked',
    description: 'This provider account is already linked to another NODEFOTA operator account. Disconnect it there first or use a different account.',
  },
  manual_linking_disabled: {
    title: 'Account Linking Disabled',
    description: 'Manual identity linking is currently disabled on the authentication server.',
  },
  single_identity_not_deletable: {
    title: 'Cannot Unlink Primary Identity',
    description: 'At least one active authentication method must remain linked to your account.',
  },
  invalid_request: {
    title: 'Invalid OAuth Request',
    description: 'The identity provider rejected the authentication request. Please try again.',
  },
  unauthorized_client: {
    title: 'Provider Not Authorized',
    description: 'This identity provider client is not authorized for the requested callback URL.',
  },
  server_error: {
    title: 'Identity Provider Error',
    description: 'The identity provider encountered a temporary server error. Please try again shortly.',
  },
  temporarily_unavailable: {
    title: 'Provider Temporarily Unavailable',
    description: 'The identity provider is temporarily unavailable. Please try again in a moment.',
  },
}

export function parseOAuthCallbackError(
  query: Record<string, any>,
  hash?: string,
): ParsedOAuthError | null {
  const hashParams = new URLSearchParams(
    typeof hash === 'string' && hash.startsWith('#')
      ? hash.slice(1)
      : (hash || ''),
  )

  const rawError = (typeof query.error === 'string' && query.error.trim())
    || hashParams.get('error')?.trim()
    || ''

  const rawErrorCode = (typeof query.error_code === 'string' && query.error_code.trim())
    || hashParams.get('error_code')?.trim()
    || ''

  const rawDescription = (typeof query.error_description === 'string' && query.error_description.trim())
    || hashParams.get('error_description')?.trim()
    || ''

  if (!rawError && !rawErrorCode && !rawDescription) {
    return null
  }

  const normalizedKey = (rawErrorCode || rawError).toLowerCase()
  const known = OAUTH_ERROR_CATALOG[normalizedKey] || OAUTH_ERROR_CATALOG[rawError.toLowerCase()]

  return {
    code: normalizedKey || 'oauth_error',
    title: known?.title || 'Authentication Failed',
    description: known?.description || rawDescription || 'The identity provider did not complete authentication.',
    isCancellation: Boolean(known?.isCancellation),
  }
}
