import { useMemo, useState } from 'react'
import Fuse from 'fuse.js'
import { Backpack, BookOpen, ChevronRight, HeartPulse, PackageOpen, Plus, Search, Shield, Sparkles, Swords } from 'lucide-react'
import { compendiumGroups, type VisibleCharacter } from '../role'
import { customEquipment, customSpellEntry } from '../custom'
import { categories, categoryOf, conditions, equipment, equipmentDescription, monsters, spells } from '../srd'
import { useLedger } from '../store'
import { EquipmentDetails } from './EquipmentDetails'
import { signed, modifier } from '../rules'
import { effectiveEntry } from '../srdOverrides'
import { SrdEntryEditor } from './SrdEntryEditor'

const groups = [
  { id: 'equipment', label: 'Equipment', Icon: Backpack },
  { id: 'spells', label: 'Spells', Icon: Sparkles },
  { id: 'monsters', label: 'Monsters', Icon: Swords },
  { id: 'conditions', label: 'Conditions', Icon: HeartPulse },
] as const
type Group = typeof groups[number]['id']
type Entry = (
  | { kind: 'equipment'; item: typeof equipment[number] }
  | { kind: 'spells'; item: typeof spells[number] | ReturnType<typeof customSpellEntry> }
  | { kind: 'monsters'; item: typeof monsters[number] }
  | { kind: 'conditions'; item: typeof conditions[number] }
)
type Listing = Entry & { filter: string; description: string; custom?: true }

