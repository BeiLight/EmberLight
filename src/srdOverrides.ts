import { z } from 'zod'
import { conditions, equipment, monsters, spells } from './srd'

const base = { equipment, spells, monsters, conditions }
export type SrdGroup = keyof typeof base
const byIndex = new Set<string>(Object.entries(base).flatMap(([group, entries]) => entries.map(({ index }) => `${group}:${index}`)))
const name = z.string().trim().min(1).max(200)
const paragraphs = z.array(z.string().max(100000)).max(100)
const amount = z.int().min(0).max(999999)
const identity = { index: z.string(), id: z.string() }
const common = { name }
export const overrideSchema = z.discriminatedUnion('group', [
  z.object({ ...identity, group: z.literal('equipment'), patch: z.object({
    ...common, desc: paragraphs, weight: z.number().min(0).max(999999), cost: z.object({ quantity: amount, unit: z.enum(['CP', 'SP', 'EP', 'GP', 'PP']) }),
    armor_class: z.object({ base: amount.max(99), dex_bonus: z.boolean(), max_bonus: amount.max(30).nullable() }),
    damage: z.object({ damage_dice: z.string().regex(/^\d+d\d+(?:[+-]\d+)?$/i), damage_type: z.object({ name, index: z.string() }) }),
  }).partial() }),
  z.object({ ...identity, group: z.literal('spells'), patch: z.object({
    ...common, desc: paragraphs, higher_level: paragraphs, level: amount.max(9), casting_time: name, duration: name, range: name,
    concentration: z.boolean(), ritual: z.boolean(), material: z.string(), components: z.array(z.enum(['V', 'S', 'M'])),
  }).partial() }),
  z.object({ ...identity, group: z.literal('monsters'), patch: z.object({
    ...common, hit_points: amount.min(1), hit_points_roll: name, armor_class: z.array(z.object({ type: name, value: amount.max(99) })).min(1),
    strength: amount.min(1).max(30), dexterity: amount.min(1).max(30), constitution: amount.min(1).max(30), intelligence: amount.min(1).max(30), wisdom: amount.min(1).max(30), charisma: amount.min(1).max(30),
    challenge_rating: z.number().min(0).max(30), languages: z.string(),
    actions: z.array(z.object({ name, desc: z.string().max(100000) })),
    special_abilities: z.array(z.object({ name, desc: z.string().max(100000) })),
  }).partial() }),
  z.object({ ...identity, group: z.literal('conditions'), patch: z.object({ ...common, desc: paragraphs }).partial() }),
]).refine(({ id, index, group }) => id === `${group}:${index}` && byIndex.has(id), 'Unknown SRD group/index.')
export type SrdOverride = z.infer<typeof overrideSchema>
export type SrdOverrides = ReadonlyMap<string, SrdOverride>
export const overrideId = (group: SrdGroup, index: string) => `${group}:${index}`
export const overrideMap = (overrides: SrdOverride[]): SrdOverrides => new Map(overrides.map((entry) => [entry.id, entry]))
export function effectiveEntry<T extends { index: string }>(group: SrdGroup, entry: T, overrides: SrdOverrides): T {
  const override = overrides.get(overrideId(group, entry.index))
  return override ? { ...entry, ...override.patch } : entry
}
