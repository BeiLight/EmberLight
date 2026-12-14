import { expect, it } from 'vitest'
import { categories, categoryOf, conditions, equipment, equipmentById, equipmentCategories, equipmentDescription, itemWeight, monsters, spells, weaponProperties } from './srd'

it.each([
  ['equipment', equipment, 237],
  ['spells', spells, 319],
  ['monsters', monsters, 334],
  ['conditions', conditions, 15],
] as const)('bundles all %s from the pinned upstream revision', (_name, entries, expected) => {
  expect(entries).toHaveLength(expected)
  expect(new Set(entries.map(({ index }) => index)).size).toBe(expected)
})

it('resolves equipment pack contents, categories, descriptions, and weapon properties', () => {
  expect(equipmentCategories).toHaveLength(39)
  expect(weaponProperties.size).toBe(11)
  for (const item of equipment) {
    expect(categories).toContain(categoryOf(item))
    expect(equipmentDescription(item).join(' ').length).toBeGreaterThan(0)
    expect(item.cost.unit).toMatch(/^(cp|sp|ep|gp|pp)$/)
    for (const { item: ref } of item.contents ?? []) expect(equipmentById.has(ref.index)).toBe(true)
    for (const property of item.properties ?? []) expect(weaponProperties.has(property.index)).toBe(true)
  }
  expect(itemWeight(equipmentById.get('explorers-pack')!)).toBeGreaterThan(0)
})
