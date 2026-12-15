import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { db, newCharacter } from './db'
import { allowedScreen, allowsPacket, compendiumGroups, hashPin, publicInitiative, validPin, verifyPin, visibleCharacter } from './role'
import { buildEditable, defaultSheet, effectiveAC, finishRest, levelFromInput, quickAttack, spendHitDie, syncHitDice, toggleEquipment } from './sheet'
import { equipmentById } from './srd'
import { effectiveEntry, overrideMap, overrideSchema } from './srdOverrides'
import { useLedger } from './store'

it('requires a numeric four-digit PIN; salts and verifies it without storing the digits', async () => {
  expect(validPin('0123')).toBe(true)
  expect(['123', '12345', '12a3', ' 1234'].every((pin) => !validPin(pin))).toBe(true)
  const first = await hashPin('0123')
  expect(first).not.toBe('0123')
  expect(await hashPin('0123')).not.toBe(first)
  expect(await verifyPin('0123', first)).toBe(true)
  expect(await verifyPin('0124', first)).toBe(false)
})

it('filters player navigation, notes, compendium monsters and private encounter data', () => {
  const rowan = newCharacter('Rowan')
  const combatant = { id: 'g1', name: 'Goblin', source: 'srd' as const, refId: 'goblin', initiative: 14, hp: 5, maxHp: 7, ac: 15, statBlock: 'secret', statuses: [{ conditionId: 'prone', rounds: 1 }] }
  expect(allowedScreen('player', 'loot')).toBe('character')
  expect(allowedScreen('player', 'notebook')).toBe('character')
  expect(allowedScreen('player', 'creator')).toBe('character')
  expect(allowedScreen('player', 'monster')).toBe('character')
  expect(allowedScreen('player', 'combat')).toBe('combat')
  expect(allowedScreen('dm', 'monster')).toBe('monster')
  expect(visibleCharacter(rowan, 'player')).not.toHaveProperty('dmNotes')
  expect(visibleCharacter(rowan, 'dm')).toHaveProperty('dmNotes')
  expect(compendiumGroups([{ id: 'monsters' }, { id: 'spells' }], 'player')).toEqual([{ id: 'spells' }])
  expect(publicInitiative({ id: 'active', round: 2, turnId: 'g1', combatants: [combatant] }, [rowan], new Map([['prone', 'Prone']]))).toEqual({
    round: 2, participants: [{ id: 'g1', name: 'Goblin', initiative: 14, current: true, statuses: [{ name: 'Prone', rounds: 1 }] }],
  })
  expect(allowsPacket('player', 'backup', 'export')).toBe(false)
  expect(allowsPacket('player', 'world', 'export')).toBe(false)
  expect(allowsPacket('player', 'world', 'import')).toBe(true)
})

it('locks build fields until Edit and recalculates equipped light, medium, heavy, shield and weapon effects', () => {
  expect(buildEditable('play')).toBe(false)
  expect(buildEditable('edit')).toBe(true)
  const player = newCharacter('Rowan').playerData
  const equipment = (id: string) => equipmentById.get(id)
  player.stats.dex = 18
  player.stats.str = 14
  player.inventory = ['leather-armor', 'scale-mail', 'chain-mail', 'shield', 'rapier', 'longsword', 'shortbow'].map((id) => ({ id, quantity: 1 }))
  expect(effectiveAC(player, equipment)).toBe(14)
  Object.assign(player, toggleEquipment(player, equipment('leather-armor')!, true))
  expect(effectiveAC(player, equipment)).toBe(15)
  Object.assign(player, toggleEquipment(player, equipment('scale-mail')!, true))
  expect(effectiveAC(player, equipment)).toBe(16)
  Object.assign(player, toggleEquipment(player, equipment('chain-mail')!, true))
  expect(effectiveAC(player, equipment)).toBe(16)
  Object.assign(player, toggleEquipment(player, equipment('shield')!, true))
  expect(effectiveAC(player, equipment)).toBe(18)
  Object.assign(player, toggleEquipment(player, equipment('rapier')!, true))
  expect(player.sheet.weapons).toEqual(['rapier'])
  player.sheet.proficientWeapons = ['rapier']
  expect(quickAttack(player, equipment('rapier')!)).toEqual({ attack: 6, damage: '1d8+4 Piercing' })
  expect(quickAttack(player, equipment('longsword')!).attack).toBe(2)
  expect(quickAttack(player, equipment('shortbow')!).attack).toBe(4)
  player.sheet.armorOverride = 20
  expect(effectiveAC(player, equipment)).toBe(20)
})

