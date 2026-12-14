export type RollMode = 'normal' | 'advantage' | 'disadvantage'
export type Roll = {
  formula: string
  mode: RollMode
  rolls: number[][]
  kept: number
  bonus: number
  total: number
  timestamp: number
}

export function parseFormula(input: string) {
  const match = /^\s*(\d{0,3})d(\d{1,4})\s*(?:([+-])\s*(\d{1,5}))?\s*$/i.exec(input)
  if (!match) throw new Error('Use NdS with an optional modifier, e.g. 2d6+4.')
  const count = Number(match[1] || 1)
  const sides = Number(match[2])
  const bonus = Number(match[4] || 0) * (match[3] === '-' ? -1 : 1) || 0
  if (count < 1 || count > 100 || sides < 2 || sides > 1000) {
    throw new Error('Roll 1–100 dice with 2–1000 sides each.')
  }
  return { count, sides, bonus }
}

export function rollDice(input: string, mode: RollMode, random = Math.random): Roll {
  const { count, sides, bonus } = parseFormula(input)
  const roll = () => Array.from({ length: count }, () => 1 + Math.floor(random() * sides))
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
  const rolls = [roll()]
  if (mode !== 'normal') rolls.push(roll())
  const first = sum(rolls[0])
  const second = rolls[1] ? sum(rolls[1]) : first
  const kept = (mode === 'advantage' && second > first) || (mode === 'disadvantage' && second < first) ? 1 : 0
  return { formula: `${count}d${sides}${bonus ? bonus > 0 ? `+${bonus}` : bonus : ''}`, mode, rolls, kept, bonus, total: sum(rolls[kept]) + bonus, timestamp: Date.now() }
}
