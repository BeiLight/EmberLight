import { z } from 'zod'
import { longText, recordId, text } from './custom'
import { parseFormula, rollDice } from './dice'
import { denominations } from './rules'

export const lootDice = ['d100', 'd20', 'd12', 'd10', 'd8', 'd6'] as const
const rewardSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('item'), itemId: recordId }),
  z.object({ kind: z.literal('text'), text: longText.trim().min(1) }),
])
export const lootTableSchema = z.object({
  id: recordId, name: text, die: z.enum(lootDice),
  rows: z.array(z.object({ min: z.int().min(1).max(100), max: z.int().min(1).max(100), reward: rewardSchema })).max(500),
}).refine(({ die, rows }) => rows.every(({ min, max }) => min <= max && max <= dieSides(die)), 'Every range must satisfy 1 ≤ min ≤ max ≤ die size.')

export type LootTable = z.infer<typeof lootTableSchema>
export type LootRow = LootTable['rows'][number]
export type LootReward = LootRow['reward']

export const dieSides = (die: typeof lootDice[number]) => Number(die.slice(1))
export const rangeLabel = (min: number, max: number) => min === max ? String(min) : `${min}–${max}`
export const sortRanges = <T extends { min: number; max: number }>(rows: T[]) => [...rows].sort((a, b) => a.min - b.min || a.max - b.max)

export function checkRanges(die: LootTable['die'], rows: Pick<LootRow, 'min' | 'max'>[]) {
  const sides = dieSides(die)
  const coverage = Array<number>(sides).fill(0)
  const invalid: number[] = []
  rows.forEach(({ min, max }, index) => {
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || min > max || max > sides) { invalid.push(index + 1); return }
    for (let n = min; n <= max; n++) coverage[n - 1]++
  })
  function spans(matches: (count: number) => boolean) {
    const result: string[] = []
    for (let start = 0; start < sides; start++) {
      if (!matches(coverage[start])) continue
      let end = start
      while (end + 1 < sides && matches(coverage[end + 1])) end++
      result.push(rangeLabel(start + 1, end + 1))
      start = end
    }
    return result
  }
  return { gaps: spans((n) => n === 0), overlaps: spans((n) => n > 1), invalid }
}

export function rollLoot(table: LootTable, random = Math.random) {
  const dieRoll = 1 + Math.floor(random() * dieSides(table.die))
  const matches = table.rows.filter(({ min, max }) => min <= dieRoll && dieRoll <= max)
  return { dieRoll, row: matches.length === 1 ? matches[0] : undefined, ambiguous: matches.length > 1 }
}

export function currencyFormula(text: string) {
  const match = /^(.+?)\s+(CP|SP|EP|GP|PP)$/i.exec(text.trim())
  if (!match) return undefined
  const formula = match[1]
  const unit = denominations.find((key) => key === match[2].toLowerCase())!
  if (/^\d+$/.test(formula) && Number.isSafeInteger(Number(formula))) return { formula, unit, fixed: Number(formula) }
  try { parseFormula(formula) } catch { return undefined }
  return { formula, unit, fixed: undefined }
}

export function evaluateCurrency(text: string, random = Math.random) {
  const parsed = currencyFormula(text)
  if (!parsed) return undefined
  return { unit: parsed.unit, amount: parsed.fixed ?? Math.max(0, rollDice(parsed.formula, 'normal', random).total) }
}

const item = (min: number, max: number, itemId: string): LootRow => ({ min, max, reward: { kind: 'item', itemId } })
const raw = (min: number, max: number, text: string): LootRow => ({ min, max, reward: { kind: 'text', text } })

export const starterLootTables: LootTable[] = [
  { id: 'starter-pocket', name: 'Common Pocket Loot', die: 'd20', rows: [raw(1, 7, '1d6 CP'), raw(8, 13, '1d4 SP'), item(14, 17, 'candle'), raw(18, 20, 'A bent brass key')] },
  { id: 'starter-low-chest', name: 'Low-Level Dungeon Chest', die: 'd100', rows: [raw(1, 30, '2d6 SP'), item(31, 65, 'antitoxin-vial'), raw(66, 85, '2d6 GP'), item(86, 100, 'rope-hempen-50-feet')] },
  { id: 'starter-mid-chest', name: 'Mid-Level Dungeon Chest', die: 'd100', rows: [raw(1, 30, '4d6 GP'), item(31, 60, 'mirror-steel'), item(61, 85, 'spyglass'), raw(86, 100, 'Silver signet ring')] },
  { id: 'starter-hoard', name: 'Monster Hoard', die: 'd12', rows: [raw(1, 4, '5d6 GP'), item(5, 7, 'longsword'), raw(8, 10, '2d6 PP'), raw(11, 12, 'An onyx idol wrapped in velvet')] },
  { id: 'starter-trinkets', name: 'Mundane Trinkets', die: 'd6', rows: [item(1, 2, 'bell'), raw(3, 3, 'A shard of blue pottery'), raw(4, 5, 'A tiny wooden bird'), item(6, 6, 'mirror-steel')] },
]
