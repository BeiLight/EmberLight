import { useId, useRef, useState } from 'react'
import { Backpack, BookOpen, CircleAlert, Coins, Heart, LockKeyhole, Minus, PackageOpen, Plus, ScrollText, Shield, Sparkles, Swords, Trash2, Zap } from 'lucide-react'
import type { Character } from '../db'
import { abilities, abilityNames, armorClass, carryingCapacity, denominations, inventoryWeight, modifier, proficiency, signed, skills, type Skill } from '../rules'
import { catalogItem, catalogSpell } from '../custom'
import { categoryOf, conditions, itemWeight, type Equipment } from '../srd'
import { useLedger } from '../store'
import { EquipmentDetails } from './EquipmentDetails'
import { SellItem } from './SellItem'

const tabs = [
  { id: 'overview', label: 'Overview', Icon: ScrollText },
  { id: 'inventory', label: 'Inventory', Icon: Backpack },
  { id: 'spellbook', label: 'Spellbook', Icon: Sparkles },
  { id: 'notes', label: 'DM-Only Notes', Icon: LockKeyhole },
] as const

function NumberField({ label, value, set, min = 0, max = 999999 }: { label: string; value: number; set: (value: number) => void; min?: number; max?: number }) {
  return <label className="field">{label}<input type="number" min={min} max={max} step="1" value={value} onChange={(e) => {
    const next = e.target.valueAsNumber
    set(Number.isFinite(next) ? Math.min(max, Math.max(min, Math.trunc(next))) : min)
  }} /></label>
}

