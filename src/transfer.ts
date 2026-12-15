import { z } from 'zod'
import { campaignSchema, mergeCampaign, stripSecretSections, type Campaign, type CampaignNote } from './campaign'
import { customMonsterSchema, encounterPresetSchema, encounterSchema, monsterById } from './combat'
import { coinAmount, customItemSchema, customSpellSchema, longText, recordId, text, unique, type CustomItem, type CustomSpell } from './custom'
import { db, type Character } from './db'
import { lootTableSchema, type LootTable } from './loot'
import { abilities, denominations, skills } from './rules'
import { merchantSchema } from './shop'
import { conditions, equipmentById, spellById } from './srd'
import { defaultSheet, sheetSchema, syncHitDice } from './sheet'
import { allowsPacket, settingsSchema, type Role } from './role'
import { overrideSchema } from './srdOverrides'
import { coinTransactionSchema } from './coinLedger'

const distinctIds = (entries: { id: string }[]) => unique(entries.map(({ id }) => id))
const itemsSchema = z.array(customItemSchema).refine(distinctIds, 'Duplicate custom item IDs.')
const spellsSchema = z.array(customSpellSchema).refine(distinctIds, 'Duplicate custom spell IDs.')
const content = { customItems: itemsSchema, customSpells: spellsSchema }
const conditionIds = new Set(conditions.map(({ index }) => index))
const playerSchema = z.object({
  name: z.string().max(200), ancestry: z.string().max(200), className: z.string().max(200), level: z.int().min(1).max(20),
  stats: z.record(z.enum(abilities), z.int().min(1).max(30)),
  skills: z.partialRecord(z.enum(Object.keys(skills) as (keyof typeof skills)[]), z.boolean()),
  saves: z.partialRecord(z.enum(abilities), z.boolean()),
  hp: z.object({ current: coinAmount, max: coinAmount, temp: coinAmount }),
  deathSaves: z.object({ successes: coinAmount.max(3), failures: coinAmount.max(3) }),
  spellbook: z.array(recordId).refine(unique), currency: z.record(z.enum(denominations), coinAmount),
  coinLedger: z.array(coinTransactionSchema).default([]),
  inventory: z.array(z.object({ id: recordId, quantity: z.int().min(1), label: longText.optional() })).refine(distinctIds),
  equipped: z.object({ armor: recordId.nullable(), shield: recordId.nullable() }),
  bio: z.string(), conditions: z.array(recordId.refine((id) => conditionIds.has(id))).refine(unique).default([]),
  sheet: sheetSchema.optional(),
}).transform((player) => ({ ...player, sheet: player.sheet ? syncHitDice(player.sheet, player.level) : defaultSheet(player.level) }))
const characterSchema = z.object({ id: recordId, playerData: playerSchema })
const storedCharacterSchema = characterSchema.extend({ dmNotes: z.object({ text: z.string() }) })
const rollSchema = z.object({
  id: z.int().positive(), formula: text, mode: z.enum(['normal', 'advantage', 'disadvantage']),
  rolls: z.array(z.array(z.int().positive()).min(1).max(100)).min(1).max(2),
  kept: z.int().min(0).max(1), bonus: z.int(), total: z.int(), timestamp: coinAmount,
}).refine((roll) => roll.kept < roll.rolls.length)
const preferenceSchema = z.object({ key: recordId, value: z.string().nullable() })
const worldSchema = z.object({ ...content, shops: z.array(merchantSchema).refine(distinctIds), srdOverrides: z.array(overrideSchema).refine(distinctIds) })
const campaignList = z.array(campaignSchema).refine(distinctIds)
const backupSchema = z.object({
  ...content, characters: z.array(storedCharacterSchema).refine(distinctIds), shops: z.array(merchantSchema).refine(distinctIds),
  rolls: z.array(rollSchema).refine((rolls) => unique(rolls.map(({ id }) => id))),
  preferences: z.array(preferenceSchema).refine((preferences) => unique(preferences.map(({ key }) => key))),
  lootTables: z.array(lootTableSchema).refine(distinctIds).optional(),
  campaigns: campaignList.optional(),
  playerCampaignNotes: campaignList.default([]),
  dmCampaignNotes: campaignList.optional(),
  customMonsters: z.array(customMonsterSchema).refine(distinctIds).default([]),
  encounters: z.array(encounterSchema).max(1).default([]),
  encounterPresets: z.array(encounterPresetSchema).refine(distinctIds).default([]),
  srdOverrides: worldSchema.shape.srdOverrides.default([]),
  settings: z.array(settingsSchema).max(1).default([]),
}).transform(({ campaigns, dmCampaignNotes, ...data }) => ({ ...data, dmCampaignNotes: dmCampaignNotes ?? campaigns ?? [] }))
const envelope = { format: z.literal('ember-ledger'), version: z.literal(1) }
const requestSchema = z.object({
  characterId: recordId, characterName: z.string().max(200), note: longText,
  entries: z.array(z.object({ kind: z.enum(['item', 'spell']), id: recordId, name: text, quantity: z.int().min(1) })).min(1),
})
const packetSchema = z.discriminatedUnion('kind', [
  z.object({ ...envelope, kind: z.literal('backup'), data: backupSchema }),
  z.object({ ...envelope, kind: z.literal('character'), data: z.object({ ...content, character: characterSchema, playerCampaignNotes: campaignList.default([]) }) }),
  z.object({ ...envelope, kind: z.literal('player-notebook'), data: z.object({ playerCampaignNotes: campaignList }) }),
  z.object({ ...envelope, kind: z.literal('handout'), data: z.object({ campaign: campaignSchema.refine(({ notes }) => notes.length === 1) }) }),
  z.object({ ...envelope, kind: z.literal('content'), data: z.object(content) }),
  z.object({ ...envelope, kind: z.literal('shop'), data: z.object({ customItems: itemsSchema, shop: merchantSchema }) }),
  z.object({ ...envelope, kind: z.literal('loot'), data: z.object({ customItems: itemsSchema, table: lootTableSchema }) }),
  z.object({ ...envelope, kind: z.literal('world'), data: worldSchema }),
  z.object({ ...envelope, kind: z.literal('request'), data: requestSchema }),
])

