import { create } from 'zustand'
import { db, newCharacter, type Character, type PlayerData } from './db'
import { catalogItem, catalogSpell, type CustomItem, type CustomSpell } from './custom'
import { changeInventory, purchase, removeOne, sell, shopOffers, type Merchant, type Purchase } from './shop'
import type { Roll } from './dice'

export type Screen = 'character' | 'compendium' | 'creator' | 'shops' | 'transfer'

type Ledger = {
  ready: boolean
  error: string
  characters: Character[]
  activeId: string | null
  rolls: Roll[]
  customItems: CustomItem[]
  customSpells: CustomSpell[]
  shops: Merchant[]
  screen: Screen
  collapsed: boolean
  diceOpen: boolean
  load: () => Promise<void>
  flush: () => Promise<void>
  createCharacter: (name: string) => void
  selectCharacter: (id: string) => void
  deleteCharacter: (id: string) => void
  updatePlayer: (update: (player: PlayerData) => Partial<PlayerData>) => void
  updateNotes: (text: string) => void
  addItem: (id: string) => void
  changeQuantity: (id: string, quantity: number) => void
  unpack: (id: string, fromInventory?: boolean) => void
  toggleSpell: (id: string) => void
  saveItem: (item: CustomItem) => void
  saveSpell: (spell: CustomSpell) => void
  deleteCustom: (kind: 'item' | 'spell', id: string) => void
  saveShop: (shop: Merchant) => void
  deleteShop: (id: string) => void
  buyItem: (id: string, shopId?: string, override?: boolean) => Purchase
  sellItem: (id: string, price: number) => boolean
  addRoll: (roll: Roll) => void
  clearRolls: () => void
  navigate: (screen: Screen) => void
  toggleSidebar: () => void
  toggleDice: () => void
}

function upsert<T extends { id: string }>(entries: T[], entry: T) {
  return entries.some(({ id }) => id === entry.id)
    ? entries.map((current) => current.id === entry.id ? entry : current)
    : [...entries, entry]
}

