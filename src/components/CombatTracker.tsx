import { useMemo, useState, type FormEvent } from 'react'
import { ArrowRight, Eye, Heart, Plus, RotateCcw, Swords, Trash2 } from 'lucide-react'
import { addCombatant, advanceTurn, customMonsterSchema, emptyEncounter, encounterPresetSchema, initiativeOrder, monsterById, monsterCombatant, presetMonsters, removeCombatant, rollInitiative, type Combatant, type MonsterRef } from '../combat'
import { conditions } from '../srd'
import { effectiveEntry } from '../srdOverrides'
import { useLedger } from '../store'
import { Field, Modal, TextArea, valueOf } from './PhaseTwoFields'

function CustomMonsterForm({ close, onSave }: { close: () => void; onSave: (id: string) => void }) {
  const saveMonster = useLedger((state) => state.saveMonster)
  const [error, setError] = useState('')
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const parsed = customMonsterSchema.safeParse({
      id: crypto.randomUUID(), name: valueOf(data, 'Monster name'), type: valueOf(data, 'Creature type'),
      ac: Number(data.get('Armor Class')), hp: Number(data.get('Max HP')), dexterity: Number(data.get('Dexterity')),
      cr: Number(data.get('Challenge rating')), notes: valueOf(data, 'Traits and actions'),
    })
    if (!parsed.success) { setError(parsed.error.issues[0].message); return }
    saveMonster(parsed.data)
    onSave(parsed.data.id)
  }
  return <Modal wide title="New custom monster" close={close}><form className="phase-form" onSubmit={submit}>
    <div className="field-grid">
      <Field label="Monster name" required maxLength={200} /><Field label="Creature type" required defaultValue="monstrosity" maxLength={200} />
      <Field label="Armor Class" type="number" min={0} max={99} defaultValue={12} required />
      <Field label="Max HP" type="number" min={1} max={999999} defaultValue={10} required />
      <Field label="Dexterity" type="number" min={1} max={30} defaultValue={10} required />
      <Field label="Challenge rating" type="number" min={0} max={30} step="any" defaultValue={1} required />
    </div>
    <TextArea label="Traits and actions" placeholder="Write an optional Markdown stat block."/>
    {error && <p className="danger" role="alert">{error}</p>}
    <div className="dialog-actions"><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary">Save monster</button></div>
  </form></Modal>
}

