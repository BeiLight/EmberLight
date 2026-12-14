import { z } from 'zod'
import { coinAmount, recordId, text, unique } from './custom'
import { conditions, monsters } from './srd'

const sourceSchema = z.enum(['character', 'srd', 'custom'])
export const customMonsterSchema = z.object({
  id: recordId, name: text, type: text, ac: coinAmount.max(99), hp: z.int().min(1).max(999999),
  dexterity: z.int().min(1).max(30), cr: z.number().min(0).max(30), notes: z.string(),
})
export type CustomMonster = z.infer<typeof customMonsterSchema>
export type MonsterRef = { source: 'srd' | 'custom'; id: string }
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
