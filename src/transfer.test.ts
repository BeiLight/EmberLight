import { expect, it } from 'vitest'
import { newCharacter } from './db'
import { exportCharacter, mergePlayerCharacter, playerDiff, readPacket } from './transfer'

it('updates matched player data only and preserves the exact local DM notes object', () => {
  const local = newCharacter('Local')
  local.dmNotes.text = 'Local DM secret'
  const remote = { ...local, dmNotes: { text: 'Do not import' }, playerData: { ...local.playerData, bio: 'Incoming bio', stats: { ...local.playerData.stats, dex: 18 } } }
  const packet = readPacket(remote)
  if (packet.kind !== 'character') throw new Error('Expected character packet')
  const merged = mergePlayerCharacter(packet.data.character, local)
  expect(merged.playerData).toEqual(remote.playerData)
  expect(merged.dmNotes).toBe(local.dmNotes)
  expect(playerDiff(packet.data.character, local).map(({ key }) => key)).toEqual(['stats', 'bio'])
  expect(JSON.stringify(exportCharacter(local, [], []))).not.toContain('Local DM secret')
})

it('assigns an unmatched packet to a chosen existing ID, or creates new with blank notes', () => {
  const original = newCharacter('Original')
  original.dmNotes.text = 'Keep this'
  const incoming = newCharacter('Incoming')
  expect(mergePlayerCharacter(incoming, original)).toEqual({ ...original, playerData: incoming.playerData })
  expect(mergePlayerCharacter(incoming)).toEqual({ ...incoming, dmNotes: { text: '' } })
})

it('rejects invalid currency without partially importing the character', () => {
  const incoming = newCharacter('Invalid')
  incoming.playerData.currency.gp = 1.5
  expect(() => readPacket(incoming)).toThrow('playerData.currency.gp')
})

it('normalizes legacy imported Hit Dice and round-trips the remaining dice without applying a level delta', () => {
  const original = newCharacter('Original')
  original.playerData.level = 7
  const incoming = newCharacter('Incoming')
  incoming.playerData.level = 4
  incoming.playerData.sheet.hitDice = { sides: 10, max: 8, remaining: 6 }
  const packet = readPacket(incoming)
  if (packet.kind !== 'character') throw new Error('Expected character packet')
  const merged = mergePlayerCharacter(packet.data.character, original)
  expect(merged.playerData.level).toBe(4)
  expect(merged.playerData.sheet.hitDice).toEqual({ sides: 10, max: 4, remaining: 4 })
  merged.playerData.sheet.hitDice.remaining = 2
  expect(readPacket(JSON.parse(JSON.stringify(exportCharacter(merged, [], []))))).toMatchObject({
    data: { character: { playerData: { level: 4, sheet: { hitDice: { sides: 10, max: 4, remaining: 2 } } } } },
  })
})
