import { useState, type ReactNode } from 'react'
import { Minus, Plus } from 'lucide-react'
import type { PlayerData } from '../db'
import { useLedger } from '../store'
import { exhaustionEffects, featureRecharge, finishRest, hitDice, identityLabels, levelFromInput, profileLabels, speeds, spellLevels, spellSlot, spendHitDie, spentSlots, trainingLabels, type SheetDetails } from '../sheet'
import { signed } from '../rules'
import { conditions } from '../srd'
import { Modal } from './PhaseTwoFields'

export function BuildField({ editing, label, value, change, min, max, multiline }: {
  editing: boolean; label: string; value: string | number; change: (value: string) => void; min?: number; max?: number; multiline?: boolean
}) {
  if (!editing) return <div className="field build-display"><span>{label}</span><strong aria-label={label}>{value === '' ? '—' : value}</strong></div>
  return <label className="field">{label}{multiline ? <textarea rows={3} value={value} onChange={(e) => change(e.target.value)} />
    : <input type={min === undefined ? 'text' : 'number'} min={min} max={max} value={value} onChange={(e) => change(e.target.value)} />}</label>
}

export const limit = (text: string, min: number, max: number) => Math.min(max, Math.max(min, Math.trunc(Number(text)) || 0))

export function Counter({ label, value, min = 0, max, change, suffix }: { label: string; value: number; min?: number; max: number; change: (value: number) => void; suffix?: ReactNode }) {
  return <div className="field"><span>{label}</span><div className="stepper">
    <button className="icon-btn" aria-label={`Decrease ${label}`} disabled={value <= min} onClick={() => change(value - 1)}><Minus size={14} /></button>
    <output aria-label={label}>{value}</output>{suffix}
    <button className="icon-btn" aria-label={`Increase ${label}`} disabled={value >= max} onClick={() => change(value + 1)}><Plus size={14} /></button>
  </div></div>
}

export function SheetProfile({ player, editing }: { player: PlayerData; editing: boolean }) {
  const update = useLedger((state) => state.updatePlayer)
  const profile = (key: keyof SheetDetails['profile'], label: string, multiline = false) => <BuildField key={key} editing={editing} label={label} value={player.sheet.profile[key] ?? ''} multiline={multiline}
    change={(value) => update(({ sheet }) => ({ sheet: { ...sheet, profile: { ...sheet.profile, [key]: value } } }))} />
  return <section className="panel section">
    <h2>Character Details</h2>
    <div className="field-grid identity-fields">
      {(['name', 'ancestry', 'className'] as const).map((key) => <BuildField key={key} editing={editing} label={{ name: 'Character Name', ancestry: 'Species / Race (Ancestry)', className: 'Class' }[key]} value={player[key]} change={(value) => update(() => ({ [key]: value.slice(0, 200) }))} />)}
      {editing ? <label className="field">Level<input key={player.level} type="number" min={1} max={20} defaultValue={player.level}
        onBlur={(event) => {
          const level = levelFromInput(event.currentTarget.value, player.level)
          event.currentTarget.value = String(level)
          if (level !== player.level) update(() => ({ level }))
        }}
        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} /></label>
        : <div className="field build-display"><span>Level</span><strong aria-label="Level">{player.level}</strong></div>}
      {(Object.keys(identityLabels) as (keyof typeof identityLabels)[]).map((key) => profile(key, identityLabels[key]))}
    </div>
    <div className="field-grid identity-fields">
      {(Object.keys(profileLabels) as (keyof typeof profileLabels)[]).map((key) => profile(key, profileLabels[key], true))}
      <BuildField editing={editing} label="Backstory / Bio" value={player.bio} multiline change={(bio) => update(() => ({ bio }))} />
    </div>
    <h2>Feats &amp; Proficiencies</h2>
    <div className="field-grid identity-fields">{(Object.keys(trainingLabels) as (keyof typeof trainingLabels)[]).map((key) => profile(key, trainingLabels[key], true))}</div>
  </section>
}