export function CombatTracker({ inspect }: { inspect: (reference: MonsterRef) => void }) {
  const { characters, customMonsters, encounter, updateEncounter, updateCombatHp, overrides, encounterPresets, savePreset, deletePreset, loadPreset } = useLedger()
  const conditionEntries = conditions.map((entry) => effectiveEntry('conditions', entry, overrides))
  const statusNames = new Map(conditionEntries.map(({ index, name }) => [index, name]))
  const [selectedPC, setSelectedPC] = useState('')
  const [monsterSource, setMonsterSource] = useState<'srd' | 'custom'>('srd')
  const [monsterId, setMonsterId] = useState('')
  const [query, setQuery] = useState('')
  const [showCreator, setShowCreator] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [conditionFor, setConditionFor] = useState<string>()
  const [presetError, setPresetError] = useState('')
  const players = characters.filter(({ id }) => !encounter.combatants.some(({ source, refId }) => source === 'character' && refId === id))
  const pc = players.find(({ id }) => id === selectedPC) ?? players[0]
  const available = useMemo(() => (monsterSource === 'custom' ? customMonsters : [...monsterById.values()].map((base) => effectiveEntry('monsters', base, overrides)).map(({ index, name }) => ({ id: index, name })))
    .filter(({ name }) => name.toLowerCase().includes(query.trim().toLowerCase())).sort((a, b) => a.name.localeCompare(b.name)), [monsterSource, customMonsters, query, overrides])
  const selected = available.find(({ id }) => id === monsterId) ?? available[0]
  const order = initiativeOrder(encounter.combatants)
  const current = order.find(({ id }) => id === encounter.turnId)
  const conditionActor = order.find(({ id }) => id === conditionFor)
  const monsters = presetMonsters(encounter)
  const characterFor = (actor: Combatant) => actor.source === 'character' ? characters.find(({ id }) => id === actor.refId) : undefined
  const displayName = (actor: Combatant) => characterFor(actor)?.playerData.name || actor.name || 'Unnamed combatant'
  function add(actor: Omit<Combatant, 'id' | 'statuses'>) {
    updateEncounter((current) => addCombatant(current, actor))
  }
  function addPlayer() {
    if (!pc) return
    const player = pc.playerData
    add({ source: 'character', refId: pc.id, name: player.name, initiative: rollInitiative(player.stats.dex), hp: player.hp.current, maxHp: player.hp.max })
  }
  function addMonster() {
    if (!selected) return
    const actor = monsterCombatant({ source: monsterSource, id: selected.id }, customMonsters, overrides)
    if (actor) add(actor)
  }
  function patch(id: string, changes: Partial<Combatant>) {
    updateEncounter((current) => ({ ...current, combatants: current.combatants.map((entry) => entry.id === id ? { ...entry, ...changes } : entry) }))
  }
  return <>
    <header className="compendium-hero dm-hero"><p className="eyebrow"><Swords size={15} /> ENCOUNTER DESK</p><h1>Combat Tracker</h1><p>Track initiative, HP, and effects. Condition counters tick at the start of a new round.</p></header>
    <section className="panel section combat-controls">
      <div className="section-header">
        <div><h2>Round {encounter.round}</h2><p className="muted">{current ? `Current turn: ${displayName(current)}` : 'Encounter not started'}</p></div>
        <div className="action-row">
          <button className="btn primary" disabled={!order.length} onClick={() => updateEncounter(advanceTurn)}>{current ? 'Next turn' : 'Start combat'} <ArrowRight size={16} /></button>
          <button className="icon-btn" aria-label="Reset encounter" title="Reset encounter" disabled={!order.length} onClick={() => setConfirmReset(true)}><RotateCcw size={16} /></button>
        </div>
      </div>
      <div className="combat-add">
        <div className="dm-toolbar">
          <label className="field dm-grow">Player character<select aria-label="Player character" value={pc?.id ?? ''} onChange={(e) => setSelectedPC(e.target.value)}>{!pc && <option value="">No available characters</option>}{players.map(({ id, playerData }) => <option key={id} value={id}>{playerData.name || 'Unnamed character'}</option>)}</select></label>
          <button className="btn" disabled={!pc} onClick={addPlayer}><Plus size={16} /> Add player</button>
        </div>
        <div className="combat-monster-add">
          <label className="field">Monster source<select aria-label="Monster source" value={monsterSource} onChange={(e) => { setMonsterSource(e.target.value as typeof monsterSource); setQuery(''); setMonsterId('') }}><option value="srd">SRD</option><option value="custom">Custom</option></select></label>
          <Field label="Find monster" type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="dm-toolbar combat-monster-pick">
            <label className="field dm-grow">Monster<select aria-label="Monster" value={selected?.id ?? ''} onChange={(e) => setMonsterId(e.target.value)}>{!selected && <option value="">No matches</option>}{available.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
            <button className="btn" disabled={!selected} onClick={addMonster}><Plus size={16} /> Add monster</button>
            <button className="btn" onClick={() => setShowCreator(true)}>New custom monster</button>
          </div>
        </div>
      </div>
    </section>
    <section className="panel section">
      <h2>Encounter Presets</h2>
      <p className="muted">Save the current monsters and counts. Loading a preset replaces the active encounter and rolls fresh initiative.</p>
      <form className="dm-toolbar" onSubmit={(event) => {
        event.preventDefault()
        const form = event.currentTarget
        const parsed = encounterPresetSchema.safeParse({ id: crypto.randomUUID(), name: valueOf(new FormData(form), 'Preset name'), monsters })
        if (!parsed.success) { setPresetError(parsed.error.issues[0].message); return }
        savePreset(parsed.data)
        setPresetError('')
        form.reset()
      }}>
        <Field label="Preset name" required maxLength={200} disabled={!monsters.length} />
        <button className="btn" disabled={!monsters.length}>Save encounter preset</button>
      </form>
      {presetError && <p className="danger" role="alert">{presetError}</p>}
      {!!encounterPresets.length && <ul className="request-list">{encounterPresets.map(({ id, name, monsters }) => <li className="action-row" key={id}>
        <strong>{name}</strong><span className="muted">{monsters.reduce((total, { count }) => total + count, 0)} monsters</span>
        <button className="btn" aria-label={`Load ${name}`} onClick={() => loadPreset(id)}>Load preset</button>
        <button className="icon-btn" aria-label={`Delete ${name}`} onClick={() => deletePreset(id)}><Trash2 size={15} /></button>
      </li>)}</ul>}
    </section>
    <section className="panel section">
      <div className="section-header"><h2>Initiative Order <span className="count">{order.length}</span></h2></div>
      {!order.length && <div className="small-empty"><Swords size={22} /><strong>No combatants yet</strong></div>}
      <ol className="initiative-list">{order.map((actor) => {
        const name = displayName(actor)
        const linked = characterFor(actor)?.playerData
        const hp = linked?.hp.current ?? actor.hp
        const maxHp = linked?.hp.max ?? actor.maxHp
        const active = current?.id === actor.id
        return <li className={`initiative-card ${active ? 'initiative-current' : ''}`} key={actor.id} aria-current={active ? 'step' : undefined}>
          <div className="initiative-name">
            {actor.source === 'character' ? <strong>{name}</strong> : <button className="initiative-inspect" onClick={() => inspect({ source: actor.source as MonsterRef['source'], id: actor.refId })}><strong>{name}</strong><Eye size={15} /></button>}
            <small>{actor.source === 'character' ? 'Player character' : actor.source === 'srd' ? 'SRD monster' : 'Custom monster'}{active ? ' · Current turn' : ''}</small>
          </div>
          <Field label={`Initiative for ${name}`} type="number" min={-99} max={99} value={actor.initiative} onChange={(e) => { const value = e.target.valueAsNumber; if (Number.isInteger(value) && value >= -99 && value <= 99) patch(actor.id, { initiative: value }) }} />
          <Field label={`HP for ${name}`} title={`Max HP: ${maxHp}`} type="number" min={0} max={999999} value={hp} onChange={(e) => { const value = e.target.valueAsNumber; if (Number.isInteger(value) && value >= 0 && value <= 999999) updateCombatHp(actor.id, value) }} />
          <div className="action-row initiative-actions">
            <span className="muted inline"><Heart size={14} /> {maxHp} max HP</span>
            <button className="btn" aria-label={`Add condition to ${name}`} onClick={() => setConditionFor(actor.id)}><Plus size={15} /> Condition</button>
            <button className="icon-btn" aria-label={`Remove ${name}`} onClick={() => updateEncounter((current) => removeCombatant(current, actor.id))}><Trash2 size={15} /></button>
          </div>
          {!!actor.statuses.length && <div className="timed-conditions">{actor.statuses.map(({ conditionId, rounds }) => <button className="tag timed-condition" title="Remove condition" onClick={() => patch(actor.id, { statuses: actor.statuses.filter((status) => status.conditionId !== conditionId) })} key={conditionId}>{statusNames.get(conditionId)} · {rounds} {rounds === 1 ? 'round' : 'rounds'} ×</button>)}</div>}
        </li>
      })}</ol>
    </section>
    {showCreator && <CustomMonsterForm close={() => setShowCreator(false)} onSave={(id) => { setMonsterSource('custom'); setMonsterId(id); setQuery(''); setShowCreator(false) }} />}
    {confirmReset && <Modal title="Reset encounter?" close={() => setConfirmReset(false)}><p>This clears combatants, turns, and timed conditions. Current character HP is not reverted.</p><div className="dialog-actions"><button className="btn" onClick={() => setConfirmReset(false)}>Cancel</button><button className="btn destructive" onClick={() => { updateEncounter(emptyEncounter); setConfirmReset(false) }}>Reset combat</button></div></Modal>}
    {conditionActor && <Modal title={`Add condition to ${displayName(conditionActor)}`} close={() => setConditionFor(undefined)}>
      <form className="phase-form" onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const conditionId = valueOf(data, 'Condition')
        const rounds = Number(valueOf(data, 'Rounds'))
        if (!statusNames.has(conditionId) || !Number.isInteger(rounds) || rounds < 1 || rounds > 999) return
        patch(conditionActor.id, { statuses: [...conditionActor.statuses.filter((status) => status.conditionId !== conditionId), { conditionId, rounds }] })
        setConditionFor(undefined)
      }}>
        <label className="field">Condition<select aria-label="Condition" name="Condition" required>{conditionEntries.map(({ index, name }) => <option key={index} value={index}>{name}</option>)}</select></label>
        <Field label="Rounds" type="number" min={1} max={999} defaultValue={1} required />
        <div className="dialog-actions"><button className="btn" type="button" onClick={() => setConditionFor(undefined)}>Cancel</button><button className="btn primary">Apply condition</button></div>
      </form>
    </Modal>}
  </>
}
