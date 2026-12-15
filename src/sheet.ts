import { z } from 'zod'
import type { PlayerData } from './db'
import { armorClass, modifier, proficiency, signed, skills, type Skill } from './rules'
import type { Equipment } from './srd'

export const identityLabels = {
  playerName: 'Player Name', subclass: 'Subclass', background: 'Background', alignment: 'Alignment',
  advancement: 'XP / Milestone', age: 'Age', height: 'Height', weight: 'Weight', eyes: 'Eyes', skin: 'Skin', hair: 'Hair',
} as const
export const profileLabels = { appearance: 'Appearance', personality: 'Personality Traits', ideals: 'Ideals', bonds: 'Bonds', flaws: 'Flaws' } as const
export const trainingLabels = { originFeat: 'Origin Feat', heroicFeats: 'Heroic Feats', armorTraining: 'Armor Proficiencies', weaponTraining: 'Weapon Proficiencies', toolTraining: 'Tool Proficiencies', languages: 'Languages' } as const
export const speeds = ['Walk', 'Fly', 'Swim', 'Climb'] as const
export const hitDice = [6, 8, 10, 12] as const
export const featureRecharge = ['short', 'long', 'manual'] as const
export const spellLevels = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const
const labels = { ...identityLabels, ...profileLabels, ...trainingLabels }
const trackShape = { max: z.int().min(0).max(99), remaining: z.int().min(0).max(99) }
const track = z.object(trackShape).refine(({ max, remaining }) => remaining <= max)
const slotTrack = z.object({ ...trackShape, spent: z.array(z.int().min(0)).optional() }).refine(({ max, remaining, spent }) =>
  remaining <= max && (!spent || (new Set(spent).size === spent.length && spent.length === max - remaining && spent.every((index) => index < max))))
const speedValue = z.int().min(0).max(999)
const slotLevel = z.enum(['1','2','3','4','5','6','7','8','9'])

export const sheetSchema = z.object({
  profile: z.partialRecord(z.enum(Object.keys(labels) as (keyof typeof labels)[]), z.string()),
  speed: z.record(z.enum(speeds), speedValue),
  armorOverride: z.int().min(0).max(99).nullable(),
  hitDice: z.object({ sides: z.union([z.literal(6), z.literal(8), z.literal(10), z.literal(12)]), max: z.int().min(0).max(20), remaining: z.int().min(0).max(20) }).refine(({ max, remaining }) => remaining <= max),
  inspiration: z.boolean(),
  exhaustion: z.int().min(0).max(6),
  slots: z.partialRecord(slotLevel, slotTrack),
  expertise: z.array(z.enum(Object.keys(skills) as [Skill, ...Skill[]])),
  features: z.array(z.object({ id: z.string().min(1), name: z.string(), description: z.string(), uses: track.nullable(), recharge: z.enum(featureRecharge) })),
  weapons: z.array(z.string().min(1)),
  proficientWeapons: z.array(z.string().min(1)),
})
export type SheetDetails = z.infer<typeof sheetSchema>
export const defaultSheet = (level = 1): SheetDetails => ({
  profile: {}, speed: { Walk: 30, Fly: 0, Swim: 0, Climb: 0 }, armorOverride: null,
  hitDice: { sides: 8, max: level, remaining: level }, inspiration: false, exhaustion: 0,
  slots: {}, expertise: [], features: [], weapons: [], proficientWeapons: [],
})
export function levelFromInput(value: string, currentLevel: number) {
  const level = Number(value)
  return value.trim() && Number.isFinite(level) ? Math.min(20, Math.max(1, Math.trunc(level))) : currentLevel
}

export function syncHitDice(sheet: SheetDetails, level: number, previousLevel = level): SheetDetails {
  const { hitDice } = sheet
  const remaining = Math.min(level, hitDice.remaining + Math.max(0, level - previousLevel))
  return { ...sheet, hitDice: { ...hitDice, max: level, remaining } }
}

