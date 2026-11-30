import type { Database } from '~/types/supabase.db.types'

export interface StorageUploadOptions {
  bucket: string
  path: string
  file: File | Blob | ArrayBuffer
  contentType?: string
  cacheControl?: string
  upsert?: boolean
}

export function useSupabaseData() {
  const client = useSupabaseClient<Database>()
  const user = useSupabaseUser()
  const config = useRuntimeConfig()

  /** Resolve the authenticated operator UUID across @nuxtjs/supabase JWT claims and GoTrue User objects */
  async function resolveUserId(): Promise<string> {
    const claimId = user.value?.id || (user.value as any)?.sub
    if (claimId)
      return claimId

    if (import.meta.server) {
      throw new Error('User resolution is only available on the client.')
    }

    const { data, error } = await client.auth.getUser()
    if (!error && data.user?.id)
      return data.user.id

    throw new Error('You must be signed in to upload an avatar.')
  }

  /* --------------------------------------------------------------------------
   * 1. STORAGE / S3 OBJECT OPERATIONS
   * -------------------------------------------------------------------------- */

  /** Upload a file/blob to a Supabase Storage bucket (backed by S3 protocol) */
  async function uploadFile(options: StorageUploadOptions) {
    const { data, error } = await client.storage
      .from(options.bucket)
      .upload(options.path, options.file, {
        contentType: options.contentType || (options.file instanceof File
          ? options.file.type
          : undefined),
        cacheControl: options.cacheControl ?? '3600',
        upsert: options.upsert ?? true,
      })

    if (error)
      throw error
    return data
  }

  /** Get the public URL for an object in a public bucket */
  function getPublicFileUrl(bucket: string, path: string): string {
    const { data } = client.storage.from(bucket).getPublicUrl(path)
    return data.publicUrl
  }

  /** Create a temporary signed URL for a private bucket object */
  async function createSignedFileUrl(bucket: string, path: string, expiresInSeconds = 3600) {
    const { data, error } = await client.storage
      .from(bucket)
      .createSignedUrl(path, expiresInSeconds)

    if (error)
      throw error
    return data.signedUrl
  }

  /** List objects inside a bucket folder */
  async function listFiles(bucket: string, folder = '', limit = 100) {
    const { data, error } = await client.storage
      .from(bucket)
      .list(folder, {
        limit,
        sortBy: { column: 'created_at', order: 'desc' },
      })

    if (error)
      throw error
    return data || []
  }

  /** Remove one or more objects from a bucket */
  async function removeFiles(bucket: string, paths: string[]) {
    if (paths.length === 0)
      return []
    const { data, error } = await client.storage.from(bucket).remove(paths)
    if (error)
      throw error
    return data || []
  }

  /** Upload an operator avatar to the `avatars` bucket and return its cache-busted public URL */
  async function uploadOperatorAvatar(file: File) {
    const uid = await resolveUserId()

    const allowedTypes = [
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/gif',
    ]
    if (!allowedTypes.includes(file.type)) {
      throw new Error('Unsupported image format. Please upload a PNG, JPG, WEBP, or GIF file.')
    }

    const maxBytes = 2 * 1024 * 1024 // 2 MB
    if (file.size > maxBytes) {
      throw new Error('Avatar image must be smaller than 2 MB.')
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || 'png'
    const objectPath = `${uid}/avatar.${ext}`

    // Clean up any previous avatar extensions in the user's folder
    const existing = await listFiles('avatars', uid).catch(() => [])
    const stalePaths = existing
      .filter(item => item.name && `${uid}/${item.name}` !== objectPath)
      .map(item => `${uid}/${item.name}`)

    if (stalePaths.length > 0) {
      await removeFiles('avatars', stalePaths).catch(() => {})
    }

    await uploadFile({
      bucket: 'avatars',
      path: objectPath,
      file,
      contentType: file.type,
      cacheControl: '3600',
      upsert: true,
    })

    const publicUrl = getPublicFileUrl('avatars', objectPath)
    return `${publicUrl}?v=${Date.now()}`
  }

  /* --------------------------------------------------------------------------
   * 2. POSTGREST DATABASE & RPC HELPERS
   * -------------------------------------------------------------------------- */

  /** Access a typed PostgREST table builder */
  function fromTable<T extends keyof Database['public']['Tables']>(table: T) {
    return client.from(table)
  }

  /** Invoke a Postgres RPC function */
  async function callRpc<Fn extends keyof Database['public']['Functions']>(
    fn: Fn,
    args?: Database['public']['Functions'][Fn]['Args'],
  ) {
    const { data, error } = await client.rpc(fn, args as any)
    if (error)
      throw error
    return data
  }

  /* --------------------------------------------------------------------------
   * 3. REALTIME CHANNELS
   * -------------------------------------------------------------------------- */

  /** Subscribe to Postgres changes on a table */
  function subscribeToTable(
    channelName: string,
    opts: {
      event?: '*' | 'INSERT' | 'UPDATE' | 'DELETE'
      schema?: string
      table: string
      filter?: string
    },
    callback: (payload: any) => void,
  ) {
    return client
      .channel(channelName)
      .on(
        'postgres_changes' as any,
        {
          event: opts.event ?? '*',
          schema: opts.schema ?? 'public',
          table: opts.table,
          ...(opts.filter
            ? { filter: opts.filter }
            : {}),
        },
        callback,
      )
      .subscribe()
  }

  function unsubscribeChannel(channel: ReturnType<typeof client.channel>) {
    return client.removeChannel(channel)
  }

  return {
    client,
    storageEndpoint: `${(config.public as any)?.supabase?.url || ''}/storage/v1/s3`,
    // Storage / S3
    uploadFile,
    getPublicFileUrl,
    createSignedFileUrl,
    listFiles,
    removeFiles,
    uploadOperatorAvatar,
    // Database / RPC
    fromTable,
    callRpc,
    // Realtime
    subscribeToTable,
    unsubscribeChannel,
  }
}
