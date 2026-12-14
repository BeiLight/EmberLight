import { z } from 'zod'
import { catalogItem, coinAmount, recordId, shopTag, tagList, text, unique, type CustomItem } from './custom'
import type { PlayerData } from './db'
import { equipment, type Equipment } from './srd'
import type { Currency, InventoryEntry } from './rules'
import type { SrdOverrides } from './srdOverrides'

export const merchantSchema = z.object({
  id: recordId, name: text, markup: z.int().min(-100).max(300),
  items: z.array(z.object({ id: recordId, quantity: coinAmount })).refine((items) => unique(items.map(({ id }) => id)), 'Stock items must be distinct.'),
  tags: tagList.refine((tags) => tags.every((tag) => shopTag.test(tag)), 'Use shop:* tags.'),
  taggedStock: coinAmount,
  taggedQuantities: z.array(z.object({ id: recordId, quantity: coinAmount })).refine((items) => unique(items.map(({ id }) => id))),
})

export type Merchant = z.infer<typeof merchantSchema>
export type Denomination = keyof Currency
export type Offer = { item: Equipment; price: number; unit: Denomination; stock?: number }
export const shopDepartments = ['Blacksmith', 'General Goods', 'Apothecary', 'Magic', 'Mounts & Tack'] as const

function department(item: Equipment) {
  if (item.equipment_category.index === 'mounts-and-vehicles') return 'Mounts & Tack'
  if (item.tool_category?.includes('Artisan') && /smith/i.test(item.name)) return 'Blacksmith'
  if (item.weapon_category || item.armor_category || ['Weapon', 'Armor'].includes(item.equipment_category.name)) return 'Blacksmith'
  if (/potion|antitoxin|alchem|herbalism|poison|healer|medicine/i.test(item.name)) return 'Apothecary'
  if (/arcane focus|druidic focus|holy symbol/i.test(item.gear_category?.name ?? '')) return 'Magic'
  return 'General Goods'
}

export function isShopItem(item: CustomItem) {
  return item.tags.some((tag) => shopTag.test(tag))
}

export function shopOffers(customItems: CustomItem[], merchant?: Merchant, category = '', overrides?: SrdOverrides): Offer[] {
  const listed = new Map(merchant?.items.map(({ id, quantity }) => [id, quantity]))
  const tagged = new Map(merchant?.taggedQuantities.map(({ id, quantity }) => [id, quantity]))
  const eligible = customItems.filter(isShopItem)
  const customById = new Map(eligible.map((item) => [item.id, item]))
  const ids = merchant
    ? new Set([...listed.keys(), ...eligible.filter((item) => merchant.tags.some((tag) => item.tags.includes(tag))).map(({ id }) => id)])
    : [...equipment.map(({ index }) => index), ...eligible.map(({ id }) => id)]
  const offers: Offer[] = []
  for (const id of ids) {
    const item = catalogItem(eligible, id, overrides)
    if (!item) continue
    const tags = customById.get(id)?.tags ?? []
    const taggedDepartment = { Blacksmith: 'shop:blacksmith', 'General Goods': 'shop:general', Apothecary: 'shop:apothecary', Magic: 'shop:magic', 'Mounts & Tack': 'shop:mounts' }[category]
    if (category && department(item) !== category && !(taggedDepartment && tags.includes(taggedDepartment))) continue
    const unit = item.cost.unit.toLowerCase() as Denomination
    const price = Math.round(item.cost.quantity * (100 + (merchant?.markup ?? 0)) / 100)
    if (!Number.isSafeInteger(price)) continue
    offers.push({ item, price, unit, stock: merchant ? listed.get(id) ?? tagged.get(id) ?? merchant.taggedStock : undefined })
  }
  return offers.sort((a, b) => a.item.name.localeCompare(b.item.name))
}

export function changeInventory(inventory: InventoryEntry[], id: string, delta: number) {
  const entry = inventory.find((item) => item.id === id)
  if (!entry) return delta > 0 ? [...inventory, { id, quantity: delta }] : inventory
  const quantity = Math.max(0, entry.quantity + delta)
  return quantity
    ? inventory.map((item) => item.id === id ? { ...item, quantity } : item)
    : inventory.filter((item) => item.id !== id)
}

export function removeOne(player: PlayerData, id: string, quantity = 1) {
  const inventory = changeInventory(player.inventory, id, -quantity)
  const retained = inventory.some((item) => item.id === id)
  const equipped = retained ? player.equipped : {
    armor: player.equipped.armor === id ? null : player.equipped.armor,
    shield: player.equipped.shield === id ? null : player.equipped.shield,
  }
  const sheet = retained ? player.sheet : { ...player.sheet, weapons: player.sheet.weapons.filter((weapon) => weapon !== id) }
  return { inventory, equipped, sheet }
}

export type Purchase =
  | { kind: 'unavailable'; message: string }
  | { kind: 'blocked'; message: string }
  | { kind: 'purchased'; player: PlayerData; merchant?: Merchant; openDmEdit: boolean }

export function purchase(player: PlayerData, offer: Offer, merchant?: Merchant, override = false): Purchase {
  if (offer.stock !== undefined && offer.stock < 1) return { kind: 'unavailable', message: 'This item is out of stock.' }
  const { unit, price, item } = offer
  const balance = player.currency[unit]
  const unitLabel = unit.toUpperCase()
  const blocked = balance < price
  if (blocked && !override) return { kind: 'blocked', message: `Insufficient ${unitLabel}: need ${price} ${unitLabel}, have ${balance} ${unitLabel}` }
  const openDmEdit = blocked && override
  const next = { id: item.index, quantity: (offer.stock ?? 1) - 1 }
  const stockKey = merchant?.items.some(({ id }) => id === item.index) ? 'items' : 'taggedQuantities'
  return {
    kind: 'purchased', openDmEdit,
    player: {
      ...player, inventory: changeInventory(player.inventory, item.index, 1),
      currency: openDmEdit ? player.currency : { ...player.currency, [unit]: balance - price },
    },
    merchant: merchant && {
      ...merchant,
      [stockKey]: [...merchant[stockKey].filter(({ id }) => id !== item.index), next],
    },
  }
}

export function saleValue(item: Equipment) {
  return Math.floor(item.cost.quantity / 2)
}

export function sell(player: PlayerData, item: Equipment, price: number) {
  const unit = item.cost.unit.toLowerCase() as Denomination
  const balance = player.currency[unit] + price
  if (!coinAmount.safeParse(price).success || !Number.isSafeInteger(balance) || !player.inventory.some(({ id, quantity }) => id === item.index && quantity > 0)) return null
  return {
    ...player, ...removeOne(player, item.index),
    currency: { ...player.currency, [unit]: balance },
  }
}
