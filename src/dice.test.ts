import { expect, it } from 'vitest'
import { parseFormula, rollDice } from './dice'

it.each([
  ['d20', { count: 1, sides: 20, bonus: 0 }],
  ['2d6+4', { count: 2, sides: 6, bonus: 4 }],
  [' 3D100 - 12 ', { count: 3, sides: 100, bonus: -12 }],
])('parses %s', (formula, expected) => {
  expect(parseFormula(formula)).toEqual(expected)
})

it.each(['', '0d6', '101d6', '2d1', '1d1001', '2d6+abc', '2d6+2d4'])('rejects %j', (formula) => {
  expect(() => parseFormula(formula)).toThrow()
})

it('keeps the better or worse pool and adds a flat modifier once', () => {
  const rolls = () => [0, 0.5, 0.9, 0.9].values()
  const first = rolls()
  const second = rolls()
  expect(rollDice('2d6+4', 'advantage', () => first.next().value!).total).toBe(16)
  expect(rollDice('2d6+4', 'disadvantage', () => second.next().value!).total).toBe(9)
})
