import { equipmentById, itemWeight } from './srd'

export const abilities = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const
export type Ability = typeof abilities[number]
export const abilityNames: Record<Ability, string> = {
  str: 'Strength', dex: 'Dexterity', con: 'Constitution',
  int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma',
}
export const skills = {
  Acrobatics: 'dex', 'Animal Handling': 'wis', Arcana: 'int', Athletics: 'str',
  Deception: 'cha', History: 'int', Insight: 'wis', Intimidation: 'cha',
  Investigation: 'int', Medicine: 'wis', Nature: 'int', Perception: 'wis',
  Performance: 'cha', Persuasion: 'cha', Religion: 'int', 'Sleight of Hand': 'dex',
  Stealth: 'dex', Survival: 'wis',
} as const satisfies Record<string, Ability>
export type Skill = keyof typeof skills
export const denominations = ['cp', 'sp', 'ep', 'gp', 'pp'] as const
export type Currency = Record<typeof denominations[number], number>
export type InventoryEntry = { id: string; quantity: number; label?: string }
export const emptyCurrency: Currency = { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }

export function modifier(score: number) {
  return Math.floor((score - 10) / 2)
}

export function proficiency(level: number) {
  return 2 + Math.floor((level - 1) / 4)
}

export function signed(value: number) {
  return value < 0 ? String(value) : `+${value}`
}

export function carryWeight(items: { weight: number; quantity: number }[], currency: Currency) {
  const coinHundredths = denominations.reduce((sum, key) => sum + currency[key], 0) * 2
  const gearHundredths = items.reduce((sum, item) => sum + Math.round(item.weight * 100) * item.quantity, 0)
  return (gearHundredths + coinHundredths) / 100
}

export function inventoryWeight(inventory: InventoryEntry[], currency: Currency, getItem = equipmentById.get.bind(equipmentById)) {
  return carryWeight(inventory.map(({ id, quantity }) => {
    const item = getItem(id)
    return { weight: item ? itemWeight(item) ?? 0 : 0, quantity }
  }), currency)
}

export function carryingCapacity(strength: number) {
  return strength * 15
}

export function armorClass(dexterity: number, armorId: string | null, shieldId: string | null, getItem = equipmentById.get.bind(equipmentById)) {
  const dex = modifier(dexterity)
  const armor = armorId ? getItem(armorId)?.armor_class : undefined
  const shield = shieldId ? getItem(shieldId)?.armor_class?.base ?? 0 : 0
  if (!armor) return 10 + dex + shield
  const bonus = armor.dex_bonus ? Math.min(dex, armor.max_bonus ?? Infinity) : 0
  return armor.base + bonus + shield
}
