import { z } from 'zod'
import { coinAmount, recordId, text, unique } from './custom'
import { conditions, monsters } from './srd'
import { modifier } from './rules'
import { effectiveEntry, type SrdOverrides } from './srdOverrides'

const sourceSchema = z.enum(['character', 'srd', 'custom'])
export const customMonsterSchema = z.object({
  id: recordId, name: text, type: text, ac: coinAmount.max(99), hp: z.int().min(1).max(999999),
  dexterity: z.int().min(1).max(30), cr: z.number().min(0).max(30), notes: z.string(),
})
export type CustomMonster = z.infer<typeof customMonsterSchema>
export type MonsterRef = { source: 'srd' | 'custom'; id: string }
export const encounterPresetSchema = z.object({
  id: recordId, name: text,
  monsters: z.array(z.object({ source: z.enum(['srd', 'custom']), id: recordId, count: z.int().positive() }))
    .min(1).refine((entries) => unique(entries.map(({ source, id }) => `${source}:${id}`)))
    .refine((entries) => entries.reduce((total, { count }) => total + count, 0) <= 1000, 'Use at most 1,000 monsters per preset.'),
})
export type EncounterPreset = z.infer<typeof encounterPresetSchema>
const conditionIds = new Set(conditions.map(({ index }) => index))
const combatantSchema = z.object({
  id: recordId, source: sourceSchema, refId: recordId, name: z.string().max(200),
  initiative: z.int().min(-99).max(99), hp: coinAmount, maxHp: coinAmount,
  statuses: z.array(z.object({ conditionId: recordId.refine((id) => conditionIds.has(id)), rounds: z.int().min(1).max(999) }))
    .refine((entries) => unique(entries.map(({ conditionId }) => conditionId))),
})
export const encounterSchema = z.object({
  id: z.literal('active'), round: z.int().min(1), turnId: recordId.nullable(),
  combatants: z.array(combatantSchema).refine((entries) => unique(entries.map(({ id }) => id))),
}).refine(({ turnId, combatants }) => turnId === null || combatants.some(({ id }) => id === turnId), 'Current turn must reference a combatant.')
export type Combatant = z.infer<typeof combatantSchema>
export type Encounter = z.infer<typeof encounterSchema>
export const emptyEncounter = (): Encounter => ({ id: 'active', round: 1, turnId: null, combatants: [] })

export const initiativeOrder = (combatants: Combatant[]) => [...combatants].sort((a, b) => b.initiative - a.initiative)

export function advanceTurn(encounter: Encounter): Encounter {
  const ordered = initiativeOrder(encounter.combatants)
  if (!ordered.length) return encounter
  const current = ordered.findIndex(({ id }) => id === encounter.turnId)
  if (current < ordered.length - 1) return { ...encounter, turnId: ordered[current + 1].id }
  return {
    ...encounter, round: encounter.round + 1, turnId: ordered[0].id,
    combatants: encounter.combatants.map((actor) => ({
      ...actor, statuses: actor.statuses.flatMap((status) => status.rounds > 1 ? [{ ...status, rounds: status.rounds - 1 }] : []),
    })),
  }
}

export function removeCombatant(encounter: Encounter, id: string): Encounter {
  const following = encounter.turnId === id ? advanceTurn(encounter) : encounter
  const combatants = following.combatants.filter((entry) => entry.id !== id)
  return combatants.length ? { ...following, combatants } : emptyEncounter()
}

export const monsterById = new Map(monsters.map((monster) => [monster.index, monster]))

export const rollInitiative = (dexterity: number, rng = Math.random) => 1 + Math.floor(rng() * 20) + modifier(dexterity)

export function addCombatant(encounter: Encounter, actor: Omit<Combatant, 'id' | 'statuses'>): Encounter {
  const names = new Set(encounter.combatants.map(({ name }) => name))
  let name = actor.name
  for (let n = 2; names.has(name); n++) name = `${actor.name} ${n}`
  return { ...encounter, combatants: [...encounter.combatants, { ...actor, name, id: crypto.randomUUID(), statuses: [] }] }
}

export function monsterCombatant(ref: MonsterRef, customMonsters: CustomMonster[], overrides: SrdOverrides, rng = Math.random): Omit<Combatant, 'id' | 'statuses'> | undefined {
  const creature = ref.source === 'custom' ? customMonsters.find(({ id }) => id === ref.id) : monsterById.get(ref.id)
  if (!creature) return
  const monster = 'index' in creature ? effectiveEntry('monsters', creature, overrides) : creature
  const hp = 'hit_points' in monster ? monster.hit_points : monster.hp
  return { source: ref.source, refId: ref.id, name: monster.name, initiative: rollInitiative(monster.dexterity, rng), hp, maxHp: hp }
}

export function presetMonsters(encounter: Encounter): EncounterPreset['monsters'] {
  const groups = new Map<string, EncounterPreset['monsters'][number]>()
  for (const { source, refId } of encounter.combatants) {
    if (source === 'character') continue
    const key = `${source}:${refId}`
    groups.set(key, { source, id: refId, count: (groups.get(key)?.count ?? 0) + 1 })
  }
  return [...groups.values()]
}

export function encounterFromPreset(preset: EncounterPreset, customMonsters: CustomMonster[], overrides: SrdOverrides, rng = Math.random) {
  let encounter = emptyEncounter()
  for (const group of preset.monsters) {
    for (let n = 0; n < group.count; n++) {
      const actor = monsterCombatant(group, customMonsters, overrides, rng)
      if (!actor) throw new Error(`Preset monster is missing: ${group.id}`)
      encounter = addCombatant(encounter, actor)
    }
  }
  return encounter
}
