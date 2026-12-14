import { z } from 'zod'
import { denominations } from './rules'
import type { PlayerData } from './db'

export const coinTransactionSchema = z.object({
  unit: z.enum(denominations), amount: z.int().refine((amount) => amount !== 0),
  reason: z.string().min(1).max(500), timestamp: z.int().min(0).max(8.64e15),
})
export type CoinTransaction = z.infer<typeof coinTransactionSchema>

export function recordCoinChange(before: PlayerData, after: PlayerData, reason: string, timestamp = Date.now()): PlayerData {
  const entries = denominations.flatMap((unit) => {
    const amount = after.currency[unit] - before.currency[unit]
    return amount === 0 ? [] : [{ unit, amount, reason, timestamp }]
  })
  return entries.length ? { ...after, coinLedger: [...before.coinLedger, ...entries] } : after
}
