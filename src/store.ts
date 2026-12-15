import { create } from 'zustand'
import { db, newCharacter, seedSettings, seedStarterLoot, type Character, type PlayerData } from './db'
import { catalogItem, catalogSpell, type CustomItem, type CustomSpell } from './custom'
import { changeInventory, purchase, removeOne, saleValue, sell, shopOffers, type Merchant, type Purchase } from './shop'
import type { Roll } from './dice'
import type { Campaign, NotebookScope } from './campaign'
import { emptyEncounter, encounterFromPreset, removeCombatant, type CustomMonster, type Encounter, type EncounterPreset } from './combat'
import { evaluateCurrency, type LootReward, type LootTable } from './loot'
import { allowedScreen, defaultSettings, hashPin, startup, verifyPin, type Role, type Screen, type Settings } from './role'
import { overrideMap, type SrdOverride, type SrdOverrides } from './srdOverrides'
import { recordCoinChange } from './coinLedger'
import { syncHitDice } from './sheet'

export type { Screen } from './role'

type Ledger = {
  ready: boolean
  error: string
  characters: Character[]
  activeId: string | null
  rolls: Roll[]
  customItems: CustomItem[]
  customSpells: CustomSpell[]
  shops: Merchant[]
  lootTables: LootTable[]
  playerCampaignNotes: Campaign[]
  dmCampaignNotes: Campaign[]
  customMonsters: CustomMonster[]
  encounter: Encounter
  encounterPresets: EncounterPreset[]
  screen: Screen
  role: Role
  settings: Settings
  unlockPending: boolean
  overrides: SrdOverrides
  saveOverride: (override: SrdOverride) => void
  resetOverride: (id: string) => void
  requestRole: (role: Role) => void
  unlockDm: (pin: string) => Promise<boolean>
  closeUnlock: () => void
  saveSettings: (changes: Partial<Pick<Settings, 'defaultRole' | 'animationMs'>>) => void
  changePin: (current: string, next: string | null) => Promise<boolean>
  collapsed: boolean
  diceOpen: boolean
  load: () => Promise<void>
  flush: () => Promise<void>
  createCharacter: (name: string) => void
  selectCharacter: (id: string) => void
  deleteCharacter: (id: string) => void
  updatePlayer: (update: (player: PlayerData) => Partial<Omit<PlayerData, 'coinLedger'>>, reason?: string) => void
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
  saveLootTable: (table: LootTable) => void
  deleteLootTable: (id: string) => void
  assignLoot: (reward: LootReward) => { ok: boolean; message: string }
  saveCampaign: (scope: NotebookScope, campaign: Campaign) => void
  deleteCampaign: (scope: NotebookScope, id: string) => void
  appendSession: (campaignId: string, noteId: string, markdown: string) => boolean
  saveMonster: (monster: CustomMonster) => void
  savePreset: (preset: EncounterPreset) => void
  deletePreset: (id: string) => void
  loadPreset: (id: string) => void
  updateEncounter: (update: (encounter: Encounter) => Encounter) => void
  updateCombatHp: (id: string, hp: number) => void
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
  function writeSettings(settings: Settings) {
    set({ settings })
    persist(() => db.settings.put(settings))
  }
  return {
    ready: false, error: '', characters: [], activeId: null, rolls: [], customItems: [], customSpells: [], shops: [],
    lootTables: [], playerCampaignNotes: [], dmCampaignNotes: [], customMonsters: [], encounter: emptyEncounter(), encounterPresets: [],
    screen: 'character', collapsed: false, diceOpen: false,
    role: 'player', settings: defaultSettings, unlockPending: false, overrides: overrideMap([]),
    async load() {
      try {
        await Promise.all([seedStarterLoot(), seedSettings()])
        const [characters, active, rolls, customItems, customSpells, shops, lootTables, playerCampaignNotes, dmCampaignNotes, customMonsters, encounter, storedSettings, overrides, encounterPresets] = await Promise.all([
          db.characters.toArray(), db.preferences.get('activeCharacter'), db.rolls.orderBy('id').reverse().toArray(),
          db.customItems.toArray(), db.customSpells.toArray(), db.shops.toArray(),
          db.lootTables.toArray(), db.playerCampaignNotes.toArray(), db.dmCampaignNotes.toArray(), db.customMonsters.toArray(), db.encounters.get('active'),
          db.settings.get('local'), db.srdOverrides.toArray(), db.encounterPresets.toArray(),
        ])
        const activeId = characters.find(({ id }) => id === active?.value)?.id ?? characters[0]?.id ?? null
        const settings = storedSettings ?? defaultSettings
        const { role, unlockPending } = get().ready ? get() : startup(settings)
        set({ ready: true, characters, activeId, rolls, customItems, customSpells, shops, lootTables, playerCampaignNotes, dmCampaignNotes, customMonsters, encounter: encounter ?? emptyEncounter(), encounterPresets, settings, role, overrides: overrideMap(overrides),
          unlockPending, screen: allowedScreen(role, get().screen), error: '' })
      } catch {
        set({ error: 'Could not open local storage. Check this browser’s site storage settings.' })
      }
    },
    flush: () => writes,
    saveOverride(override) {
      if (get().role !== 'dm') return
      set({ overrides: new Map(get().overrides).set(override.id, override) })
      persist(() => db.srdOverrides.put(override))
    },
    resetOverride(id) {
      if (get().role !== 'dm') return
      const overrides = new Map(get().overrides)
      overrides.delete(id)
      set({ overrides })
      persist(() => db.srdOverrides.delete(id))
    },
    requestRole(role) {
      if (role === get().role) return
      if (role === 'dm' && get().settings.pinHash) { set({ unlockPending: true }); return }
      set({ role, screen: allowedScreen(role, get().screen), unlockPending: false })
    },
    async unlockDm(pin) {
      const { settings, unlockPending } = get()
      if (!unlockPending || !await verifyPin(pin, settings.pinHash) || !get().unlockPending || settings.pinHash !== get().settings.pinHash) return false
      set({ role: 'dm', unlockPending: false })
      return true
    },
    closeUnlock() { set({ unlockPending: false }) },
    saveSettings(changes) { writeSettings({ ...get().settings, ...changes }) },
    async changePin(current, next) {
      const previous = get().settings.pinHash
      if (get().role !== 'dm' || !await verifyPin(current, previous)) return false
      const pinHash = next === null ? null : await hashPin(next)
      if (get().role !== 'dm' || get().settings.pinHash !== previous) return false
      writeSettings({ ...get().settings, pinHash })
      return true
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
      const state = get()
      const characters = state.characters.filter((character) => character.id !== id)
      const activeId = state.activeId === id ? characters[0]?.id ?? null : state.activeId
      const encounter = state.encounter.combatants.filter((actor) => actor.source === 'character' && actor.refId === id)
        .reduce((current, actor) => removeCombatant(current, actor.id), state.encounter)
      set({ characters, activeId, encounter })
      persist(() => db.transaction('rw', db.characters, db.preferences, db.encounters, async () => {
        await db.characters.delete(id)
        await saveSelection(activeId)
        if (encounter !== state.encounter) await db.encounters.put(encounter)
      }))
    },
    updatePlayer(update, reason = 'Manual coin edit') {
      edit((character) => {
        const previous = character.playerData
        const next = { ...previous, ...update(previous) }
        if (next.level !== previous.level) next.sheet = syncHitDice(next.sheet, next.level, previous.level)
        return { ...character, playerData: recordCoinChange(previous, next, reason) }
      })
    },
    updateNotes(text) {
      if (get().role !== 'dm') return
      edit((character) => ({ ...character, dmNotes: { ...character.dmNotes, text } }))
    },
    addItem(id) {
      if (catalogItem(get().customItems, id)) get().updatePlayer(({ inventory }) => ({ inventory: changeInventory(inventory, id, 1) }))
    },
    changeQuantity(id, quantity) {
      get().updatePlayer((player) => {
        const current = player.inventory.find((item) => item.id === id)?.quantity ?? 0
        return quantity <= current ? removeOne(player, id, current - quantity) : { inventory: changeInventory(player.inventory, id, quantity - current) }
      })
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
      const name = catalogItem(state.customItems, id)?.name ?? 'Removed custom item'
      const lootTables = kind === 'item' ? state.lootTables.map((table) => ({
        ...table, rows: table.rows.map((row) => row.reward.kind === 'item' && row.reward.itemId === id ? { ...row, reward: { kind: 'text' as const, text: name } } : row),
      })) : state.lootTables
      set(kind === 'item'
        ? { characters, shops, lootTables, customItems: state.customItems.filter((item) => item.id !== id) }
        : { characters, customSpells: state.customSpells.filter((spell) => spell.id !== id) })
      const table = kind === 'item' ? db.customItems : db.customSpells
      persist(() => db.transaction('rw', [table, db.characters, db.shops, db.lootTables], async () => {
        await table.delete(id)
        await db.characters.bulkPut(changed)
        if (kind === 'item') {
          await db.shops.bulkPut(shops)
          await db.lootTables.bulkPut(lootTables)
        }
      }))
    },
    saveShop(shop) {
      if (get().role !== 'dm') return
      set({ shops: upsert(get().shops, shop) })
      persist(() => db.shops.put(shop))
    },
    deleteShop(id) {
      if (get().role !== 'dm') return
      set({ shops: get().shops.filter((shop) => shop.id !== id) })
      persist(() => db.shops.delete(id))
    },
    buyItem(id, shopId, override) {
      if (override && get().role !== 'dm') return { kind: 'unavailable', message: 'DM Mode is required for an override.' }
      const { characters, activeId, shops, customItems } = get()
      const character = characters.find((entry) => entry.id === activeId)
      if (!character) return { kind: 'unavailable', message: 'Select an active character before buying.' }
      const merchant = shops.find((entry) => entry.id === shopId)
      const offer = (!shopId || merchant) && shopOffers(customItems, merchant, '', get().overrides).find(({ item }) => item.index === id)
      if (!offer) return { kind: 'unavailable', message: 'This item is not offered by this shop.' }
      const result = purchase(character.playerData, offer, merchant, override)
      if (result.kind !== 'purchased') return result
      const next = { ...character, playerData: recordCoinChange(character.playerData, result.player, `Bought ${offer.item.name}`) }
      set({ characters: upsert(characters, next), shops: result.merchant ? upsert(shops, result.merchant) : shops })
      persist(() => db.transaction('rw', db.characters, db.shops, async () => {
        await db.characters.put(next)
        if (result.merchant) await db.shops.put(result.merchant)
      }))
      return { ...result, player: next.playerData }
    },
    sellItem(id, price) {
      const { characters, activeId, customItems } = get()
      const character = characters.find((entry) => entry.id === activeId)
      const item = catalogItem(customItems, id, get().overrides)
      if (!character || !item) return false
      const playerData = sell(character.playerData, item, get().role === 'dm' ? price : saleValue(item))
      if (!playerData) return false
      edit((current) => ({ ...current, playerData: recordCoinChange(current.playerData, playerData, `Sold ${item.name}`) }))
      return true
    },
    saveLootTable(table) {
      set({ lootTables: upsert(get().lootTables, table) })
      persist(() => db.lootTables.put(table))
    },
    deleteLootTable(id) {
      set({ lootTables: get().lootTables.filter((table) => table.id !== id) })
      persist(() => db.lootTables.delete(id))
    },
    assignLoot(reward) {
      const { characters, activeId, customItems, updatePlayer } = get()
      const character = characters.find(({ id }) => id === activeId)
      if (!character) return { ok: false, message: 'Select an active character first.' }
      if (reward.kind === 'item') {
        const item = catalogItem(customItems, reward.itemId, get().overrides)
        if (!item) return { ok: false, message: 'This item is no longer in the compendium.' }
        get().addItem(reward.itemId)
        return { ok: true, message: `Added ${item.name} to ${character.playerData.name}.` }
      }
      const coins = evaluateCurrency(reward.text)
      if (coins) {
        const next = character.playerData.currency[coins.unit] + coins.amount
        if (!Number.isSafeInteger(next)) return { ok: false, message: 'Coin balance is too large.' }
        updatePlayer(({ currency }) => ({ currency: { ...currency, [coins.unit]: next } }), 'Loot Table Roll')
        return { ok: true, message: `Added ${coins.amount} ${coins.unit.toUpperCase()} to ${character.playerData.name}.` }
      }
      updatePlayer(({ inventory }) => {
        const entry = inventory.find(({ label }) => label === reward.text)
        return { inventory: entry ? changeInventory(inventory, entry.id, 1) : [...inventory, { id: `loot-text:${crypto.randomUUID()}`, quantity: 1, label: reward.text }] }
      })
      return { ok: true, message: `Added ${reward.text} to ${character.playerData.name}.` }
    },
    saveCampaign(scope, campaign) {
      if (scope === 'dm' && get().role !== 'dm') return
      const key = scope === 'dm' ? 'dmCampaignNotes' : 'playerCampaignNotes'
      set({ [key]: upsert(get()[key], campaign) })
      persist(() => db[key].put(campaign))
    },
    deleteCampaign(scope, id) {
      if (scope === 'dm' && get().role !== 'dm') return
      const key = scope === 'dm' ? 'dmCampaignNotes' : 'playerCampaignNotes'
      set({ [key]: get()[key].filter((campaign) => campaign.id !== id) })
      persist(() => db[key].delete(id))
    },
    appendSession(campaignId, noteId, markdown) {
      if (get().role !== 'dm') return false
      const campaign = get().dmCampaignNotes.find(({ id }) => id === campaignId)
      if (!campaign?.notes.some(({ id, kind }) => id === noteId && kind === 'Sessions')) return false
      get().saveCampaign('dm', { ...campaign, notes: campaign.notes.map((note) => note.id === noteId
        ? { ...note, markdown: note.markdown.trimEnd() ? `${note.markdown.trimEnd()}\n\n${markdown}` : markdown }
        : note) })
      return true
    },
    saveMonster(monster) {
      if (get().role !== 'dm') return
      set({ customMonsters: upsert(get().customMonsters, monster) })
      persist(() => db.customMonsters.put(monster))
    },
    savePreset(preset) {
      if (get().role !== 'dm') return
      set({ encounterPresets: upsert(get().encounterPresets, preset) })
      persist(() => db.encounterPresets.put(preset))
    },
    deletePreset(id) {
      if (get().role !== 'dm') return
      set({ encounterPresets: get().encounterPresets.filter((preset) => preset.id !== id) })
      persist(() => db.encounterPresets.delete(id))
    },
    loadPreset(id) {
      const { role, encounterPresets, customMonsters, overrides } = get()
      if (role !== 'dm') return
      const preset = encounterPresets.find((entry) => entry.id === id)
      if (preset) get().updateEncounter(() => encounterFromPreset(preset, customMonsters, overrides))
    },
    updateEncounter(update) {
      if (get().role !== 'dm') return
      const encounter = update(get().encounter)
      set({ encounter })
      persist(() => db.encounters.put(encounter))
    },
    updateCombatHp(id, hp) {
      if (get().role !== 'dm') return
      const { encounter, characters } = get()
      const actor = encounter.combatants.find((actor) => actor.id === id)
      if (!actor) return
      const next = { ...encounter, combatants: upsert(encounter.combatants, { ...actor, hp }) }
      const link = actor.source === 'character' && characters.find(({ id }) => id === actor.refId)
      if (!link) { get().updateEncounter(() => next); return }
      const character = { ...link, playerData: { ...link.playerData, hp: { ...link.playerData.hp, current: hp } } }
      set({ encounter: next, characters: upsert(characters, character) })
      persist(() => db.transaction('rw', db.encounters, db.characters, async () => {
        await db.encounters.put(next)
        await db.characters.put(character)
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
    navigate(screen) { set({ screen: allowedScreen(get().role, screen) }) },
    toggleSidebar() { set({ collapsed: !get().collapsed }) },
    toggleDice() { set({ diceOpen: !get().diceOpen }) },
  }
})