export function SheetVitals({ player, editing }: { player: PlayerData; editing: boolean }) {
  const update = useLedger((state) => state.updatePlayer)
  const [rest, setRest] = useState<'short' | 'long'>()
  const [result, setResult] = useState('')
  const { sheet } = player
  function spend() {
    const outcome = spendHitDie(player)
    if (!outcome) return
    update(() => outcome.changes)
    setResult(`Rolled ${outcome.roll} (${signed(outcome.con)} CON); regained ${outcome.healed} HP.`)
  }
  return <>
    <div className="field-grid health-fields">
      <Counter label="Current HP" value={player.hp.current} max={player.hp.max} change={(current) => update(({ hp }) => ({ hp: { ...hp, current } }))} />
      <BuildField editing={editing} label="Max HP" value={player.hp.max} min={0} max={999999} change={(value) => update(({ hp }) => {
        const max = limit(value, 0, 999999)
        return { hp: { ...hp, max, current: Math.min(max, hp.current) } }
      })} />
      <BuildField editing label="Temp HP" value={player.hp.temp} min={0} max={999999} change={(value) => update(({ hp }) => ({ hp: { ...hp, temp: limit(value, 0, 999999) } }))} />
      <div className="field build-display"><span>Max Hit Dice</span><strong aria-label="Max Hit Dice">{sheet.hitDice.max}</strong></div>
      {editing ? <label className="field">Hit Die<select value={sheet.hitDice.sides} onChange={(e) => {
        const sides = Number(e.target.value) as SheetDetails['hitDice']['sides']
        update(({ sheet }) => ({ sheet: { ...sheet, hitDice: { ...sheet.hitDice, sides } } }))
      }}>{hitDice.map((sides) => <option value={sides} key={sides}>d{sides}</option>)}</select></label>
        : <div className="field build-display"><span>Hit Die</span><strong>d{sheet.hitDice.sides}</strong></div>}
      <Counter label="Hit Point Dice Remaining" value={sheet.hitDice.remaining} max={sheet.hitDice.max} change={(remaining) => update(({ sheet }) => ({ sheet: { ...sheet, hitDice: { ...sheet.hitDice, remaining } } }))} />
      {(['successes', 'failures'] as const).map((key) => <Counter key={key} label={`Death save ${key}`} max={3} value={player.deathSaves[key]} change={(value) => update(({ deathSaves }) => ({ deathSaves: { ...deathSaves, [key]: value } }))} />)}
      <Counter label="Exhaustion" max={6} value={sheet.exhaustion} change={(exhaustion) => update(({ sheet }) => ({ sheet: { ...sheet, exhaustion } }))} />
    </div>
    <p className="muted fine-print">{sheet.exhaustion ? exhaustionEffects.slice(1, sheet.exhaustion + 1).join(' ') : exhaustionEffects[0]}</p>
    <label className="check-row"><input type="checkbox" checked={sheet.inspiration} onChange={(e) => {
      const inspiration = e.target.checked
      update(({ sheet }) => ({ sheet: { ...sheet, inspiration } }))
    }} /> Heroic Inspiration</label>
    <div className="action-row"><button className="btn" onClick={() => { setResult(''); setRest('short') }}>Short Rest</button><button className="btn" onClick={() => setRest('long')}>Long Rest</button></div>
    {rest && <Modal title={rest === 'short' ? 'Short Rest' : 'Long Rest'} close={() => setRest(undefined)}>
      {rest === 'short' ? <div className="phase-form">
        <p>{sheet.hitDice.remaining} hit dice remaining · {player.hp.current}/{player.hp.max} HP</p>
        <button className="btn" disabled={!sheet.hitDice.remaining || player.hp.current >= player.hp.max} onClick={spend}>Spend 1d{sheet.hitDice.sides}</button>
        {!!result && <p role="status">{result}</p>}
        <p className="muted">Finishing recharges short-rest features.</p>
      </div> : <p>Restore HP and spell slots, regain up to half your total hit dice (minimum one), recharge features, clear death saves, and reduce exhaustion by one.</p>}
      <div className="dialog-actions"><button className="btn" onClick={() => setRest(undefined)}>{rest === 'short' ? 'Close' : 'Cancel'}</button><button className="btn primary" onClick={() => { update((current) => finishRest(current, rest)); setRest(undefined) }}>{rest === 'short' ? 'Finish Short Rest' : 'Confirm Long Rest'}</button></div>
    </Modal>}
  </>
}

export function SheetMovement({ player, editing }: { player: PlayerData; editing: boolean }) {
  const update = useLedger((state) => state.updatePlayer)
  return <div className="field-grid">
    {speeds.map((key) => <BuildField key={key} editing={editing} label={`${key} Speed (ft)`} value={player.sheet.speed[key]} min={0} max={999}
      change={(value) => update(({ sheet }) => ({ sheet: { ...sheet, speed: { ...sheet.speed, [key]: limit(value, 0, 999) } } }))} />)}
    <BuildField editing={editing} label="Manual AC Override" value={player.sheet.armorOverride ?? ''} min={0} max={99}
      change={(value) => update(({ sheet }) => ({ sheet: { ...sheet, armorOverride: value === '' ? null : limit(value, 0, 99) } }))} />
  </div>
}

