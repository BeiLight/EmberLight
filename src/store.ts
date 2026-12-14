import { create } from 'zustand'
import { db, newCharacter, type Character, type PlayerData } from './db'
import { equipmentById, spellById } from './srd'
import { type InventoryEntry } from './rules'
import type { Roll } from './dice'

export type Screen = 'character' | 'compendium'

type Ledger = {
  ready: boolean
  error: string
  characters: Character[]
  activeId: string | null
  rolls: Roll[]
  screen: Screen
  collapsed: boolean
  diceOpen: boolean
  load: () => Promise<void>
  createCharacter: (name: string) => void
  selectCharacter: (id: string) => void
  deleteCharacter: (id: string) => void
  updatePlayer: (update: (player: PlayerData) => Partial<PlayerData>) => void
  updateNotes: (text: string) => void
  addItem: (id: string) => void
  changeQuantity: (id: string, quantity: number) => void
  unpack: (id: string, fromInventory?: boolean) => void
  toggleSpell: (id: string) => void
  addRoll: (roll: Roll) => void
  clearRolls: () => void
  navigate: (screen: Screen) => void
  toggleSidebar: () => void
  toggleDice: () => void
}

function changeInventory(inventory: InventoryEntry[], id: string, delta: number) {
  const entry = inventory.find((item) => item.id === id)
  if (!entry) return delta > 0 ? [...inventory, { id, quantity: delta }] : inventory
  const quantity = Math.max(0, entry.quantity + delta)
  return quantity
    ? inventory.map((item) => item.id === id ? { id, quantity } : item)
    : inventory.filter((item) => item.id !== id)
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
    ready: false, error: '', characters: [], activeId: null, rolls: [],
    screen: 'character', collapsed: false, diceOpen: false,
    async load() {
      try {
        const [characters, active, rolls] = await Promise.all([
          db.characters.toArray(), db.preferences.get('activeCharacter'), db.rolls.orderBy('id').reverse().toArray(),
        ])
        const activeId = characters.find(({ id }) => id === active?.value)?.id ?? characters[0]?.id ?? null
        set({ ready: true, characters, activeId, rolls })
      } catch {
        set({ error: 'Could not open local storage. Check this browser’s site storage settings.' })
      }
    },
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
      if (equipmentById.has(id)) get().updatePlayer(({ inventory }) => ({ inventory: changeInventory(inventory, id, 1) }))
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
      const items = equipmentById.get(id)?.contents
      if (!items?.length) return
      get().updatePlayer(({ inventory }) => {
        if (fromInventory && !inventory.some((entry) => entry.id === id)) return {}
        const initial = fromInventory ? changeInventory(inventory, id, -1) : inventory
        return { inventory: items.reduce((entries, { item, quantity }) => changeInventory(entries, item.index, quantity), initial) }
      })
    },
    toggleSpell(id) {
      if (!spellById.has(id)) return
      get().updatePlayer(({ spellbook }) => ({
        spellbook: spellbook.includes(id) ? spellbook.filter((spell) => spell !== id) : [...spellbook, id],
      }))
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
