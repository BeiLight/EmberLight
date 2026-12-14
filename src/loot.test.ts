import { describe, expect, it } from 'vitest'
import { checkRanges, evaluateCurrency, rollLoot, sortRanges, starterLootTables, type LootTable } from './loot'
import { equipmentById } from './srd'

const rows: LootTable['rows'] = [
  { min: 31, max: 100, reward: { kind: 'text', text: '2d6 GP' } },
  { min: 1, max: 30, reward: { kind: 'item', itemId: 'candle' } },
]
const table: LootTable = { id: 'test', name: 'Test chest', die: 'd100', rows }

describe('classic loot ranges', () => {
  it('rolls inclusively and matches unsorted rows at boundaries', () => {
    expect(rollLoot(table, () => 0)).toEqual({ dieRoll: 1, row: rows[1], ambiguous: false })
    expect(rollLoot(table, () => 0.291)).toMatchObject({ dieRoll: 30, row: rows[1] })
    expect(rollLoot(table, () => 0.30)).toMatchObject({ dieRoll: 31, row: rows[0] })
    expect(rollLoot(table, () => 0.999)).toMatchObject({ dieRoll: 100, row: rows[0] })
    expect(sortRanges(rows)).toEqual([rows[1], rows[0]])
    expect(rows[0].min).toBe(31)
  })

  it('reports gaps, overlaps, and invalid bounds', () => {
    expect(checkRanges('d20', [{ min: 3, max: 7 }, { min: 5, max: 10 }, { min: 15, max: 20 }, { min: 15, max: 21 }, { min: 1.5, max: 2 }]))
      .toEqual({ gaps: ['1–2', '11–14'], overlaps: ['5–7'], invalid: [4, 5] })
    expect(checkRanges('d100', rows)).toEqual({ gaps: [], overlaps: [], invalid: [] })
  })

  it('distinguishes a gap from an ambiguous roll', () => {
    const partial: LootTable = { ...table, die: 'd6', rows: [{ ...rows[0], min: 2, max: 3 }, { ...rows[1], min: 3, max: 5 }] }
    expect(rollLoot(partial, () => 0)).toEqual({ dieRoll: 1, row: undefined, ambiguous: false })
    expect(rollLoot(partial, () => 0.4)).toEqual({ dieRoll: 3, row: undefined, ambiguous: true })
  })

  it('covers each full starter die and links only bundled gear', () => {
    expect(starterLootTables).toHaveLength(5)
    for (const table of starterLootTables) {
      expect(checkRanges(table.die, table.rows)).toEqual({ gaps: [], overlaps: [], invalid: [] })
      for (const { reward } of table.rows) {
        if (reward.kind === 'item') expect(equipmentById.has(reward.itemId), reward.itemId).toBe(true)
      }
    }
  })
})

describe('loot currency', () => {
  it('evaluates dice formulas in their own denomination', () => {
    const reward = rollLoot(table, () => 0.9).row?.reward
    if (reward?.kind !== 'text') throw new Error('Expected a currency entry')
    expect(evaluateCurrency(reward.text, () => 0.99)).toEqual({ unit: 'gp', amount: 12 })
    expect(evaluateCurrency(' 1d6+4 sp ', () => 0)).toEqual({ unit: 'sp', amount: 5 })
    expect(evaluateCurrency('1d6-4 CP', () => 0)).toEqual({ unit: 'cp', amount: 0 })
  })

  it('supports fixed coins without randomness and leaves other text intact', () => {
    expect(evaluateCurrency('25 EP', () => { throw new Error('Unexpected roll') })).toEqual({ unit: 'ep', amount: 25 })
    expect(evaluateCurrency('Silver signet ring')).toBeUndefined()
    expect(evaluateCurrency('2d6 credits')).toBeUndefined()
    expect(evaluateCurrency('not dice PP')).toBeUndefined()
  })
})
