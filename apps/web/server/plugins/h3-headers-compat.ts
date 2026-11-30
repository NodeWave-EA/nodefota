export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('request', (event) => {
    const attachGet = (headers: any) => {
      if (headers && typeof headers.get !== 'function') {
        headers.get = (name: string) => {
          const key = name.toLowerCase()
          const val = headers[key] ?? headers[name]
          return Array.isArray(val)
            ? val.join(', ')
            : (val ?? null)
        }
      }
    }

    attachGet((event as any)?.req?.headers)
    attachGet((event as any)?.node?.req?.headers)
  })
})
