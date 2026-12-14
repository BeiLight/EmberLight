import { describe, expect, it } from 'vitest'
import { armorClass, carryingCapacity, carryWeight, emptyCurrency, modifier, proficiency } from './rules'

describe('5e character math', () => {
  it.each([[1, -5], [9, -1], [10, 0], [11, 0], [15, 2], [20, 5], [30, 10]])('converts score %i to modifier %i', (score, bonus) => {
    expect(modifier(score)).toBe(bonus)
  })
  it('raises proficiency at levels 5, 9, 13, and 17', () => {
    expect([1, 4, 5, 8, 9, 12, 13, 16, 17, 20].map(proficiency)).toEqual([2, 2, 3, 3, 4, 4, 5, 5, 6, 6])
  })
  it('applies Dexterity limits and shield bonuses to armor class', () => {
    expect(armorClass(18, null, null)).toBe(14)
    expect(armorClass(18, 'hide-armor', 'shield')).toBe(16)
    expect(armorClass(8, 'hide-armor', null)).toBe(11)
    expect(armorClass(18, 'chain-mail', null)).toBe(16)
  })
})

describe('carry weight', () => {
  it('weighs 25 coins at 0.5 lbs regardless of their denomination', () => {
    expect(carryWeight([], { ...emptyCurrency, pp: 25 })).toBe(0.5)
  })
  it('weighs 125 coins at 2.5 lbs across five independent denominations', () => {
    expect(carryWeight([], { cp: 25, sp: 25, ep: 25, gp: 25, pp: 25 })).toBe(2.5)
  })
  it('adds fractional item weights and multiplies by quantity', () => {
    expect(carryWeight([{ weight: 0.25, quantity: 3 }, { weight: 2, quantity: 2 }], { ...emptyCurrency, cp: 3 })).toBe(4.81)
    expect(carryingCapacity(13)).toBe(195)
  })
})
