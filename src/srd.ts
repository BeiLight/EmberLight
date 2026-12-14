import equipmentJson from './data/5e-SRD-Equipment.json'
import spellsJson from './data/5e-SRD-Spells.json'
import monstersJson from './data/5e-SRD-Monsters.json'
import conditionsJson from './data/5e-SRD-Conditions.json'
import categoriesJson from './data/5e-SRD-Equipment-Categories.json'
import propertiesJson from './data/5e-SRD-Weapon-Properties.json'

type Reference = { index: string; name: string }
type Damage = { damage_dice: string; damage_type: Reference }
type Range = { normal: number; long?: number | null }
export type Equipment = Reference & {
  equipment_category: Reference
  gear_category?: Reference
  tool_category?: string
  vehicle_category?: string
  weapon_category?: string
  weapon_range?: string
  range?: Range
  throw_range?: Range
  damage?: Damage
  two_handed_damage?: Damage
  properties?: Reference[]
  armor_category?: string
  armor_class?: { base: number; dex_bonus: boolean; max_bonus?: number | null }
  str_minimum?: number
  stealth_disadvantage?: boolean
  contents?: { item: Reference; quantity: number }[]
  cost: { quantity: number; unit: string }
  weight?: number
  desc?: string[]
  special?: string[]
  speed?: { quantity: number; unit: string }
  capacity?: string
}

export const equipment: Equipment[] = equipmentJson
export const spells = spellsJson
export const monsters = monstersJson
export const conditions = conditionsJson
export const equipmentCategories = categoriesJson
export const weaponProperties = new Map(propertiesJson.map((property) => [property.index, property.desc.join(' ')]))
export const equipmentById = new Map(equipment.map((item) => [item.index, item]))
export const spellById = new Map(spells.map((spell) => [spell.index, spell]))
export const categories = ['Weapon', 'Armor', 'Adventuring Gear', 'Tools', 'Mount/Gear', 'Pack'] as const

export function categoryOf(item: Equipment) {
  if (item.contents) return 'Pack'
  if (item.equipment_category.index === 'mounts-and-vehicles') return 'Mount/Gear'
  return item.equipment_category.name
}

export function equipmentDescription(item: Equipment) {
  if (item.desc?.length) return item.desc
  if (item.contents) return ['A bundle of supplies. Unpack it to add the individual items to your inventory.']
  if (item.weapon_category) return [`A ${item.weapon_category.toLowerCase()} ${item.weapon_range?.toLowerCase()} weapon.`]
  if (item.armor_category === 'Shield') return ['A shield adds its listed bonus to your Armor Class when equipped.']
  if (item.armor_category) return [`${item.armor_category} armor that sets your base Armor Class.`]
  if (item.tool_category) return [`Listed in the SRD under ${item.tool_category.toLowerCase()}.`]
  if (item.vehicle_category) return [`Listed in the SRD under ${item.vehicle_category.toLowerCase()}.`]
  return [`Adventuring gear${item.gear_category ? ` · ${item.gear_category.name}` : ''}. No further description is listed in the SRD.`]
}

export function itemWeight(item: Equipment): number | undefined {
  if (item.weight !== undefined) return item.weight
  if (!item.contents) return undefined
  return item.contents.reduce((sum, { item: ref, quantity }) => {
    const contained = equipmentById.get(ref.index)
    return sum + (contained ? itemWeight(contained) ?? 0 : 0) * quantity
  }, 0)
}
