import { z } from 'zod'
import { denominations } from './rules'
import { categories, equipmentById, spellById, type Equipment } from './srd'
import { effectiveEntry, type SrdOverrides } from './srdOverrides'

export const coinAmount = z.int().min(0)
export const text = z.string().trim().min(1).max(200)
export const recordId = z.string().min(1).max(200)
export const unique = <T>(entries: T[]) => new Set(entries).size === entries.length
export const tagList = z.array(z.string().trim().min(1).max(80)).refine(unique, 'Tags must be distinct.')
export const shopTag = /^shop:\S+$/
export const schools = ['Abjuration', 'Conjuration', 'Divination', 'Enchantment', 'Evocation', 'Illusion', 'Necromancy', 'Transmutation'] as const
export const longText = z.string().max(100_000)
const damageTypes = ['Acid', 'Bludgeoning', 'Cold', 'Fire', 'Force', 'Lightning', 'Necrotic', 'Piercing', 'Poison', 'Psychic', 'Radiant', 'Slashing', 'Thunder'] as const
export { damageTypes }

export const customItemSchema = z.object({
  id: recordId.refine((id) => !equipmentById.has(id), 'Custom item ID conflicts with SRD equipment.'),
  name: text, category: z.enum(categories), bio: longText, tags: tagList,
  cost: z.object({ quantity: coinAmount, unit: z.enum(denominations) }),
  weight: z.number().min(0).max(999999).refine((value) => Number(value.toFixed(2)) === value, 'Use at most two decimal places.'),
  weapon: z.object({
    damage: z.string().regex(/^\d+d\d+(?:[+-]\d+)?$/i, 'Use a damage formula such as 1d8.'),
    damageType: z.enum(damageTypes),
    normalRange: coinAmount, longRange: coinAmount.optional(),
    properties: z.array(z.string()),
  }).optional(),
  armor: z.object({
    type: z.enum(['Light', 'Medium', 'Heavy', 'Shield']), base: coinAmount,
    dexBonus: z.boolean(), maxBonus: coinAmount.optional(), strength: coinAmount.max(30), stealthDisadvantage: z.boolean(),
  }).optional(),
}).refine((item) => (!item.weapon || item.category === 'Weapon') && (!item.armor || item.category === 'Armor'), 'Stats must match the item category.')

export const customSpellSchema = z.object({
  id: recordId.refine((id) => !spellById.has(id), 'Custom spell ID conflicts with an SRD spell.'),
  name: text, level: z.int().min(0).max(9), school: z.enum(schools), castingTime: text,
  range: text, components: z.string().max(1000), duration: text, concentration: z.boolean(), description: longText,
})

export type CustomItem = z.infer<typeof customItemSchema>
export type CustomSpell = z.infer<typeof customSpellSchema>

export function customEquipment(item: CustomItem): Equipment {
  const { id, name, category, cost, weight, bio, weapon, armor } = item
  return {
    index: id, name, equipment_category: { index: category === 'Mount/Gear' ? 'mounts-and-vehicles' : category.toLowerCase(), name: category },
    cost, weight, desc: bio ? bio.split(/\n+/) : undefined,
    ...(weapon && {
      weapon_category: 'Custom', weapon_range: weapon.normalRange > 5 ? 'Ranged' : 'Melee',
      damage: { damage_dice: weapon.damage, damage_type: { name: weapon.damageType, index: weapon.damageType.toLowerCase() } },
      range: { normal: weapon.normalRange, long: weapon.longRange },
      properties: weapon.properties.map((name) => ({ name, index: name.toLowerCase() })),
    }),
    ...(armor && {
      armor_category: armor.type, armor_class: { base: armor.base, dex_bonus: armor.type !== 'Shield' && armor.dexBonus, max_bonus: armor.maxBonus },
      str_minimum: armor.strength, stealth_disadvantage: armor.stealthDisadvantage,
    }),
  }
}

export function customSpellEntry(spell: CustomSpell) {
  return {
    index: spell.id, name: spell.name, level: spell.level, school: { name: spell.school },
    casting_time: spell.castingTime, range: spell.range, components: spell.components ? [spell.components] : [],
    duration: spell.duration, concentration: spell.concentration, desc: spell.description.split(/\n+/),
    classes: [], higher_level: [], ritual: undefined, material: undefined,
  }
}

export function catalogItem(customItems: CustomItem[], id: string, overrides?: SrdOverrides) {
  const custom = customItems.find((item) => item.id === id)
  if (custom) return customEquipment(custom)
  const base = equipmentById.get(id)
  return base && overrides ? effectiveEntry('equipment', base, overrides) : base
}

export function catalogSpell(customSpells: CustomSpell[], id: string, overrides?: SrdOverrides) {
  const custom = customSpells.find((spell) => spell.id === id)
  if (custom) return customSpellEntry(custom)
  const base = spellById.get(id)
  return base && overrides ? effectiveEntry('spells', base, overrides) : base
}