export const spellSlot = (sheet: SheetDetails, level: typeof spellLevels[number]) => sheet.slots[String(level) as keyof SheetDetails['slots']] ?? { max: 0, remaining: 0 }
export const spentSlots = (slot: ReturnType<typeof spellSlot>) => slot.spent ?? Array.from({ length: slot.max - slot.remaining }, (_, index) => slot.remaining + index)
export const buildEditable = (mode: 'play' | 'edit') => mode === 'edit'
export const exhaustionEffects = [
  'No exhaustion penalties.', 'Disadvantage on ability checks.', 'Speed halved.',
  'Disadvantage on attack rolls and saving throws.', 'Hit point maximum halved.', 'Speed reduced to 0.', 'Death.',
] as const

export function effectiveAC(player: PlayerData, lookup: (id: string) => Equipment | undefined) {
  return player.sheet.armorOverride ?? armorClass(player.stats.dex, player.equipped.armor, player.equipped.shield, lookup)
}
export function toggleEquipment(player: PlayerData, item: Equipment, enabled: boolean): Partial<PlayerData> {
  const id = item.index
  if (!player.inventory.some((entry) => entry.id === id)) return {}
  if (item.armor_class) {
    const key = item.armor_category === 'Shield' ? 'shield' : 'armor'
    return { equipped: { ...player.equipped, [key]: enabled ? id : player.equipped[key] === id ? null : player.equipped[key] } }
  }
  if (!item.weapon_category) return {}
  const weapons = player.sheet.weapons.filter((entry) => entry !== id)
  return { sheet: { ...player.sheet, weapons: enabled ? [...weapons, id] : weapons } }
}
export function quickAttack(player: PlayerData, item: Equipment) {
  const str = modifier(player.stats.str)
  const dex = modifier(player.stats.dex)
  const finesse = item.properties?.some(({ index, name }) => index === 'finesse' || name.toLowerCase() === 'finesse')
  const ability = finesse ? Math.max(str, dex) : item.weapon_range === 'Ranged' ? dex : str
  const attack = ability + (player.sheet.proficientWeapons.includes(item.index) ? proficiency(player.level) : 0)
  const damage = item.damage ? `${item.damage.damage_dice}${ability ? signed(ability) : ''} ${item.damage.damage_type.name}` : '—'
  return { attack, damage }
}
export function spendHitDie(player: PlayerData, random = Math.random) {
  const dice = player.sheet.hitDice
  if (!dice.remaining) return null
  const roll = 1 + Math.floor(random() * dice.sides)
  const con = modifier(player.stats.con)
  const healed = Math.max(0, Math.min(player.hp.max - player.hp.current, roll + con))
  return { roll, con, healed, changes: {
    hp: { ...player.hp, current: player.hp.current + healed },
    sheet: { ...player.sheet, hitDice: { ...dice, remaining: dice.remaining - 1 } },
  } }
}
export function finishRest(player: PlayerData, kind: 'short' | 'long'): Partial<PlayerData> {
  const { sheet } = player
  const features = sheet.features.map((feature) => feature.uses && (feature.recharge === 'short' || (kind === 'long' && feature.recharge === 'long'))
    ? { ...feature, uses: { ...feature.uses, remaining: feature.uses.max } } : feature)
  if (kind === 'short') return { sheet: { ...sheet, features } }
  const hitDice = { ...sheet.hitDice, remaining: Math.min(sheet.hitDice.max, sheet.hitDice.remaining + Math.max(1, Math.floor(sheet.hitDice.max / 2))) }
  const slots = Object.fromEntries(spellLevels.filter((level) => spellSlot(sheet, level).max).map((level) => {
    const { max } = spellSlot(sheet, level)
    return [level, { max, remaining: max }]
  }))
  return { hp: { ...player.hp, temp: 0, current: player.hp.max }, deathSaves: { successes: 0, failures: 0 },
    sheet: { ...sheet, features, hitDice, slots, exhaustion: Math.max(0, sheet.exhaustion - 1) } }
}