it.each([
  [3, 3, 4, 4],
  [3, 2, 4, 3],
  [2, 1, 5, 4],
  [4, 4, 3, 3],
  [4, 2, 3, 2],
])('syncs Hit Dice from level %i with %i remaining to level %i with %i remaining', (oldLevel, remaining, newLevel, expected) => {
  const sheet = defaultSheet(oldLevel)
  sheet.hitDice = { sides: 10, max: oldLevel, remaining }
  expect(syncHitDice(sheet, newLevel, oldLevel).hitDice).toEqual({ sides: 10, max: newLevel, remaining: expected })
})

it('uses the final level input against the committed level, ignoring blank edits', () => {
  const committed = 4
  const sheet = defaultSheet(committed)
  sheet.hitDice.remaining = 3
  expect(levelFromInput('', committed)).toBe(committed)
  expect(levelFromInput('0', committed)).toBe(1)
  expect(levelFromInput('21', committed)).toBe(20)
  expect(syncHitDice(sheet, levelFromInput('12', committed), committed).hitDice).toEqual({ sides: 8, max: 12, remaining: 11 })
})

it('spends a hit die with CON, caps healing and recharges only short-rest features', () => {
  const player = newCharacter('Rowan').playerData
  player.hp = { current: 6, max: 10, temp: 0 }
  player.stats.con = 14
  player.sheet.features = ['short', 'long', 'manual'].map((recharge) => ({ id: recharge, name: recharge, description: '', uses: { max: 2, remaining: 0 }, recharge: recharge as 'short' | 'long' | 'manual' }))
  const result = spendHitDie(player, () => 0.75)!
  expect(result).toMatchObject({ roll: 7, con: 2, healed: 4 })
  Object.assign(player, result.changes)
  expect(player.hp.current).toBe(10)
  expect(player.sheet.hitDice.remaining).toBe(0)
  expect(spendHitDie(player)).toBeNull()
  expect(finishRest(player, 'short').sheet?.features.map(({ uses }) => uses?.remaining)).toEqual([2, 0, 0])
})

it('restores HP, half total hit dice rounded down (min one), slots and long-rest uses, and reduces exhaustion', () => {
  const player = newCharacter('Rowan').playerData
  player.hp = { current: 1, max: 25, temp: 3 }
  player.deathSaves = { successes: 2, failures: 1 }
  player.sheet = { ...defaultSheet(5), exhaustion: 3, hitDice: { sides: 8, max: 5, remaining: 0 },
    slots: { 1: { max: 3, remaining: 0 }, 2: { max: 2, remaining: 1 } },
    features: [{ id: 'long', name: 'Magic', description: '', uses: { max: 2, remaining: 0 }, recharge: 'long' }] }
  expect(finishRest(player, 'long')).toMatchObject({ hp: { current: 25, temp: 0 }, deathSaves: { successes: 0, failures: 0 },
    sheet: { exhaustion: 2, hitDice: { remaining: 2 }, slots: { 1: { remaining: 3 }, 2: { remaining: 2 } }, features: [{ uses: { remaining: 2 } }] } })
  player.sheet.hitDice = { sides: 8, max: 1, remaining: 0 }
  expect(finishRest(player, 'long').sheet?.hitDice.remaining).toBe(1)
})

it('merges validated SRD edits without changing bundled defaults, and restores the original when reset', () => {
  const base = equipmentById.get('longsword')!
  const entry = overrideSchema.parse({ id: 'equipment:longsword', index: 'longsword', group: 'equipment', patch: { name: 'Moon Blade', weight: 4 } })
  expect(effectiveEntry('equipment', base, overrideMap([entry]))).toEqual({ ...base, name: 'Moon Blade', weight: 4 })
  expect(base.name).toBe('Longsword')
  expect(effectiveEntry('equipment', base, overrideMap([]))).toBe(base)
})

it('persists animation speed in IndexedDB and reloads it through the store', async () => {
  await useLedger.getState().load()
  useLedger.getState().saveSettings({ animationMs: 0 })
  await useLedger.getState().flush()
  expect((await db.settings.get('local'))?.animationMs).toBe(0)
  db.close()
  await useLedger.getState().load()
  expect(useLedger.getState().settings.animationMs).toBe(0)
})
