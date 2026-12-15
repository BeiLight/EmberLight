import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { expect, it } from 'vitest'
import type { Campaign } from './campaign'
import { encounterFromPreset, presetMonsters } from './combat'
import { db, newCharacter } from './db'
import { allowedScreen, startup, verifyPin, visibleCampaigns } from './role'
import { overrideMap } from './srdOverrides'
import { useLedger } from './store'
import { applyPacket, exportCharacter, exportHandout, readPacket } from './transfer'

const dmCampaign: Campaign = { id: 'coast', name: 'The Coast', notes: [
  { id: 'letter', kind: 'Quests', title: 'The Letter', markdown: 'Find the tower.\n:::secret\nTrap DC 20.\n:::\nBring the key.\n:::dm\nPrivate ending.' },
] }
const playerCampaign: Campaign = { ...dmCampaign, notes: [{ id: 'local', kind: 'Sessions', title: 'Recap', markdown: 'The party landed.' }] }

it('moves a v4 campaign into the DM notebook and seeds a hashed 1211 when settings are absent', async () => {
  const legacy = new Dexie('ember-ledger')
  legacy.version(4).stores({
    characters: 'id', rolls: '++id', preferences: 'key', customItems: 'id', customSpells: 'id', shops: 'id',
    lootTables: 'id', campaigns: 'id', customMonsters: 'id', encounters: 'id', settings: 'id', srdOverrides: 'id, index',
  })
  await legacy.table('campaigns').put(dmCampaign)
  const original = newCharacter('Legacy Rowan')
  const { coinLedger: _ignored, ...playerData } = original.playerData
  playerData.level = 5
  await legacy.table('characters').put({ ...original, playerData })
  legacy.close()

  await useLedger.getState().load()
  const state = useLedger.getState()
  expect(state.role).toBe('player')
  expect(allowedScreen(state.role, 'notebook')).toBe('character')
  expect(allowedScreen(state.role, 'playerNotebook')).toBe('playerNotebook')
  expect(await db.dmCampaignNotes.get(dmCampaign.id)).toEqual(dmCampaign)
  expect(visibleCampaigns('player', 'dm', state)).toEqual([])
  expect(visibleCampaigns('dm', 'dm', state)).toEqual([dmCampaign])
  expect(await db.playerCampaignNotes.count()).toBe(0)
  expect((await db.characters.get(original.id))?.playerData.coinLedger).toEqual([])
  expect((await db.characters.get(original.id))?.playerData.sheet.hitDice).toEqual({ sides: 8, max: 5, remaining: 1 })
  const settings = (await db.settings.get('local'))!
  expect(startup(settings)).toEqual({ role: 'player', unlockPending: false })
  expect(settings.pinHash).toMatch(/^[a-f0-9]{32}:[a-f0-9]{64}$/)
  expect(await verifyPin('1211', settings.pinHash)).toBe(true)
  state.requestRole('dm')
  expect(await state.unlockDm('1111')).toBe(false)
  expect(await state.unlockDm('1211')).toBe(true)
})

it('imports sanitized handouts and merges player notes by ID without modifying DM records', async () => {
  const rowan = newCharacter('Rowan')
  rowan.dmNotes.text = 'Local DM secret'
  await db.characters.put(rowan)
  await db.playerCampaignNotes.put(playerCampaign)
  await db.dmCampaignNotes.put(dmCampaign)
  const handout = exportHandout(dmCampaign, dmCampaign.notes[0], true, 'dm')
  expect(JSON.stringify(handout)).not.toMatch(/Trap DC|Private ending/)
  expect(JSON.stringify(exportHandout(dmCampaign, dmCampaign.notes[0], false, 'dm'))).toContain('Trap DC')
  expect(() => exportHandout(dmCampaign, dmCampaign.notes[0], true, 'player')).toThrow()
  await applyPacket(readPacket(handout) as typeof handout & { kind: 'handout' }, 'player')
  const updated = { ...playerCampaign, notes: [{ ...playerCampaign.notes[0], markdown: 'Updated recap.' }] }
  const character = exportCharacter(rowan, [], [], [updated])
  expect(JSON.stringify(character)).not.toMatch(/Local DM secret|Trap DC|dmCampaignNotes/)
  if (character.kind !== 'character') throw new Error('Expected a character packet.')
  await applyPacket(character, 'player')
  expect((await db.playerCampaignNotes.get(playerCampaign.id))?.notes.map(({ markdown }) => markdown)).toEqual(['Updated recap.', 'Find the tower.\nBring the key.'])
  expect(await db.dmCampaignNotes.get(dmCampaign.id)).toEqual(dmCampaign)
  expect((await db.characters.get(rowan.id))?.dmNotes.text).toBe('Local DM secret')
})

it('records timestamped purchase, sale, loot, override edit, and manual deltas without touching other coins', async () => {
  const state = useLedger.getState()
  state.createCharacter('Trader')
  state.updatePlayer(({ currency }) => ({ currency: { ...currency, gp: 15, sp: 7 } }))
  expect(state.buyItem('longsword').kind).toBe('purchased')
  expect(state.buyItem('longsword').kind).toBe('blocked')
  expect(state.buyItem('longsword', undefined, true).kind).toBe('purchased')
  state.updatePlayer(({ currency }) => ({ currency: { ...currency, sp: 5 } }), 'DM Override')
  expect(state.sellItem('longsword', 7)).toBe(true)
  expect(state.assignLoot({ kind: 'text', text: '25 GP' }).ok).toBe(true)
  state.updatePlayer(({ currency }) => ({ currency }))
  await state.flush()
  const saved = (await db.characters.get(useLedger.getState().activeId!))!.playerData
  expect(saved.currency).toMatchObject({ gp: 32, sp: 5 })
  expect(saved.coinLedger.map(({ unit, amount, reason }) => ({ unit, amount, reason }))).toEqual([
    { unit: 'sp', amount: 7, reason: 'Manual coin edit' }, { unit: 'gp', amount: 15, reason: 'Manual coin edit' },
    { unit: 'gp', amount: -15, reason: 'Bought Longsword' }, { unit: 'sp', amount: -2, reason: 'DM Override' },
    { unit: 'gp', amount: 7, reason: 'Sold Longsword' }, { unit: 'gp', amount: 25, reason: 'Loot Table Roll' },
  ])
  expect(saved.coinLedger.every(({ timestamp }) => Number.isSafeInteger(timestamp) && timestamp > 0)).toBe(true)
})

it('recreates an encounter from SRD and custom monster groups with fresh HP and initiative', () => {
  const preset = { id: 'ambush', name: 'Goblin Ambush', monsters: [
    { source: 'srd' as const, id: 'goblin', count: 2 }, { source: 'custom' as const, id: 'wisp', count: 1 },
  ] }
  const wisp = { id: 'wisp', name: 'Harbor Wisp', hp: 18, dexterity: 18, type: 'undead', ac: 12, cr: 1, notes: '' }
  const encounter = encounterFromPreset(preset, [wisp], overrideMap([]), () => 0.25)
  expect(encounter).toMatchObject({ round: 1, turnId: null, combatants: [
    { name: 'Goblin', hp: 7, initiative: 8, statuses: [] },
    { name: 'Goblin 2', hp: 7, initiative: 8, statuses: [] },
    { name: 'Harbor Wisp', hp: 18, initiative: 10, statuses: [] },
  ] })
  expect(new Set(encounter.combatants.map(({ id }) => id)).size).toBe(3)
  expect(presetMonsters(encounter)).toEqual(preset.monsters)
})
