import Dexie, { type Table } from 'dexie'
import { emptyCurrency, type Ability, type Currency, type InventoryEntry, type Skill } from './rules'
import type { Roll } from './dice'
import type { CustomItem, CustomSpell } from './custom'
import type { Merchant } from './shop'
import type { Campaign } from './campaign'
import type { CustomMonster, Encounter, EncounterPreset } from './combat'
import { starterLootTables, type LootTable } from './loot'
import { defaultDmPin, defaultSettings, hashPin, type Role, type Settings } from './role'
import { defaultSheet, syncHitDice, type SheetDetails } from './sheet'
import type { SrdOverride } from './srdOverrides'
import type { CoinTransaction } from './coinLedger'

export type PlayerData = {
  name: string
  ancestry: string
  className: string
  level: number
  stats: Record<Ability, number>
  skills: Partial<Record<Skill, boolean>>
  saves: Partial<Record<Ability, boolean>>
  hp: { current: number; max: number; temp: number }
  deathSaves: { successes: number; failures: number }
  spellbook: string[]
  currency: Currency
  coinLedger: CoinTransaction[]
  inventory: InventoryEntry[]
  equipped: { armor: string | null; shield: string | null }
  bio: string
  conditions: string[]
  sheet: SheetDetails
}

export type Character = {
  id: string
  playerData: PlayerData
  dmNotes: { text: string }
}

export function newCharacter(name: string): Character {
  return {
    id: crypto.randomUUID(),
    playerData: {
      name, ancestry: '', className: '', level: 1,
      stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      skills: {}, saves: {}, hp: { current: 10, max: 10, temp: 0 },
      deathSaves: { successes: 0, failures: 0 }, spellbook: [],
      currency: { ...emptyCurrency }, coinLedger: [], inventory: [], equipped: { armor: null, shield: null }, bio: '', conditions: [], sheet: defaultSheet(),
    },
    dmNotes: { text: '' },
  }
}

class LedgerDB extends Dexie {
  characters!: Table<Character, string>
  rolls!: Table<Roll & { id?: number }, number>
  preferences!: Table<{ key: string; value: string | null }, string>
  customItems!: Table<CustomItem, string>
  customSpells!: Table<CustomSpell, string>
  shops!: Table<Merchant, string>
  lootTables!: Table<LootTable, string>
  playerCampaignNotes!: Table<Campaign, string>
  dmCampaignNotes!: Table<Campaign, string>
  customMonsters!: Table<CustomMonster, string>
  encounters!: Table<Encounter, 'active'>
  encounterPresets!: Table<EncounterPreset, string>
  settings!: Table<Settings, 'local'>
  srdOverrides!: Table<SrdOverride, string>

  constructor() {
    super('ember-ledger')
    this.version(1).stores({ characters: 'id', rolls: '++id', preferences: 'key' })
    this.version(2).stores({ customItems: 'id', customSpells: 'id', shops: 'id' }).upgrade((transaction) =>
      transaction.table<Character>('characters').toCollection().modify((character) => {
        character.playerData.conditions ??= []
      }),
    )
    this.version(3).stores({ lootTables: 'id', campaigns: 'id', customMonsters: 'id', encounters: 'id' })
    this.version(4).stores({ settings: 'id', srdOverrides: 'id, index' }).upgrade((transaction) =>
      transaction.table<Character>('characters').toCollection().modify(({ playerData }) => {
        playerData.sheet ??= defaultSheet(playerData.level)
      }),
    )
    this.version(5).stores({ campaigns: null, playerCampaignNotes: 'id', dmCampaignNotes: 'id', encounterPresets: 'id' }).upgrade(async (transaction) => {
      const campaigns = await transaction.table<Campaign>('campaigns').toArray()
      await transaction.table<Campaign>('dmCampaignNotes').bulkAdd(campaigns)
      await transaction.table<Character>('characters').toCollection().modify(({ playerData }) => { playerData.coinLedger ??= [] })
      const table = transaction.table<Partial<Settings> & { startupRole?: Role }>('settings')
      const legacy = await table.get('local')
      const pinHash = legacy?.pinHash ?? await Dexie.waitFor(hashPin(defaultDmPin))
      await table.put({ ...defaultSettings, defaultRole: legacy?.defaultRole ?? legacy?.startupRole ?? 'player', animationMs: legacy?.animationMs ?? 800, pinHash })
    })
    this.version(6).stores({}).upgrade((transaction) =>
      transaction.table<Character>('characters').toCollection().modify(({ playerData }) => {
        if (playerData.sheet.hitDice.max !== playerData.level) playerData.sheet = syncHitDice(playerData.sheet, playerData.level)
      }),
    )
  }
}

export const db = new LedgerDB()

export async function seedSettings() {
  if (await db.settings.get('local')) return
  const pinHash = await hashPin(defaultDmPin)
  await db.transaction('rw', db.settings, async () => {
    if (!(await db.settings.get('local'))) await db.settings.add({ ...defaultSettings, pinHash })
  })
}

export async function seedStarterLoot() {
  await db.transaction('rw', db.lootTables, db.preferences, async () => {
    if (await db.preferences.get('starterLootSeeded')) return
    if (!(await db.lootTables.count())) await db.lootTables.bulkAdd(starterLootTables)
    await db.preferences.put({ key: 'starterLootSeeded', value: 'true' })
  })
}