function crLabel(cr: number) {
  return ({ 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' } as Record<number, string>)[cr] ?? String(cr)
}

const srdListings: Record<Group, Listing[]> = {
  equipment: equipment.map((item) => ({ kind: 'equipment', item, filter: categoryOf(item), description: equipmentDescription(item).join(' ') }) as const),
  spells: spells.map((item) => ({ kind: 'spells', item, filter: String(item.level), description: item.desc.join(' ') }) as const),
  monsters: monsters.map((item) => ({ kind: 'monsters', item, filter: String(item.challenge_rating), description: `${item.type} ${item.size}` }) as const),
  conditions: conditions.map((item) => ({ kind: 'conditions', item, filter: item.index, description: item.desc.join(' ') }) as const),
}
const createIndex = (entries: Listing[]) => new Fuse(entries, {
  keys: [{ name: 'item.name', weight: 0.85 }, { name: 'description', weight: 0.15 }],
  threshold: 0.33, ignoreLocation: true,
})

const options: Record<Group, [string, string][]> = {
  equipment: categories.map((name) => [name, name]),
  spells: Array.from({ length: 10 }, (_, n) => [String(n), n ? `Level ${n}` : 'Cantrips']),
  monsters: [...new Set(monsters.map(({ challenge_rating }) => challenge_rating))].sort((a, b) => a - b).map((cr) => [String(cr), `CR ${crLabel(cr)}`]),
  conditions: conditions.map(({ index, name }) => [index, name]),
}
const filterNames: Record<Group, string> = { equipment: 'Category', spells: 'Spell level', monsters: 'Challenge rating', conditions: 'Condition' }

function subtitle(entry: Entry) {
  switch (entry.kind) {
    case 'equipment': return categoryOf(entry.item)
    case 'spells': return `${entry.item.level ? `Level ${entry.item.level}` : 'Cantrip'} · ${entry.item.school.name}`
    case 'monsters': return `CR ${crLabel(entry.item.challenge_rating)} · ${entry.item.type}`
    case 'conditions': return 'Condition'
  }
}

function Info({ data }: { data: Record<string, string | number> }) {
  return <dl className="details-stats">{Object.entries(data).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}

function EntryDetails({ entry }: { entry: Entry }) {
  if (entry.kind === 'equipment') return <EquipmentDetails item={entry.item} />
  if (entry.kind === 'conditions') return <div className="details">{entry.item.desc.map((text, i) => <p key={i}>{text}</p>)}</div>
  if (entry.kind === 'spells') {
    const { item } = entry
    return <div className="details">
      <Info data={{ 'Casting time': item.casting_time, Range: item.range, Components: item.components.join(', ') || 'None', Duration: item.duration, Concentration: item.concentration ? 'Yes' : 'No', ...(item.ritual !== undefined && { Ritual: item.ritual ? 'Yes' : 'No' }), ...(item.classes.length > 0 && { Classes: item.classes.map(({ name }) => name).join(', ') }) }} />
      {item.material && <p><strong>Materials:</strong> {item.material}</p>}
      {item.desc.map((text, i) => <p key={i}>{text}</p>)}
      {!!item.higher_level?.length && <div className="detail-list"><h4>At higher levels</h4>{item.higher_level.map((text, i) => <p key={i}>{text}</p>)}</div>}
    </div>
  }
  return <MonsterDetails item={entry.item} />
}

export function MonsterDetails({ item }: { item: typeof monsters[number] }) {
  return <div className="details">
    <Info data={{ Size: item.size, Alignment: item.alignment, 'Armor Class': item.armor_class.map(({ value, type }) => `${value} (${type})`).join(', '), 'Hit points': `${item.hit_points} (${item.hit_points_roll})`, Speed: Object.entries(item.speed).map(([type, speed]) => `${type} ${speed}`).join(', '), XP: item.xp, Languages: item.languages || 'None' }} />
    <Info data={Object.fromEntries((['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'] as const).map((key) => [key.slice(0, 3).toUpperCase(), `${item[key]} (${signed(modifier(item[key]))})`]))} />
    <Info data={Object.fromEntries(Object.entries({
      Senses: Object.entries(item.senses).map(([sense, value]) => `${sense.replaceAll('_', ' ')} ${value}`).join(', '),
      Proficiencies: item.proficiencies.map(({ proficiency, value }) => `${proficiency.name} ${signed(value)}`).join(', '),
      'Damage vulnerabilities': item.damage_vulnerabilities.join(', '), 'Damage resistances': item.damage_resistances.join(', '),
      'Damage immunities': item.damage_immunities.join(', '), 'Condition immunities': item.condition_immunities.map(({ name }) => name).join(', '),
    }).filter(([, value]) => value))} />
    {([
      ['Traits', item.special_abilities], ['Actions', item.actions],
      ['Reactions', item.reactions], ['Legendary actions', item.legendary_actions],
    ] as const).map(([label, entries]) => !!entries?.length && <div className="detail-list" key={label}><h4>{label}</h4>{entries.map(({ name, desc }, index) => <p key={index}><strong>{name}.</strong> {desc}</p>)}</div>)}
  </div>
}

export function Compendium({ active }: { active?: VisibleCharacter }) {
  const { addItem, unpack, toggleSpell, customItems, customSpells, role, overrides } = useLedger()
  const [group, setGroup] = useState<Group>('equipment')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [status, setStatus] = useState('')
  const listings: Record<Group, Listing[]> = useMemo(() => {
    const listings: Record<Group, Listing[]> = { equipment: [], spells: [], monsters: [], conditions: [] }
    for (const { id } of compendiumGroups(groups, role)) {
      listings[id] = srdListings[id].map((entry): Listing => {
        if (entry.kind === 'equipment') { const item = effectiveEntry(entry.kind, entry.item, overrides); return { ...entry, item, description: equipmentDescription(item).join(' ') } }
        if (entry.kind === 'spells') { const item = effectiveEntry(entry.kind, entry.item, overrides); return { ...entry, item, filter: String(item.level), description: item.desc.join(' ') } }
        if (entry.kind === 'monsters') { const item = effectiveEntry(entry.kind, entry.item, overrides); return { ...entry, item, filter: String(item.challenge_rating), description: item.type } }
        const item = effectiveEntry(entry.kind, entry.item, overrides)
        return { ...entry, item, description: item.desc.join(' ') }
      })
    }
    listings.equipment.push(...customItems.map((item): Listing => ({ kind: 'equipment', item: customEquipment(item), filter: item.category, description: item.bio, custom: true })))
    listings.spells.push(...customSpells.map((spell): Listing => ({ kind: 'spells', item: customSpellEntry(spell), filter: String(spell.level), description: spell.description, custom: true })))
    return listings
  }, [customItems, customSpells, role, overrides])
  const index = useMemo(() => createIndex(listings[group]), [listings, group])
  const matches = (query.trim() ? index.search(query.trim()).map(({ item }) => item) : listings[group]).filter((item) => !filter || filter === item.filter)
  const entry = matches.find(({ item }) => item.index === selectedId) ?? matches[0]
  const spellAdded = entry?.kind === 'spells' && active?.playerData.spellbook.includes(entry.item.index)
  const GroupIcon = groups.find(({ id }) => id === group)!.Icon
  const filters = group === 'monsters' ? [...new Set(listings.monsters.map(({ filter }) => Number(filter)))].sort((a, b) => a - b).map((cr) => [String(cr), `CR ${crLabel(cr)}`]) : options[group]

  return <>
    <header className="compendium-hero"><p className="eyebrow"><BookOpen size={15} /> THE REFERENCE ARCHIVE</p><h1>SRD Compendium</h1><p>Search the 5e open rules alongside your custom items and spells.</p></header>
    <nav className="tabs" aria-label="Compendium sections">{compendiumGroups(groups, role).map(({ id, label, Icon }) => <button key={id} aria-pressed={group === id} onClick={() => { setGroup(id); setQuery(''); setFilter(''); setSelectedId(''); setStatus('') }}><Icon size={17} />{label}<span className="count">{listings[id].length}</span></button>)}</nav>
    <div className="compendium-tools">
      <div className="search"><Search size={18} /><input type="search" aria-label="Search compendium" placeholder={`Search ${group}…`} value={query} onChange={(e) => { setQuery(e.target.value); setStatus('') }} /></div>
      <label className="filter"><span>{filterNames[group]}</span><select aria-label={filterNames[group]} value={filter} onChange={(e) => { setFilter(e.target.value); setStatus('') }}><option value="">All</option>{filters.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    </div>
    <div className="compendium-grid">
      <section className="panel results" aria-label="Search results">
        <div className="results-heading"><span>{matches.length} {matches.length === 1 ? 'entry' : 'entries'}</span><GroupIcon size={16} /></div>
        <div className="results-list">{matches.map((result) => <button className="result" key={result.item.index} aria-pressed={entry?.item.index === result.item.index} onClick={() => { setSelectedId(result.item.index); setStatus('') }}><span><strong>{result.item.name}</strong><small>{subtitle(result)}{result.custom && ' · Custom'}</small></span><ChevronRight size={15} /></button>)}
          {!matches.length && <p className="muted fine-print">No matches. Try another search or filter.</p>}
        </div>
      </section>
      <section className="panel compendium-details" aria-label="Entry details">
        {!entry ? <div className="small-empty"><BookOpen size={24} /><p>No entry to display.</p></div> : <>
          <div className="entry-header"><div className="summary-icon"><GroupIcon size={21} /></div><div><p className="eyebrow">{subtitle(entry)}{entry.custom && ' · Custom'}</p><h2>{entry.item.name}</h2></div></div>
          {role === 'dm' && !entry.custom && <SrdEntryEditor key={`${entry.kind}:${entry.item.index}`} group={entry.kind} base={srdListings[entry.kind].find(({ item }) => item.index === entry.item.index)!.item} />}
          <EntryDetails entry={entry} />
          {(entry.kind === 'equipment' || entry.kind === 'spells') && <div className="entry-actions">
            <p className="active-status"><Shield size={15} /> {active ? `Active character: ${active.playerData.name || 'Unnamed character'}` : 'Create a character to use these actions.'}</p>
            <div className="action-row">{entry.kind === 'equipment' ? <>
              <button className="btn primary" disabled={!active} onClick={() => { addItem(entry.item.index); setStatus(`Added ${entry.item.name} to inventory.`) }}><Plus size={17} /> Add to Character Inventory</button>
              {entry.item.contents && <button className="btn" disabled={!active} onClick={() => { unpack(entry.item.index); setStatus(`Unpacked ${entry.item.name} into inventory.`) }}><PackageOpen size={17} /> Unpack</button>}
            </> : <button className="btn primary" disabled={!active || spellAdded} onClick={() => { toggleSpell(entry.item.index); setStatus(`Added ${entry.item.name} to spellbook.`) }}><Plus size={17} />{spellAdded ? 'In Spellbook' : 'Add to Spellbook'}</button>}</div>
            <div className="entry-status" role="status">{status}</div>
          </div>}
        </>}
      </section>
    </div>
    <footer className="srd-footer">Includes material from the Systems Reference Document 5.1 by Wizards of the Coast LLC, licensed under CC BY 4.0. <a href={`${import.meta.env.BASE_URL}srd-attribution.txt`} target="_blank" rel="noreferrer">Attribution</a></footer>
  </>
}
