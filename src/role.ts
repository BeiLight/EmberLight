import { z } from 'zod'
import { initiativeOrder, type Encounter } from './combat'
import type { Character } from './db'
import type { Campaign, NotebookScope } from './campaign'

export type Role = 'player' | 'dm'
export type Screen = 'character' | 'compendium' | 'creator' | 'shops' | 'transfer' | 'loot' | 'combat' | 'notebook' | 'playerNotebook' | 'monster' | 'settings'
const dmScreens = new Set<Screen>(['creator', 'loot', 'notebook', 'monster'])
export const allowedScreen = (role: Role, screen: Screen): Screen => role === 'player' && dmScreens.has(screen) ? 'character' : screen
export const compendiumGroups = <T extends { id: string }>(groups: readonly T[], role: Role) => groups.filter(({ id }) => role === 'dm' || id !== 'monsters')
export const allowsPacket = (role: Role, kind: string, direction: 'import' | 'export') =>
  role === 'dm' || ['character', 'content', 'request', 'player-notebook'].includes(kind) || (direction === 'import' && ['world', 'handout'].includes(kind))
export const visibleCharacter = (character: Character, role: Role) => role === 'dm' ? character : { id: character.id, playerData: character.playerData }
export type VisibleCharacter = ReturnType<typeof visibleCharacter>
const hiddenCampaigns: Campaign[] = []
export const visibleCampaigns = (role: Role, scope: NotebookScope, notebooks: { playerCampaignNotes: Campaign[]; dmCampaignNotes: Campaign[] }) =>
  scope === 'player' ? notebooks.playerCampaignNotes : role === 'dm' ? notebooks.dmCampaignNotes : hiddenCampaigns

export function publicInitiative(encounter: Encounter, characters: Pick<Character, 'id' | 'playerData'>[], conditions: ReadonlyMap<string, string>) {
  return {
    round: encounter.round,
    participants: initiativeOrder(encounter.combatants).map(({ id, name, initiative, source, refId, statuses }) => ({
      id, name: (source === 'character' ? characters.find((character) => character.id === refId)?.playerData.name : name) || 'Unnamed combatant',
      initiative, current: id === encounter.turnId, statuses: statuses.map(({ conditionId, rounds }) => ({ name: conditions.get(conditionId) ?? conditionId, rounds })),
    })),
  }
}

export const animationPresets = { 0: 'Instant / 0ms', 300: 'Fast / 300ms', 800: 'Normal / 800ms', 1500: 'Dramatic / 1500ms' } as const
const roleSchema = z.enum(['dm', 'player'])
export const settingsSchema = z.object({
  id: z.literal('local'), defaultRole: roleSchema.optional(), startupRole: roleSchema.optional(),
  animationMs: z.union([z.literal(0), z.literal(300), z.literal(800), z.literal(1500)]),
  pinHash: z.string().regex(/^[a-f0-9]{32}:[a-f0-9]{64}$/).nullable(),
}).transform(({ startupRole, defaultRole, ...settings }) => ({ ...settings, defaultRole: defaultRole ?? startupRole ?? 'player' as const }))
export type Settings = z.infer<typeof settingsSchema>
export const defaultSettings: Settings = { id: 'local', defaultRole: 'player', animationMs: 800, pinHash: null }
export const defaultDmPin = '1211'
export const startup = ({ defaultRole, pinHash }: Settings) => ({
  role: pinHash ? 'player' as const : defaultRole,
  unlockPending: defaultRole === 'dm' && !!pinHash,
})
export const validPin = (input: string) => /^\d{4}$/.test(input)
const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
export async function hashPin(pin: string, salt = hex(crypto.getRandomValues(new Uint8Array(16)))) {
  if (!validPin(pin)) throw new Error('Enter exactly four digits.')
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${pin}`))
  return `${salt}:${hex(new Uint8Array(digest))}`
}
export async function verifyPin(pin: string, stored: Settings['pinHash']) {
  return stored === null || (validPin(pin) && await hashPin(pin, stored.split(':')[0]) === stored)
}
