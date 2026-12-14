import { useMemo, useState } from 'react'
import { ScrollText } from 'lucide-react'
import { monsterById, type MonsterRef } from '../combat'
import { modifier, signed } from '../rules'
import { useLedger } from '../store'
import { MonsterDetails } from './Compendium'
import { MarkdownText } from './Notebook'
import { Field } from './PhaseTwoFields'
import { effectiveEntry } from '../srdOverrides'
import { SrdEntryEditor } from './SrdEntryEditor'

const keyFor = (reference: MonsterRef) => `${reference.source}:${reference.id}`

export function MonsterBlock({ focused, select }: { focused: MonsterRef | undefined; select: (value: MonsterRef) => void }) {
  const { customMonsters, overrides } = useLedger()
  const [query, setQuery] = useState('')
  const monsters = useMemo(() => [
    ...[...monsterById.values()].map((base) => effectiveEntry('monsters', base, overrides)).map(({ index, name }) => ({ source: 'srd' as const, id: index, name })),
    ...customMonsters.map(({ id, name }) => ({ source: 'custom' as const, id, name })),
  ].sort((a, b) => a.name.localeCompare(b.name)), [customMonsters, overrides])
  const filtered = monsters.filter(({ name }) => name.toLowerCase().includes(query.trim().toLowerCase()))
  const existing = focused && monsters.find((entry) => keyFor(entry) === keyFor(focused))
  const selected = existing ?? (query.trim() ? filtered[0] : undefined)
  const base = selected?.source === 'srd' ? monsterById.get(selected.id) : undefined
  const srd = base && effectiveEntry('monsters', base, overrides)
  const custom = selected?.source === 'custom' ? customMonsters.find(({ id }) => id === selected.id) : undefined
  const options = existing && !filtered.includes(existing) ? [existing, ...filtered] : filtered
  return <>
    <header className="compendium-hero dm-hero"><p className="eyebrow"><ScrollText size={15} /> CREATURE REFERENCE</p><h1>Monster Stat Block</h1><p>Inspect a combatant or look up an SRD or custom creature.</p></header>
    <div className="dm-toolbar">
      <Field label="Find stat block" type="search" value={query} onChange={(e) => {
        const value = e.target.value
        setQuery(value)
        if (!value.trim()) return
        const match = monsters.find(({ name }) => name.toLowerCase().includes(value.trim().toLowerCase()))
        if (match) select(match)
      }} />
      <label className="field dm-grow">Creature<select aria-label="Creature" value={selected ? keyFor(selected) : ''} onChange={(e) => {
        const next = options.find((entry) => keyFor(entry) === e.target.value)
        if (next) select(next)
      }}><option value="" disabled>Choose a monster</option>{options.map((entry) => <option key={keyFor(entry)} value={keyFor(entry)}>{entry.name}{entry.source === 'custom' ? ' (custom)' : ''}</option>)}</select></label>
    </div>
    <section className="panel section">
      {srd && base ? <><h2>{srd.name}</h2><p className="muted">{srd.type} · CR {srd.challenge_rating}</p><SrdEntryEditor key={base.index} group="monsters" base={base} /><MonsterDetails item={srd} /></>
        : custom ? <><h2>{custom.name}</h2><p className="muted">{custom.type} · CR {custom.cr} · Custom</p><div className="details">
          <dl className="details-stats">
            <div><dt>Armor Class</dt><dd>{custom.ac}</dd></div><div><dt>Hit points</dt><dd>{custom.hp}</dd></div><div><dt>Dexterity</dt><dd>{custom.dexterity} ({signed(modifier(custom.dexterity))})</dd></div>
          </dl>{custom.notes && <MarkdownText>{custom.notes}</MarkdownText>}
        </div></> : <div className="small-empty"><ScrollText size={22} /><strong>Select a monster to see its stats.</strong></div>}
    </section>
  </>
}
