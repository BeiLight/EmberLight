import { useId, useRef, useState } from 'react'
import { Backpack, BookOpen, CircleAlert, Coins, Heart, LockKeyhole, Minus, PackageOpen, Plus, ScrollText, Shield, Sparkles, Swords, Trash2, Zap } from 'lucide-react'
import type { VisibleCharacter } from '../role'
import { abilities, abilityNames, carryingCapacity, denominations, inventoryWeight, modifier, proficiency, signed, skills, type Skill } from '../rules'
import { catalogItem, catalogSpell } from '../custom'
import { categoryOf, conditions, itemWeight, type Equipment } from '../srd'
import { useLedger } from '../store'
import { EquipmentDetails } from './EquipmentDetails'
import { SellItem } from './SellItem'
import { BuildField, limit, SheetConditions, SheetFeatures, SheetMovement, SheetProfile, SheetSpellSlots, SheetVitals } from './SheetTrackers'
import { buildEditable, effectiveAC, quickAttack, toggleEquipment } from '../sheet'
import { effectiveEntry } from '../srdOverrides'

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

export function CharacterSheet({ character }: { character: VisibleCharacter }) {
  const [tab, setTab] = useState<typeof tabs[number]['id']>('overview')
  const [mode, setMode] = useState<'play' | 'edit'>('play')
  const editing = buildEditable(mode)
  const [selling, setSelling] = useState<Equipment>()
  const deleteDialog = useRef<HTMLDialogElement>(null)
  const deleteTitle = useId()
  const conditionsId = useId()
  const { updatePlayer, updateNotes, navigate, deleteCharacter, changeQuantity, unpack, toggleSpell, customItems, customSpells, overrides } = useLedger()
  const { playerData: player } = character
  const dmNotes = 'dmNotes' in character ? character.dmNotes : undefined
  const prof = proficiency(player.level)
  const getItem = (id: string) => catalogItem(customItems, id, overrides)
  const weight = inventoryWeight(player.inventory, player.currency, getItem)
  const capacity = carryingCapacity(player.stats.str)
  const ac = effectiveAC(player, getItem)
  const encumbered = weight > capacity
  const attacks = player.sheet.weapons.map(getItem).filter((item): item is Equipment => !!item?.weapon_category)
  const conditionEntries = conditions.map((entry) => effectiveEntry('conditions', entry, overrides))
  const activeConditions = conditionEntries.filter(({ index }) => player.conditions.includes(index))
  const skillValue = (skill: Skill) => modifier(player.stats[skills[skill]]) + (player.sheet.expertise.includes(skill) ? 2 * prof : player.skills[skill] ? prof : 0)

  return <>
    <header className="character-hero">
      <div className="character-emblem"><Shield size={37} strokeWidth={1.35} /></div>
      <div className="hero-copy"><p className="eyebrow">ACTIVE CHARACTER</p><h1>{player.name || 'Unnamed character'}</h1><p>{[player.ancestry, player.className, `Level ${player.level}`].filter(Boolean).join(' · ')}</p></div>
      <div className="action-row sheet-mode"><button className="btn primary" onClick={() => setMode(editing ? 'play' : 'edit')}>{editing ? 'Done Editing' : 'Edit Sheet'}</button>
        {editing && <button className="icon-btn" aria-label="Delete character" title="Delete character" onClick={() => deleteDialog.current?.showModal()}><Trash2 size={18} /></button>}</div>
    </header>
    <nav className="tabs" aria-label="Character sheet sections">{tabs.filter(({ id }) => id !== 'notes' || dmNotes).map(({ id, label, Icon }) => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}><Icon size={17} /> {label}{id === 'inventory' && player.inventory.length > 0 && <span className="count">{player.inventory.length}</span>}</button>)}</nav>

    {tab === 'overview' && <>
      <div className="summary-grid">
        {[
          { label: 'Armor Class', value: ac, Icon: Shield },
          { label: 'Initiative', value: signed(modifier(player.stats.dex)), Icon: Zap },
          { label: 'Proficiency', value: signed(prof), Icon: Swords },
          { label: 'Hit Points', value: `${player.hp.current} / ${player.hp.max}`, Icon: Heart },
        ].map(({ label, value, Icon }) => <div className="panel summary" key={label}><div className="summary-icon"><Icon size={18} /></div><div><span>{label}</span><strong>{value}</strong></div></div>)}
      </div>
      {!!activeConditions.length && <a className="notice conditions-bar" href={`#${conditionsId}`}>Conditions: {activeConditions.map(({ name }) => name).join(', ')}</a>}
      <section className="panel section">
        <h2>Ability Scores</h2>
        <div className="ability-grid">{abilities.map((ability) => {
          const mod = modifier(player.stats[ability])
          return <div className="ability" key={ability}>
            <div className="ability-top"><BuildField editing={editing} label={abilityNames[ability]} min={1} max={30} value={player.stats[ability]} change={(value) => updatePlayer(({ stats }) => ({ stats: { ...stats, [ability]: limit(value, 1, 30) } }))} /><span className="mod" aria-label={`${abilityNames[ability]} modifier`}>{signed(mod)}</span></div>
            <label className="check-row">{editing && <input type="checkbox" checked={!!player.saves[ability]} onChange={(e) => updatePlayer(({ saves }) => ({ saves: { ...saves, [ability]: e.target.checked } }))} aria-label={`${abilityNames[ability]} save proficiency`} />} Save <b>{signed(mod + (player.saves[ability] ? prof : 0))}</b>{!editing && player.saves[ability] && <small>Proficient</small>}</label>
          </div>
        })}</div>
      </section>
      <div className="sheet-grid">
        <section className="panel section">
          <h2><Heart size={18} /> Health &amp; Death Saves</h2>
          <SheetVitals player={player} editing={editing} />
        </section>
        <section className="panel section">
          <h2><Shield size={18} /> Defense &amp; Movement</h2>
          <SheetMovement player={player} editing={editing} />
          <p className="muted fine-print">Armor: {getItem(player.equipped.armor ?? '')?.name ?? 'None'} · Shield: {getItem(player.equipped.shield ?? '')?.name ?? 'None'}. Equip gear from Inventory.</p>
          <h2>Quick Attacks</h2>
          {attacks.length ? attacks.map((item) => {
            const { attack, damage } = quickAttack(player, item)
            return <div className="quick-attack" key={item.index}><strong>{item.name}</strong><span>Attack {signed(attack)}</span><span>{damage}</span></div>
          }) : <p className="muted">Equip a weapon to see its attack bonus and damage.</p>}
        </section>
      </div>
      <section className="panel section">
        <h2>Skills</h2>
        <div className="passive-skills action-row">{(['Perception', 'Investigation', 'Insight'] as const).map((skill) => <span className="tag" key={skill}>Passive {skill}: {10 + skillValue(skill)}</span>)}</div>
        <div className="skills-grid">{(Object.keys(skills) as Skill[]).map((skill) => <div className="skill-track" key={skill}>
          <div className="check-row">{skill} <small>{skills[skill].toUpperCase()}</small><b>{signed(skillValue(skill))}</b></div>
          {editing ? <div className="action-row skill-options">
            <label className="check-row"><input type="checkbox" checked={!!player.skills[skill]} aria-label={`${skill} proficiency`} onChange={(e) => {
              const checked = e.target.checked
              updatePlayer(({ skills, sheet }) => ({ skills: { ...skills, [skill]: checked }, sheet: checked ? sheet : { ...sheet, expertise: sheet.expertise.filter((value) => value !== skill) } }))
            }} /> Proficiency</label>
            <label className="check-row"><input type="checkbox" checked={player.sheet.expertise.includes(skill)} aria-label={`${skill} expertise`} onChange={(e) => {
              const checked = e.target.checked
              updatePlayer(({ skills, sheet }) => ({ skills: checked ? { ...skills, [skill]: true } : skills, sheet: { ...sheet, expertise: checked ? [...sheet.expertise, skill] : sheet.expertise.filter((value) => value !== skill) } }))
            }} /> Expertise</label>
          </div> : <small className="muted">{player.sheet.expertise.includes(skill) ? 'Expertise' : player.skills[skill] ? 'Proficient' : 'Not proficient'}</small>}
        </div>)}</div>
      </section>
      <SheetConditions player={player} entries={conditionEntries} sectionId={conditionsId} />
      <SheetSpellSlots player={player} editing={editing} />
      <SheetFeatures player={player} editing={editing} />
      <SheetProfile player={player} editing={editing} />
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
          <details>
            <summary>Coin Transaction Ledger <span className="count">{player.coinLedger.length}</span></summary>
            {player.coinLedger.length ? <ol className="request-list">{[...player.coinLedger].reverse().map(({ amount, unit, reason, timestamp }, index) => <li key={index}>
              <strong>{amount > 0 ? '+' : ''}{amount} {unit.toUpperCase()}: {reason}</strong>
              {' · '}<time dateTime={new Date(timestamp).toISOString()}>{new Date(timestamp).toLocaleString()}</time>
            </li>)}</ol> : <p className="muted">No coin transactions yet.</p>}
          </details>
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
              {item && (item.armor_class || item.weapon_category) && <label className="check-row"><input type="checkbox" aria-label={`Equipped ${name}`} checked={player.equipped.armor === id || player.equipped.shield === id || player.sheet.weapons.includes(id)} onChange={(event) => {
                const enabled = event.target.checked
                updatePlayer((current) => toggleEquipment(current, item, enabled))
              }} /> Equipped</label>}
              {editing && item?.weapon_category && <label className="check-row"><input type="checkbox" aria-label={`Proficient with ${name}`} checked={player.sheet.proficientWeapons.includes(id)} onChange={(event) => {
                const checked = event.target.checked
                updatePlayer(({ sheet }) => ({ sheet: { ...sheet, proficientWeapons: checked ? [...sheet.proficientWeapons, id] : sheet.proficientWeapons.filter((key) => key !== id) } }))
              }} /> Proficient</label>}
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
        const spell = catalogSpell(customSpells, id, overrides)
        if (!spell) return null
        return <div className="inventory-row" key={id}><details><summary><strong>{spell.name}</strong><span>{spell.level ? `Level ${spell.level}` : 'Cantrip'} · {spell.school.name}</span></summary><div className="details"><p>{spell.casting_time} · {spell.range} · {spell.duration}</p>{spell.desc.map((text, index) => <p key={index}>{text}</p>)}</div></details><button className="icon-btn" aria-label={`Remove ${spell.name}`} onClick={() => toggleSpell(id)}><Trash2 size={16} /></button></div>
      })}
    </section>}

    {tab === 'notes' && dmNotes && <section className="panel section">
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