export type Packet = z.infer<typeof packetSchema>
export type PacketKind = Packet['kind']
export type PlayerPacket = z.infer<typeof characterSchema>
export type PlayerRequest = z.infer<typeof requestSchema>
type Backup = z.infer<typeof backupSchema>
type Shop = z.infer<typeof merchantSchema>

export function readPacket(input: unknown): Packet {
  if (typeof input === 'object' && input !== null && 'id' in input && 'playerData' in input && !('format' in input)) {
    input = { format: 'ember-ledger', version: 1, kind: 'character', data: { character: input, customItems: [], customSpells: [] } }
  }
  const parsed = packetSchema.safeParse(input)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new Error(`Invalid Ember Ledger JSON (${issue.path.join('.') || 'file'}): ${issue.message}`)
  }
  return parsed.data
}

export function mergePlayerCharacter(incoming: PlayerPacket, local?: Character): Character {
  return local
    ? { ...local, playerData: incoming.playerData }
    : { id: incoming.id, playerData: incoming.playerData, dmNotes: { text: '' } }
}

function normalized(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalized)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, entry]) => [key, normalized(entry)]))
  return value
}

export function playerDiff(incoming: PlayerPacket, local?: Pick<Character, 'playerData'>) {
  return Object.entries(incoming.playerData).flatMap(([key, after]) => {
    const before = local?.playerData[key as keyof Character['playerData']]
    return JSON.stringify(normalized(before)) === JSON.stringify(normalized(after)) ? [] : [{ key, before, after }]
  })
}

const tables = () => [db.characters, db.customItems, db.customSpells, db.shops, db.rolls, db.preferences, db.lootTables, db.playerCampaignNotes, db.dmCampaignNotes, db.customMonsters, db.encounters, db.encounterPresets, db.srdOverrides, db.settings]

export async function exportBackup(role: Role): Promise<Packet> {
  if (!allowsPacket(role, 'backup', 'export')) throw new Error('Full backups require DM Mode.')
  const data = await db.transaction('r', tables(), async () => {
    const [characters, customItems, customSpells, shops, rolls, preferences, lootTables, playerCampaignNotes, dmCampaignNotes, customMonsters, encounters, srdOverrides, settings, encounterPresets] = await Promise.all([
      db.characters.toArray(), db.customItems.toArray(), db.customSpells.toArray(), db.shops.toArray(), db.rolls.toArray(), db.preferences.toArray(),
      db.lootTables.toArray(), db.playerCampaignNotes.toArray(), db.dmCampaignNotes.toArray(), db.customMonsters.toArray(), db.encounters.toArray(),
      db.srdOverrides.toArray(), db.settings.toArray(), db.encounterPresets.toArray(),
    ])
    return { characters, customItems, customSpells, shops, rolls: rolls.map((roll) => ({ ...roll, id: roll.id! })), preferences, lootTables, playerCampaignNotes, dmCampaignNotes, customMonsters, encounters, encounterPresets, srdOverrides, settings }
  })
  return { format: 'ember-ledger', version: 1, kind: 'backup', data }
}