export const useLedger = create<Ledger>((set, get) => {
  let writes = Promise.resolve()
  function persist(write: () => Promise<unknown>) {
    writes = writes.then(async () => {
      try {
        await write()
      } catch {
        set({ error: 'Could not save to local storage. Your latest changes may be lost on reload.' })
      }
    })
  }
  function edit(update: (character: Character) => Character) {
    const { characters, activeId } = get()
    const existing = characters.find(({ id }) => id === activeId)
    if (!existing) return
    const next = update(existing)
    set({ characters: characters.map((character) => character.id === next.id ? next : character) })
    persist(() => db.characters.put(next))
  }
  function saveSelection(id: string | null) {
    return db.preferences.put({ key: 'activeCharacter', value: id })
  }
  return {
    ready: false, error: '', characters: [], activeId: null, rolls: [], customItems: [], customSpells: [], shops: [],
    screen: 'character', collapsed: false, diceOpen: false,
    async load() {
      try {
        const [characters, active, rolls, customItems, customSpells, shops] = await Promise.all([
          db.characters.toArray(), db.preferences.get('activeCharacter'), db.rolls.orderBy('id').reverse().toArray(),
          db.customItems.toArray(), db.customSpells.toArray(), db.shops.toArray(),
        ])
        const activeId = characters.find(({ id }) => id === active?.value)?.id ?? characters[0]?.id ?? null
        set({ ready: true, characters, activeId, rolls, customItems, customSpells, shops, error: '' })
      } catch {
        set({ error: 'Could not open local storage. Check this browser’s site storage settings.' })
      }
    },
    flush: () => writes,
    createCharacter(name) {
      if (!name.trim()) return
      const character = newCharacter(name.trim())
      set({ characters: [...get().characters, character], activeId: character.id, screen: 'character' })
      persist(() => db.transaction('rw', db.characters, db.preferences, async () => {
        await db.characters.add(character)
        await saveSelection(character.id)
      }))
    },
    selectCharacter(id) {
      set({ activeId: id, screen: 'character' })
      persist(() => saveSelection(id))
    },
    deleteCharacter(id) {
      const characters = get().characters.filter((character) => character.id !== id)
      const activeId = get().activeId === id ? characters[0]?.id ?? null : get().activeId
      set({ characters, activeId })
      persist(() => db.transaction('rw', db.characters, db.preferences, async () => {
        await db.characters.delete(id)
        await saveSelection(activeId)
      }))
    },
    updatePlayer(update) {
      edit((character) => ({
        ...character, playerData: { ...character.playerData, ...update(character.playerData) },
      }))
    },
    updateNotes(text) {
      edit((character) => ({ ...character, dmNotes: { ...character.dmNotes, text } }))
    },
    addItem(id) {
      if (catalogItem(get().customItems, id)) get().updatePlayer(({ inventory }) => ({ inventory: changeInventory(inventory, id, 1) }))
    },
    changeQuantity(id, quantity) {
      get().updatePlayer(({ inventory, equipped }) => ({
        inventory: changeInventory(inventory, id, quantity - (inventory.find((item) => item.id === id)?.quantity ?? 0)),
        equipped: quantity ? equipped : {
          armor: equipped.armor === id ? null : equipped.armor,
          shield: equipped.shield === id ? null : equipped.shield,
        },
      }))
    },
    unpack(id, fromInventory = false) {
      const items = catalogItem(get().customItems, id)?.contents
      if (!items?.length) return
      get().updatePlayer(({ inventory }) => {
        if (fromInventory && !inventory.some((entry) => entry.id === id)) return {}
        const initial = fromInventory ? changeInventory(inventory, id, -1) : inventory
        return { inventory: items.reduce((entries, { item, quantity }) => changeInventory(entries, item.index, quantity), initial) }
      })
    },
    toggleSpell(id) {
      if (!catalogSpell(get().customSpells, id)) return
      get().updatePlayer(({ spellbook }) => ({
        spellbook: spellbook.includes(id) ? spellbook.filter((spell) => spell !== id) : [...spellbook, id],
      }))
    },
    saveItem(item) {
      set({ customItems: upsert(get().customItems, item) })
      persist(() => db.customItems.put(item))
    },
    saveSpell(spell) {
      set({ customSpells: upsert(get().customSpells, spell) })
      persist(() => db.customSpells.put(spell))
    },
    deleteCustom(kind, id) {
      const state = get()
      const hasReference = (character: Character) => kind === 'item'
        ? character.playerData.inventory.some((item) => item.id === id)
        : character.playerData.spellbook.includes(id)
      const changed = state.characters.filter(hasReference).map((character) => {
        const player = character.playerData
        const updates = kind === 'item'
          ? removeOne(player, id, player.inventory.find((item) => item.id === id)!.quantity)
          : { spellbook: player.spellbook.filter((entry) => entry !== id) }
        return { ...character, playerData: { ...player, ...updates } }
      })
      const characters = changed.reduce(upsert, state.characters)
      const shops = kind === 'item' ? state.shops.map((shop) => ({
        ...shop, items: shop.items.filter((item) => item.id !== id),
        taggedQuantities: shop.taggedQuantities.filter((item) => item.id !== id),
      })) : state.shops
      set(kind === 'item'
        ? { characters, shops, customItems: state.customItems.filter((item) => item.id !== id) }
        : { characters, customSpells: state.customSpells.filter((spell) => spell.id !== id) })
      const table = kind === 'item' ? db.customItems : db.customSpells
      persist(() => db.transaction('rw', table, db.characters, db.shops, async () => {
        await table.delete(id)
        await db.characters.bulkPut(changed)
        if (kind === 'item') await db.shops.bulkPut(shops)
      }))
    },
    saveShop(shop) {
      set({ shops: upsert(get().shops, shop) })
      persist(() => db.shops.put(shop))
    },
    deleteShop(id) {
      set({ shops: get().shops.filter((shop) => shop.id !== id) })
      persist(() => db.shops.delete(id))
    },
    buyItem(id, shopId, override) {
      const { characters, activeId, shops, customItems } = get()
      const character = characters.find((entry) => entry.id === activeId)
      if (!character) return { kind: 'unavailable', message: 'Select an active character before buying.' }
      const merchant = shops.find((entry) => entry.id === shopId)
      const offer = (!shopId || merchant) && shopOffers(customItems, merchant).find(({ item }) => item.index === id)
      if (!offer) return { kind: 'unavailable', message: 'This item is not offered by this shop.' }
      const result = purchase(character.playerData, offer, merchant, override)
      if (result.kind !== 'purchased') return result
      const next = { ...character, playerData: result.player }
      set({ characters: upsert(characters, next), shops: result.merchant ? upsert(shops, result.merchant) : shops })
      persist(() => db.transaction('rw', db.characters, db.shops, async () => {
        await db.characters.put(next)
        if (result.merchant) await db.shops.put(result.merchant)
      }))
      return result
    },
    sellItem(id, price) {
      const { characters, activeId, customItems } = get()
      const character = characters.find((entry) => entry.id === activeId)
      const item = catalogItem(customItems, id)
      if (!character || !item) return false
      const playerData = sell(character.playerData, item, price)
      if (!playerData) return false
      edit((current) => ({ ...current, playerData }))
      return true
    },
    addRoll(roll) {
      set({ rolls: [roll, ...get().rolls] })
      persist(() => db.rolls.add(roll))
    },
    clearRolls() {
      set({ rolls: [] })
      persist(() => db.rolls.clear())
    },
    navigate(screen) { set({ screen }) },
    toggleSidebar() { set({ collapsed: !get().collapsed }) },
    toggleDice() { set({ diceOpen: !get().diceOpen }) },
  }
})
