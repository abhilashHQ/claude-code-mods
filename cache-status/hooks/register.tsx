import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { CacheSnap } from '../types'
import { FIVE_MIN, ONE_HOUR, snapFromTranscript } from './transcript'

const TAIL_BYTES = 1024 * 1024

// $ per MTok: [input, cache read]. Writes are 1.25x input (5m) or 2x (1h).
const PRICES: [string, number, number][] = [
  ['fable-5-2', 8, 0.2],
  ['mythos-5-2', 8, 0.2],
  ['fable-5-1', 10, 1],
  ['mythos-5-1', 10, 1],
  ['fable-5', 10, 1],
  ['opus-5-5', 4, 0.2],
  ['opus-5', 5, 0.5],
  ['opus-4', 5, 0.5],
  ['sonnet-5-5', 2, 0.1],
  ['sonnet-5', 2, 0.2],
  ['sonnet-4', 3, 0.3],
  ['haiku-5-5', 0.1, 0.01],
  ['haiku-4', 1, 0.1],
]

const priceFor = (model: string) => PRICES.find(([id]) => model.includes(id))

const last = atom({ plugin: 'cache-status', key: 'last' } as const, null)
const now = atom({ plugin: 'cache-status', key: 'now' } as const, 0)

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    const t = await $.clock.now()
    await update($, now, () => t)
    try {
      const { transcriptPath } = await $.session.info()
      if (transcriptPath) {
        const { size } = await $.fs.stat(transcriptPath)
        const offset = Math.max(0, size - TAIL_BYTES)
        const tail = await $.fs.read(transcriptPath, { offset, length: size - offset })
        const seeded: CacheSnap | null = snapFromTranscript(tail)
        const current = await read($, last)
        if (seeded && (!current || seeded.at > current.at)) {
          await update($, last, () => seeded)
        }
      }
    } catch {}
    $.clock.every(10_000, async () => {
      const tick = await $.clock.now()
      await update($, now, () => tick)
    })
    return result
  })

  on('turn.step', async function* ($, e, next) {
    const result = yield* next(e)
    const u = result.usage
    if (e.agentId || !u) return result

    const at = await $.clock.now()
    const prev = await read($, last)
    const ttlMs =
      (u.ephemeral_1h_input_tokens ?? 0) > 0
        ? ONE_HOUR
        : (u.ephemeral_5m_input_tokens ?? 0) > 0
          ? FIVE_MIN
          : (prev?.ttlMs ?? FIVE_MIN)

    const snap: CacheSnap = {
      at,
      ttlMs,
      model: u.model,
      contextTokens:
        u.input_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens + u.output_tokens,
    }
    await update($, last, () => snap)
    await update($, now, () => at)
    return result
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const snap = await read($, last)
    if (e.props.hasSurvey || !snap) return next(e)

    const t = await read($, now)
    const { Box, Text } = $.ui.resolve(e)

    const left = snap.at + snap.ttlMs - t
    const isWarm = left > 0
    const mins = Math.floor(left / 60_000)

    const price = priceFor(snap.model)
    const writeMult = snap.ttlMs === ONE_HOUR ? 2 : 1.25
    const perMTok = price ? (isWarm ? price[2] : price[1] * writeMult) : null
    const nextCost = perMTok === null ? null : (snap.contextTokens / 1_000_000) * perMTok

    const status = isWarm
      ? `Cache warm · ${mins < 1 ? '<1' : mins} min left`
      : 'Cache cold'

    return (
      <Box>
        <Text color={isWarm ? 'green' : 'red'}>{`● ${status}`}</Text>
        {nextCost === null ? null : (
          <Text dimColor>{` · next message ~$${nextCost.toFixed(2)}`}</Text>
        )}
      </Box>
    )
  })
}