export function exportCharacter(character: Pick<Character, 'id' | 'playerData'>, customItems: CustomItem[], customSpells: CustomSpell[], playerCampaignNotes: Campaign[] = []): Packet {
  const { id, playerData } = character
  return { format: 'ember-ledger', version: 1, kind: 'character', data: {
    character: { id, playerData }, playerCampaignNotes,
    customItems: customItems.filter((entry) => playerData.inventory.some((item) => item.id === entry.id)),
    customSpells: customSpells.filter((entry) => playerData.spellbook.includes(entry.id)),
  } }
}

export function exportHandout(campaign: Campaign, note: CampaignNote, strip: boolean, role: Role): Packet {
  if (!allowsPacket(role, 'handout', 'export')) throw new Error('Handout export requires DM Mode.')
  const markdown = strip ? stripSecretSections(note.markdown) : note.markdown
  return { format: 'ember-ledger', version: 1, kind: 'handout', data: {
    campaign: { id: campaign.id, name: campaign.name, notes: [{ id: note.id, kind: note.kind, title: note.title, markdown }] },
  } }
}

export function downloadPacket(packet: Packet) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(packet, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `ember-ledger-${packet.kind}.json`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function exportWorld(role: Role): Promise<Packet> {
  if (!allowsPacket(role, 'world', 'export')) throw new Error('World Pack export requires DM Mode.')
  return db.transaction('r', [db.customItems, db.customSpells, db.shops, db.srdOverrides], async () => {
    const [customItems, customSpells, shops, srdOverrides] = await Promise.all([db.customItems.toArray(), db.customSpells.toArray(), db.shops.toArray(), db.srdOverrides.toArray()])
    return { format: 'ember-ledger', version: 1, kind: 'world', data: { customItems, customSpells, shops, srdOverrides } }
  })
}

export function exportShop(shop: Shop, customItems: CustomItem[]): Packet {
  const ids = new Set([...shop.items, ...shop.taggedQuantities].map(({ id }) => id))
  return { format: 'ember-ledger', version: 1, kind: 'shop', data: {
    shop, customItems: customItems.filter(({ id, tags }) => ids.has(id) || tags.some((tag) => shop.tags.includes(tag))),
  } }
}

export function exportLoot(table: LootTable, customItems: CustomItem[]): Packet {
  const ids = new Set(table.rows.flatMap(({ reward }) => reward.kind === 'item' ? [reward.itemId] : []))
  return { format: 'ember-ledger', version: 1, kind: 'loot', data: { table, customItems: customItems.filter(({ id }) => ids.has(id)) } }
}

function assertLootReferences(lootTables: LootTable[], customItems: CustomItem[]) {
  const ids = new Set(customItems.map(({ id }) => id))
  for (const table of lootTables) {
    for (const { reward } of table.rows) {
      if (reward.kind === 'item' && !equipmentById.has(reward.itemId) && !ids.has(reward.itemId)) throw new Error(`Missing loot item: ${reward.itemId}`)
    }
  }
}

function assertReferences(characters: PlayerPacket[], shops: Shop[], customItems: CustomItem[], customSpells: CustomSpell[]) {
  const items = new Set(customItems.map(({ id }) => id))
  const spells = new Set(customSpells.map(({ id }) => id))
  for (const { playerData } of characters) {
    for (const { id, label } of playerData.inventory) if (!equipmentById.has(id) && !items.has(id) && !(id.startsWith('loot-text:') && label?.trim())) throw new Error(`Missing inventory item: ${id}`)
    for (const id of playerData.spellbook) if (!spellById.has(id) && !spells.has(id)) throw new Error(`Missing spellbook spell: ${id}`)
    for (const id of [...Object.values(playerData.equipped), ...playerData.sheet.weapons]) {
      if (id !== null && !playerData.inventory.some((item) => item.id === id)) throw new Error(`Equipped item is not in inventory: ${id}`)
    }
  }
  for (const shop of shops) {
    for (const { id } of [...shop.items, ...shop.taggedQuantities]) {
      if (!equipmentById.has(id) && !items.has(id)) throw new Error(`Missing shop stock item: ${id}`)
    }
  }
}

async function restore(data: Backup) {
  assertReferences(data.characters, data.shops, data.customItems, data.customSpells)
  assertLootReferences(data.lootTables ?? [], data.customItems)
  const characters = new Set(data.characters.map(({ id }) => id))
  const custom = new Set(data.customMonsters.map(({ id }) => id))
  for (const { monsters } of data.encounterPresets) {
    for (const { source, id } of monsters) {
      if (!(source === 'custom' ? custom : monsterById).has(id)) throw new Error(`Missing preset monster: ${id}`)
    }
  }
  for (const { combatants } of data.encounters) {
    for (const { source, refId } of combatants) {
      if (!(source === 'character' ? characters : source === 'custom' ? custom : monsterById).has(refId)) throw new Error(`Missing combatant reference: ${refId}`)
    }
  }
  await Promise.all(tables().map((table) => table.clear()))
  await Promise.all([
    db.characters.bulkAdd(data.characters), db.customItems.bulkAdd(data.customItems), db.customSpells.bulkAdd(data.customSpells),
    db.shops.bulkAdd(data.shops), db.rolls.bulkAdd(data.rolls), db.preferences.bulkAdd(data.preferences),
    db.lootTables.bulkAdd(data.lootTables ?? []), db.playerCampaignNotes.bulkAdd(data.playerCampaignNotes), db.dmCampaignNotes.bulkAdd(data.dmCampaignNotes),
    db.customMonsters.bulkAdd(data.customMonsters), db.encounters.bulkAdd(data.encounters), db.encounterPresets.bulkAdd(data.encounterPresets),
    db.srdOverrides.bulkAdd(data.srdOverrides), db.settings.bulkAdd(data.settings),
  ])
  if (data.lootTables) await db.preferences.put({ key: 'starterLootSeeded', value: 'true' })
}

async function mergePlayerCampaigns(campaigns: Campaign[]) {
  for (const campaign of campaigns) {
    await db.playerCampaignNotes.put(mergeCampaign(await db.playerCampaignNotes.get(campaign.id), campaign))
  }
}

export async function applyPacket(packet: Exclude<Packet, { kind: 'request' }>, role: Role, targetId?: string) {
  if (!allowsPacket(role, packet.kind, 'import')) throw new Error('This import requires DM Mode.')
  await db.transaction('rw', tables(), async () => {
    if (packet.kind === 'backup') { await restore(packet.data); return }
    if (packet.kind === 'handout' || packet.kind === 'player-notebook') {
      await mergePlayerCampaigns(packet.kind === 'handout' ? [packet.data.campaign] : packet.data.playerCampaignNotes)
      return
    }
    if (packet.kind === 'content') {
      await db.customItems.bulkPut(packet.data.customItems)
      await db.customSpells.bulkPut(packet.data.customSpells)
      return
    }
    if (packet.kind === 'world') {
      const { customItems, customSpells, shops, srdOverrides } = packet.data
      assertReferences([], shops, [...await db.customItems.toArray(), ...customItems], [])
      await db.customItems.bulkPut(customItems)
      await db.customSpells.bulkPut(customSpells)
      await db.shops.bulkPut(shops)
      await db.srdOverrides.bulkPut(srdOverrides)
      return
    }
    const existingItems = await db.customItems.toArray()
    const addItems = packet.data.customItems.filter((entry) => !existingItems.some(({ id }) => id === entry.id))
    if (packet.kind === 'loot') {
      assertLootReferences([packet.data.table], [...existingItems, ...addItems])
      await db.customItems.bulkAdd(addItems)
      await db.lootTables.put(packet.data.table)
      return
    }
    if (packet.kind === 'shop') {
      assertReferences([], [packet.data.shop], [...existingItems, ...addItems], [])
      await db.customItems.bulkAdd(addItems)
      await db.shops.put(packet.data.shop)
      return
    }
    const { character, customSpells } = packet.data
    const matched = await db.characters.get(character.id)
    const local = matched ?? (targetId ? await db.characters.get(targetId) : undefined)
    if (targetId && !local) throw new Error('The selected local character no longer exists.')
    const existingSpells = await db.customSpells.toArray()
    const addSpells = customSpells.filter((entry) => !existingSpells.some(({ id }) => id === entry.id))
    assertReferences([character], [], [...existingItems, ...addItems], [...existingSpells, ...addSpells])
    const next = mergePlayerCharacter(character, local)
    await db.customItems.bulkAdd(addItems)
    await db.customSpells.bulkAdd(addSpells)
    await db.characters.put(next)
    await mergePlayerCampaigns(packet.data.playerCampaignNotes)
    await db.preferences.put({ key: 'activeCharacter', value: next.id })
  })
}
