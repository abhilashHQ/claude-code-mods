export type CacheSnap = {
  at: number
  ttlMs: number
  model: string
  contextTokens: number
}

declare module 'claude-code' {
  interface PluginState {
    'cache-status': {
      last: CacheSnap | null
      now: number
    }
  }
}
