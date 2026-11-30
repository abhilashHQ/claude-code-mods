export const FIVE_MIN = 5 * 60_000
export const ONE_HOUR = 60 * 60_000

export type Snap = { at: number; ttlMs: number; model: string; contextTokens: number }

type Row = {
  type?: string
  isSidechain?: boolean
  timestamp?: string
  message?: {
    model?: string
    usage?: {
      input_tokens?: number
      output_tokens?: number
      cache_read_input_tokens?: number
      cache_creation_input_tokens?: number
      cache_creation?: { ephemeral_1h_input_tokens?: number; ephemeral_5m_input_tokens?: number }
    }
  }
}

export const snapFromTranscript = (tail: string): Snap | null => {
  const lines = tail.split('\n')
  let found: Snap | null = null
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]
    if (!line || !line.includes('"assistant"')) continue
    let row: Row
    try {
      row = JSON.parse(line)
    } catch {
      continue
    }
    const u = row.message?.usage
    const model = row.message?.model
    const timestamp = row.timestamp
    if (row.type !== 'assistant' || row.isSidechain || !u || !model || !timestamp) continue
    if (!found) {
      found = {
        at: Date.parse(timestamp),
        ttlMs: FIVE_MIN,
        model,
        contextTokens:
          (u.input_tokens ?? 0) +
          (u.cache_read_input_tokens ?? 0) +
          (u.cache_creation_input_tokens ?? 0) +
          (u.output_tokens ?? 0),
      }
    }
    const oneHour = u.cache_creation?.ephemeral_1h_input_tokens ?? 0
    const fiveMin = u.cache_creation?.ephemeral_5m_input_tokens ?? 0
    if (oneHour > 0 || fiveMin > 0) {
      return { ...found, ttlMs: oneHour > 0 ? ONE_HOUR : FIVE_MIN }
    }
  }
  return found
}
