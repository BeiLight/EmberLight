import Dexie, { type Table } from 'dexie'
import { emptyCurrency, type Ability, type Currency, type InventoryEntry, type Skill } from './rules'
import type { Roll } from './dice'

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
  inventory: InventoryEntry[]
  equipped: { armor: string | null; shield: string | null }
  bio: string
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
      currency: { ...emptyCurrency }, inventory: [], equipped: { armor: null, shield: null }, bio: '',
    },
    dmNotes: { text: '' },
  }
}

class LedgerDB extends Dexie {
  characters!: Table<Character, string>
  rolls!: Table<Roll & { id?: number }, number>
  preferences!: Table<{ key: string; value: string | null }, string>

  constructor() {
    super('ember-ledger')
    this.version(1).stores({ characters: 'id', rolls: '++id', preferences: 'key' })
  }
}

export const db = new LedgerDB()