export function SheetConditions({ player, entries = conditions, sectionId }: { player: PlayerData; entries?: typeof conditions; sectionId: string }) {
  const update = useLedger((state) => state.updatePlayer)
  return <section id={sectionId} className="panel section"><h2>Conditions</h2>
    <div className="action-row">{entries.map(({ index, name }) => <label className="check-row condition-switch" key={index}>
      <input type="checkbox" checked={player.conditions.includes(index)} onChange={(e) => {
        const checked = e.target.checked
        update(({ conditions }) => ({ conditions: checked ? [...new Set([...conditions, index])] : conditions.filter((id) => id !== index) }))
      }} /> {name}</label>)}</div>
    <div className="condition-reminders">{entries.filter(({ index }) => player.conditions.includes(index)).map(({ index, name, desc }) => <div key={index}><strong>{name}</strong>{desc.map((line, n) => <p key={n}>{line}</p>)}</div>)}</div>
  </section>
}

export function SheetSpellSlots({ player, editing }: { player: PlayerData; editing: boolean }) {
  const update = useLedger((state) => state.updatePlayer)
  return <section className="panel section"><h2>Spell Slots</h2>
    <div className="spell-slot-grid">{spellLevels.map((level) => {
      const slot = spellSlot(player.sheet, level)
      const spent = spentSlots(slot)
      if (!slot.max && !editing) return null
      return <div className="slot-track" key={level}>
        <BuildField editing={editing} label={`Level ${level} Max Spell Slots`} value={slot.max} min={0} max={20}
          change={(value) => update(({ sheet }) => {
            const max = limit(value, 0, 20)
            const kept = spent.filter((index) => index < max)
            return { sheet: { ...sheet, slots: { ...sheet.slots, [level]: { max, remaining: max - kept.length, spent: kept } } } }
          })} />
        <div className="action-row">{Array.from({ length: slot.max }, (_, index) => index).map((index) => <label className="check-row" key={index}>
          <input type="checkbox" aria-label={`Level ${level} spell slot ${index + 1} spent`} checked={spent.includes(index)}
            onChange={(event) => {
              const checked = event.target.checked
              const next = checked ? [...spent, index] : spent.filter((entry) => entry !== index)
              update(({ sheet }) => ({ sheet: { ...sheet, slots: { ...sheet.slots, [level]: { ...slot, remaining: slot.max - next.length, spent: next } } } }))
            }} />
        </label>)}</div>
        <small className="muted">{slot.remaining}/{slot.max} remaining</small>
      </div>
    })}</div>
    {!editing && !spellLevels.some((level) => spellSlot(player.sheet, level).max) && <p className="muted">No spell slots configured.</p>}
  </section>
}

export function SheetFeatures({ player, editing }: { player: PlayerData; editing: boolean }) {
  const update = useLedger((state) => state.updatePlayer)
  type Feature = SheetDetails['features'][number]
  function edit(id: string, changes: Partial<Feature>) {
    update(({ sheet }) => ({ sheet: { ...sheet, features: sheet.features.map((entry) => entry.id === id ? { ...entry, ...changes } : entry) } }))
  }
  return <section className="panel section"><div className="section-header"><h2>Class Features</h2>{editing && <button className="btn" onClick={() => update(({ sheet }) => ({ sheet: { ...sheet, features: [...sheet.features, { id: crypto.randomUUID(), name: '', description: '', uses: null, recharge: 'manual' }] } }))}>Add Feature</button>}</div>
    {!player.sheet.features.length && <p className="muted">No class features added.</p>}
    {player.sheet.features.map(({ id, name, description, uses, recharge }) => <div key={id} className="slot-track phase-form">
      {editing ? <>
        <BuildField editing label="Feature Name" value={name} change={(name) => edit(id, { name })} />
        <BuildField editing label="Feature Description" multiline value={description} change={(description) => edit(id, { description })} />
        <label className="check-row"><input type="checkbox" checked={!!uses} onChange={(e) => edit(id, { uses: e.target.checked ? { max: 1, remaining: 1 } : null })} /> Limited uses</label>
        {uses && <div className="field-grid">
          <BuildField editing label="Max Feature Uses" value={uses.max} min={1} max={99} change={(value) => { const max = limit(value, 1, 99); edit(id, { uses: { max, remaining: Math.min(max, uses.remaining) } }) }} />
          <label className="field">Recharge<select aria-label="Recharge" value={recharge} onChange={(e) => edit(id, { recharge: e.target.value as Feature['recharge'] })}>{featureRecharge.map((value) => <option key={value} value={value}>{{ short: 'Short Rest', long: 'Long Rest', manual: 'Manual' }[value]}</option>)}</select></label>
        </div>}
        <div><button className="btn" onClick={() => update(({ sheet }) => ({ sheet: { ...sheet, features: sheet.features.filter((entry) => entry.id !== id) } }))}>Remove Feature</button></div>
      </> : <div><strong>{name || 'Unnamed feature'}</strong><p className="muted">{description}</p></div>}
      {uses && <Counter label={`${name || 'Feature'} Uses Remaining`} value={uses.remaining} max={uses.max} change={(remaining) => edit(id, { uses: { ...uses, remaining } })} />}
    </div>)}
  </section>
}