export function CharacterSheet({ character }: { character: Character }) {
  const [tab, setTab] = useState<typeof tabs[number]['id']>('overview')
  const [selling, setSelling] = useState<Equipment>()
  const deleteDialog = useRef<HTMLDialogElement>(null)
  const deleteTitle = useId()
  const { updatePlayer, updateNotes, navigate, deleteCharacter, changeQuantity, unpack, toggleSpell, customItems, customSpells } = useLedger()
  const { playerData: player, dmNotes } = character
  const prof = proficiency(player.level)
  const getItem = (id: string) => catalogItem(customItems, id)
  const weight = inventoryWeight(player.inventory, player.currency, getItem)
  const capacity = carryingCapacity(player.stats.str)
  const ac = armorClass(player.stats.dex, player.equipped.armor, player.equipped.shield, getItem)
  const encumbered = weight > capacity
  const armorItems = player.inventory.flatMap(({ id }) => {
    const item = getItem(id)
    return item?.armor_class ? [item] : []
  })

  return <>
    <header className="character-hero">
      <div className="character-emblem"><Shield size={37} strokeWidth={1.35} /></div>
      <div className="hero-copy"><p className="eyebrow">ACTIVE CHARACTER</p><h1>{player.name || 'Unnamed character'}</h1><p>{[player.ancestry, player.className, `Level ${player.level}`].filter(Boolean).join(' · ')}</p></div>
      <button className="icon-btn delete-character" aria-label="Delete character" title="Delete character" onClick={() => deleteDialog.current?.showModal()}><Trash2 size={18} /></button>
    </header>
    <nav className="tabs" aria-label="Character sheet sections">{tabs.map(({ id, label, Icon }) => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}><Icon size={17} /> {label}{id === 'inventory' && player.inventory.length > 0 && <span className="count">{player.inventory.length}</span>}</button>)}</nav>

    {tab === 'overview' && <>
      <div className="summary-grid">
        {[
          { label: 'Armor Class', value: ac, Icon: Shield },
          { label: 'Initiative', value: signed(modifier(player.stats.dex)), Icon: Zap },
          { label: 'Proficiency', value: signed(prof), Icon: Swords },
          { label: 'Hit Points', value: `${player.hp.current} / ${player.hp.max}`, Icon: Heart },
        ].map(({ label, value, Icon }) => <div className="panel summary" key={label}><div className="summary-icon"><Icon size={18} /></div><div><span>{label}</span><strong>{value}</strong></div></div>)}
      </div>
      <section className="panel section">
        <h2>Ability Scores</h2>
        <div className="ability-grid">{abilities.map((ability) => {
          const mod = modifier(player.stats[ability])
          return <div className="ability" key={ability}>
            <div className="ability-top"><NumberField label={abilityNames[ability]} min={1} max={30} value={player.stats[ability]} set={(value) => updatePlayer(({ stats }) => ({ stats: { ...stats, [ability]: value } }))} /><span className="mod" aria-label={`${abilityNames[ability]} modifier`}>{signed(mod)}</span></div>
            <label className="check-row"><input type="checkbox" checked={!!player.saves[ability]} onChange={(e) => updatePlayer(({ saves }) => ({ saves: { ...saves, [ability]: e.target.checked } }))} aria-label={`${abilityNames[ability]} save proficiency`} /> Save <b>{signed(mod + (player.saves[ability] ? prof : 0))}</b></label>
          </div>
        })}</div>
      </section>
      <div className="sheet-grid">
        <section className="panel section">
          <h2><Heart size={18} /> Health &amp; Death Saves</h2>
          <div className="field-grid health-fields">{(['current', 'max', 'temp'] as const).map((key) => <NumberField key={key} label={{ current: 'Current HP', max: 'Max HP', temp: 'Temp HP' }[key]} value={player.hp[key]} set={(value) => updatePlayer(({ hp }) => ({ hp: { ...hp, [key]: value } }))} />)}</div>
          <div className="field-grid">{(['successes', 'failures'] as const).map((key) => <NumberField key={key} label={key === 'successes' ? 'Death save successes' : 'Death save failures'} max={3} value={player.deathSaves[key]} set={(value) => updatePlayer(({ deathSaves }) => ({ deathSaves: { ...deathSaves, [key]: value } }))} />)}</div>
          {player.conditions.length > 0 && <p className="muted fine-print">Conditions: {conditions.filter(({ index }) => player.conditions.includes(index)).map(({ name }) => name).join(', ')}</p>}
        </section>
        <section className="panel section">
          <h2><Shield size={18} /> Equipped Armor</h2>
          <div className="field-grid">{(['armor', 'shield'] as const).map((key) => <label key={key} className="field">{key === 'armor' ? 'Body armor' : 'Shield'}<select value={player.equipped[key] ?? ''} onChange={(e) => updatePlayer(({ equipped }) => ({ equipped: { ...equipped, [key]: e.target.value || null } }))}>
            <option value="">None equipped</option>
            {armorItems.filter((item) => (item.armor_category === 'Shield') === (key === 'shield')).map((item) => <option value={item.index} key={item.index}>{item.name}</option>)}
          </select></label>)}</div>
          <p className="muted fine-print">Add armor to Inventory before equipping it.</p>
        </section>
      </div>
      <section className="panel section">
        <h2>Skills</h2>
        <p className="muted fine-print">Check a skill to add proficiency.</p>
        <div className="skills-grid">{(Object.keys(skills) as Skill[]).map((skill) => <label className="check-row" key={skill}>
          <input type="checkbox" checked={!!player.skills[skill]} onChange={(e) => updatePlayer(({ skills: current }) => ({ skills: { ...current, [skill]: e.target.checked } }))} />
          {skill} <small>{skills[skill].toUpperCase()}</small><b>{signed(modifier(player.stats[skills[skill]]) + (player.skills[skill] ? prof : 0))}</b>
        </label>)}</div>
      </section>
      <section className="panel section">
        <h2>Character Details</h2>
        <div className="field-grid identity-fields">
          {(['name', 'ancestry', 'className'] as const).map((key) => <label key={key} className="field">{{ name: 'Name', ancestry: 'Ancestry', className: 'Class' }[key]}<input value={player[key]} maxLength={80} onChange={(e) => updatePlayer(() => ({ [key]: e.target.value }))} /></label>)}
          <NumberField label="Level" value={player.level} min={1} max={20} set={(level) => updatePlayer(() => ({ level }))} />
        </div>
        <label className="field">Biography<textarea rows={4} placeholder="Write your character’s story…" value={player.bio} onChange={(e) => updatePlayer(() => ({ bio: e.target.value }))} /></label>
      </section>
    </>}

    {tab === 'inventory' && <>
      <div className="sheet-grid inventory-summary">
        <section className="panel section">
          <h2><Backpack size={18} /> Carry Weight</h2>
          <div className="weight-line"><strong data-testid="carry-weight">{weight} lbs</strong><span> / {capacity} lbs capacity</span></div>
          <progress value={Math.min(weight, capacity)} max={capacity} aria-label="Carry capacity used" />
          <p className="muted fine-print">Includes coins at 50 coins per pound.</p>
          {encumbered && <p role="alert" className="danger inline"><CircleAlert size={16} /> Encumbered: above carrying capacity.</p>}
        </section>
        <section className="panel section">
          <h2><Coins size={18} /> Currency</h2>
          <div className="currency-grid">{denominations.map((key) => <NumberField key={key} label={key.toUpperCase()} value={player.currency[key]} set={(value) => updatePlayer(({ currency }) => ({ currency: { ...currency, [key]: value } }))} />)}</div>
          <p className="muted fine-print">Each denomination is tracked independently.</p>
        </section>
      </div>
      <section className="panel section">
        <div className="section-header"><h2>Equipment <span className="count">{player.inventory.length}</span></h2><button className="btn" onClick={() => navigate('compendium')}><BookOpen size={16} /> Browse compendium</button></div>
        {!player.inventory.length && <div className="small-empty"><Backpack size={23} /><strong>Your inventory is empty</strong><p>Add items directly from the SRD Compendium.</p></div>}
        {player.inventory.map(({ id, quantity, label }) => {
          const item = getItem(id)
          const name = item?.name ?? label
          if (!name) return null
          const pounds = item ? itemWeight(item) : undefined
          return <div className="inventory-row" key={id}>
            {item ? <details><summary><strong>{name}</strong><span>{categoryOf(item)}</span></summary><EquipmentDetails item={item} /></details> : <div className="raw-loot"><strong>{name}</strong><span className="muted">Loot find · Weight not specified</span></div>}
            <div className="inventory-actions"><span className="unit-weight">{pounds === undefined ? '—' : `${Math.round(pounds * 100) * quantity / 100} lbs`}</span>
              {item?.contents && <button className="btn" onClick={() => unpack(id, true)}><PackageOpen size={16} /> Unpack</button>}
              {item && <button className="btn" aria-label={`Sell ${item.name}`} onClick={() => setSelling(item)}>Sell</button>}
              <div className="stepper"><button className="icon-btn" aria-label={`Remove one ${name}`} onClick={() => changeQuantity(id, quantity - 1)}><Minus size={15} /></button><span aria-label="Quantity">{quantity}</span><button className="icon-btn" aria-label={`Add one ${name}`} onClick={() => changeQuantity(id, quantity + 1)}><Plus size={15} /></button></div>
            </div>
          </div>
        })}
      </section>
    </>}

    {tab === 'spellbook' && <section className="panel section">
      <div className="section-header"><h2>Spellbook <span className="count">{player.spellbook.length}</span></h2><button className="btn" onClick={() => navigate('compendium')}><BookOpen size={16} /> Browse compendium</button></div>
      {!player.spellbook.length && <div className="small-empty"><Sparkles size={23} /><strong>Your spellbook is empty</strong><p>Find a spell in the SRD Compendium to add it.</p></div>}
      {player.spellbook.map((id) => {
        const spell = catalogSpell(customSpells, id)
        if (!spell) return null
        return <div className="inventory-row" key={id}><details><summary><strong>{spell.name}</strong><span>{spell.level ? `Level ${spell.level}` : 'Cantrip'} · {spell.school.name}</span></summary><div className="details"><p>{spell.casting_time} · {spell.range} · {spell.duration}</p>{spell.desc.map((text, index) => <p key={index}>{text}</p>)}</div></details><button className="icon-btn" aria-label={`Remove ${spell.name}`} onClick={() => toggleSpell(id)}><Trash2 size={16} /></button></div>
      })}
    </section>}

    {tab === 'notes' && <section className="panel section">
      <h2><LockKeyhole size={18} /> DM-Only Notes</h2>
      <p className="muted">These notes are stored separately from player data on this device. They are not password-protected.</p>
      <label className="field notes-field">Private notes<textarea rows={12} value={dmNotes.text} onChange={(e) => updateNotes(e.target.value)} placeholder="Keep quests, secrets, and reminders here…" /></label>
    </section>}

    <dialog className="dialog" ref={deleteDialog} aria-labelledby={deleteTitle}>
      <h2 id={deleteTitle}>Delete {player.name || 'character'}?</h2>
      <p>This permanently deletes the character sheet, inventory, spellbook, and DM notes from this device.</p>
      <div className="dialog-actions"><button autoFocus className="btn" onClick={() => deleteDialog.current?.close()}>Cancel</button><button className="btn destructive" onClick={() => { deleteDialog.current?.close(); deleteCharacter(character.id) }}>Delete character</button></div>
    </dialog>
    {selling && <SellItem item={selling} close={() => setSelling(undefined)} />}
  </>
}
