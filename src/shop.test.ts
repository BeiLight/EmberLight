import { expect, it } from 'vitest'
import { newCharacter } from './db'
import type { CustomItem } from './custom'
import { purchase, saleValue, sell, shopOffers, type Merchant } from './shop'

const tagged: CustomItem = { id: 'tagged', name: 'Smith Blade', category: 'Weapon', bio: '', cost: { quantity: 15, unit: 'gp' }, weight: 3, tags: ['shop:blacksmith'] }
const hidden: CustomItem = { ...tagged, id: 'hidden', tags: ['ordinary', 'shop:'] }
const merchant: Merchant = {
  id: 'merchant', name: 'Smith', markup: 0, tags: ['shop:blacksmith'], taggedStock: 1,
  taggedQuantities: [], items: [{ id: hidden.id, quantity: 2 }],
}

it('only stocks custom items with shop:* tags, even on explicitly configured merchants', () => {
  expect(shopOffers([tagged, hidden]).map(({ item }) => item.index)).toContain(tagged.id)
  expect(shopOffers([tagged, hidden]).map(({ item }) => item.index)).not.toContain(hidden.id)
  expect(shopOffers([tagged, hidden], merchant).map(({ item }) => item.index)).toEqual([tagged.id])
})

it('blocks a GP purchase even when other denominations are plentiful; override adds the item, consumes stock, and opens DM Edit', () => {
  const player = newCharacter('Tav').playerData
  player.currency = { cp: 1000, sp: 100, ep: 100, gp: 10, pp: 10 }
  const [offer] = shopOffers([tagged], merchant)
  expect(purchase(player, offer, merchant)).toEqual({ kind: 'blocked', message: 'Insufficient GP: need 15 GP, have 10 GP' })
  expect(player.inventory).toEqual([])
  const overridden = purchase(player, offer, merchant, true)
  expect(overridden.kind).toBe('purchased')
  if (overridden.kind !== 'purchased') throw new Error('Override did not grant the item.')
  expect(overridden.openDmEdit).toBe(true)
  expect(overridden.player.inventory).toEqual([{ id: tagged.id, quantity: 1 }])
  expect(overridden.player.currency).toEqual(player.currency)
  expect(overridden.merchant?.taggedQuantities).toEqual([{ id: tagged.id, quantity: 0 }])
  const [depleted] = shopOffers([tagged], overridden.merchant)
  expect(purchase(overridden.player, depleted, overridden.merchant, true).kind).toBe('unavailable')
})

it('charges a rounded markup in original coins, and sells at editable half-base value', () => {
  const player = newCharacter('Tav').playerData
  player.currency.gp = 25
  player.currency.pp = 10
  const [offer] = shopOffers([tagged], { ...merchant, markup: 20 })
  expect(offer.price).toBe(18)
  const result = purchase(player, offer, merchant)
  if (result.kind !== 'purchased') throw new Error('Purchase was unexpectedly blocked.')
  expect(result.openDmEdit).toBe(false)
  expect(result.player.currency).toMatchObject({ gp: 7, pp: 10 })
  expect(saleValue(offer.item)).toBe(7)
  expect(sell(result.player, offer.item, 8)?.currency).toMatchObject({ gp: 15, pp: 10 })
  expect(sell(result.player, offer.item, 8)?.inventory).toEqual([])
})
