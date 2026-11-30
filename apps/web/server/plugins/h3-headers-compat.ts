export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('request', (event) => {
    const reqHeaders = (event as any)?.req?.headers
    if (reqHeaders && typeof reqHeaders.get !== 'function') {
      Object.defineProperty(reqHeaders, 'get', {
        value: (name: string) => {
          const key = name.toLowerCase()
          const val = reqHeaders[key] ?? reqHeaders[name]
          return Array.isArray(val)
            ? val.join(', ')
            : (val ?? null)
        },
        enumerable: false,
        configurable: true,
        writable: true,
      })
    }
  })
})
