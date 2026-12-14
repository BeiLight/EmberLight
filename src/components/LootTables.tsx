import { useMemo, useState, type FormEvent } from 'react'
import { Backpack, Clipboard, Dice5, Gift, Pencil, Plus, Trash2 } from 'lucide-react'
import { customEquipment } from '../custom'
import { checkRanges, currencyFormula, dieSides, lootDice, lootTableSchema, rangeLabel, rollLoot, sortRanges, type LootRow, type LootTable } from '../loot'
import { equipment, type Equipment } from '../srd'
import { effectiveEntry } from '../srdOverrides'
import { useLedger } from '../store'
import { Field, Modal, Select, valueOf } from './PhaseTwoFields'

type DraftRow = LootRow & { key: string }
const draft = (row: LootRow): DraftRow => ({ ...row, key: crypto.randomUUID() })
const optionalNumber = (value: number) => Number.isFinite(value) ? value : ''
type Result = ReturnType<typeof rollLoot> & { id: string; die: LootTable['die']; tableName: string; assigned?: string; copied?: string }

function RangeStatus({ table }: { table: Pick<LootTable, 'die' | 'rows'> }) {
  const { gaps, overlaps, invalid } = checkRanges(table.die, table.rows)
  return <div className="range-status" aria-live="polite">
    {!!invalid.length && <p className="danger">Invalid bounds in rows {invalid.join(', ')}. Use integers between 1 and {dieSides(table.die)} with min ≤ max.</p>}
    {!!gaps.length && <p className="range-warning">Gaps: {gaps.join(', ')}</p>}
    {!!overlaps.length && <p className="range-warning">Overlapping ranges: {overlaps.join(', ')}</p>}
    {!gaps.length && !overlaps.length && !invalid.length && <p className="range-ok">Every roll has exactly one result.</p>}
  </div>
}

function LootEditor({ table, items, saved, close }: { table?: LootTable; items: Equipment[]; saved: (table: LootTable) => void; close: () => void }) {
  const [die, setDie] = useState<LootTable['die']>(table?.die ?? 'd100')
  const [rows, setRows] = useState<DraftRow[]>(table?.rows.map(draft) ?? [])
  const [error, setError] = useState('')
  function update(key: string, change: Partial<LootRow>) { setRows(rows.map((row) => row.key === key ? { ...row, ...change } : row)) }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = lootTableSchema.safeParse({ id: table?.id ?? crypto.randomUUID(), name: valueOf(new FormData(event.currentTarget), 'Table name'), die, rows })
    if (!parsed.success) { setError(parsed.error.issues[0].message); return }
    saved(parsed.data)
  }
  return <form className="phase-form" onSubmit={submit} noValidate>
    <div className="field-grid"><Field label="Table name" required maxLength={200} defaultValue={table?.name} /><Select label="Die type" values={lootDice} value={die} onChange={(value) => setDie(value as LootTable['die'])} /></div>
    <RangeStatus table={{ die, rows }} />
    <div className="action-row">
      <button type="button" className="btn" onClick={() => setRows(sortRanges(rows))}>Auto-Sort by Range</button>
      <button type="button" className="btn" onClick={() => {
        const start = Math.min(dieSides(die), Math.max(0, ...rows.map(({ max }) => Number.isFinite(max) ? max : 0)) + 1)
        setRows([...rows, draft({ min: start, max: start, reward: { kind: 'text', text: '' } })])
      }}><Plus size={16} /> Add row</button>
    </div>
    {rows.map(({ key, min, max, reward }, index) => <fieldset className="loot-row-edit" key={key}>
      <legend>Row {index + 1}</legend>
      <div className="loot-row-fields">
        <Field label={`Min ${index + 1}`} type="number" min={1} max={dieSides(die)} value={optionalNumber(min)} onChange={(e) => update(key, { min: e.target.valueAsNumber })} />
        <Field label={`Max ${index + 1}`} type="number" min={1} max={dieSides(die)} value={optionalNumber(max)} onChange={(e) => update(key, { max: e.target.valueAsNumber })} />
        <label className="field">Reward type {index + 1}<select aria-label={`Reward type ${index + 1}`} value={reward.kind} onChange={(e) => update(key, { reward: e.target.value === 'item' ? { kind: 'item', itemId: '' } : { kind: 'text', text: '' } })}><option value="text">Text / currency</option><option value="item">Compendium item</option></select></label>
        <button type="button" className="icon-btn" aria-label={`Remove row ${index + 1}`} onClick={() => setRows(rows.filter((row) => row.key !== key))}><Trash2 size={15} /></button>
      </div>
      {reward.kind === 'item' ? <label className="field">Item {index + 1}<select aria-label={`Item ${index + 1}`} value={reward.itemId} onChange={(e) => update(key, { reward: { kind: 'item', itemId: e.target.value } })}><option value="">Select SRD or custom gear…</option>{items.map(({ index, name }) => <option key={index} value={index}>{name}</option>)}</select></label>
        : <Field label={`Reward ${index + 1}`} value={reward.text} placeholder="e.g. 2d6 GP or Silver signet ring" onChange={(e) => update(key, { reward: { kind: 'text', text: e.target.value } })} />}
    </fieldset>)}
    {error && <p className="danger" role="alert">{error}</p>}
    <div className="dialog-actions"><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary">Save table</button></div>
  </form>
}

export function LootTables() {
  const { lootTables, dmCampaignNotes, customItems, activeId, characters, saveLootTable, deleteLootTable, assignLoot, appendSession, overrides } = useLedger()
  const [tableId, setTableId] = useState('')
  const [sessionId, setSessionId] = useState('')
  const [count, setCount] = useState(2)
  const [results, setResults] = useState<Result[]>([])
  const [editing, setEditing] = useState<'new' | 'edit'>()
  const [deleting, setDeleting] = useState(false)
  const [message, setMessage] = useState('')
  const sorted = useMemo(() => [...lootTables].sort((a, b) => a.name.localeCompare(b.name)), [lootTables])
  const items = useMemo(() => [...equipment.map((entry) => effectiveEntry('equipment', entry, overrides)), ...customItems.map(customEquipment)].sort((a, b) => a.name.localeCompare(b.name)), [customItems, overrides])
  const names = useMemo(() => new Map(items.map(({ index, name }) => [index, name])), [items])
  const table = sorted.find(({ id }) => id === tableId) ?? sorted[0]
  const sessions = dmCampaignNotes.flatMap((campaign) => campaign.notes.filter(({ kind }) => kind === 'Sessions').map((note) => ({ campaign, note, key: JSON.stringify([campaign.id, note.id]) })))
  const session = sessions.find(({ key }) => key === sessionId) ?? sessions[0]
  const active = characters.find(({ id }) => id === activeId)
  const describe = ({ reward }: LootRow) => reward.kind === 'item' ? names.get(reward.itemId) ?? 'Missing item' : reward.text
  function roll(times: number) {
    if (!table) return
    setMessage('')
    setResults(Array.from({ length: times }, () => ({ ...rollLoot(table), tableName: table.name, die: table.die, id: crypto.randomUUID() })))
  }
  function send(result: Result) {
    if (!result.row || result.assigned) return
    const outcome = assignLoot(result.row.reward)
    if (outcome.ok) setResults((current) => current.map((entry) => entry.id === result.id ? { ...entry, assigned: outcome.message } : entry))
    setMessage(outcome.message)
  }
  function copy(result: Result) {
    if (!result.row || !session) return
    const description = describe(result.row)
    const line = `- Loot — ${result.tableName} (${result.die} rolled ${result.dieRoll}): ${description}`
    if (!appendSession(session.campaign.id, session.note.id, line)) { setMessage('That session no longer exists.'); return }
    setResults((current) => current.map((entry) => entry.id === result.id ? { ...entry, copied: session.note.title } : entry))
    setMessage(`Added loot to ${session.note.title}.`)
    void navigator.clipboard?.writeText(line).catch(() => undefined)
  }
  function select(id: string) { setTableId(id); setResults([]); setMessage('') }
  return <>
    <header className="compendium-hero dm-hero"><p className="eyebrow"><Gift size={15} /> TREASURE LEDGER</p><h1>Loot Tables</h1><p>Roll classic dice ranges and assign gear, coins, or finds in one click.</p></header>
    <div className="dm-toolbar">
      <label className="field dm-grow">Loot table<select aria-label="Loot table" value={table?.id ?? ''} onChange={(e) => select(e.target.value)}>{!table && <option value="">No tables</option>}{sorted.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
      <button className="btn primary" onClick={() => setEditing('new')}><Plus size={16} /> New table</button>
      {table && <><button className="icon-btn" aria-label="Edit table" title="Edit table" onClick={() => setEditing('edit')}><Pencil size={16} /></button><button className="icon-btn" aria-label="Delete table" title="Delete table" onClick={() => setDeleting(true)}><Trash2 size={16} /></button></>}
    </div>
    {table ? <>
      <section className="panel section">
        <div className="section-header"><h2>{table.name} <span className="count">{table.die}</span></h2></div>
        <RangeStatus table={table} />
        <div className="loot-range-list">{table.rows.map((row, index) => <div key={index}><span className="loot-range">{rangeLabel(row.min, row.max)}</span><span>{describe(row)}</span></div>)}</div>
        <div className="dm-toolbar">
          <button className="btn primary" onClick={() => roll(1)}><Dice5 size={16} /> Roll 1x</button>
          <Field label="Number of rolls" type="number" min={1} max={100} value={optionalNumber(count)} onChange={(e) => setCount(e.target.valueAsNumber)} />
          <button className="btn" disabled={!Number.isInteger(count) || count < 1 || count > 100} onClick={() => roll(count)}>Roll N times</button>
        </div>
      </section>
      <section className="panel section">
        <div className="section-header"><h2>Roll Results <span className="count">{results.length}</span></h2></div>
        <p className="muted">Inventory destination: {active?.playerData.name || 'No active character'}</p>
        <label className="field session-select">Session destination<select aria-label="Session destination" value={session?.key ?? ''} onChange={(e) => setSessionId(e.target.value)}>{!session && <option value="">Create a session in the Notebook</option>}{sessions.map(({ key, campaign, note }) => <option key={key} value={key}>{campaign.name} — {note.title}</option>)}</select></label>
        {!results.length && <p className="muted fine-print">Roll the selected table to see its results.</p>}
        {results.map((result) => <div className="loot-result" key={result.id}>
          <div className="loot-result-title"><span className="loot-range">{result.die} → {result.dieRoll}</span><strong>{result.row ? describe(result.row) : result.ambiguous ? 'Overlapping ranges — no unique result' : 'No matching range'}</strong></div>
          {result.row && <div className="action-row">
            <button className="btn" disabled={!active || !!result.assigned} onClick={() => send(result)}><Backpack size={15} /> Send to Character Inventory</button>
            <button className="btn" disabled={!session || !!result.copied} onClick={() => copy(result)}><Clipboard size={15} /> Copy to Session Notes</button>
          </div>}
          {result.assigned && <p className="range-ok">{result.assigned}</p>}
          {result.copied && <p className="range-ok">Added to {result.copied}.</p>}
          {result.row?.reward.kind === 'text' && currencyFormula(result.row.reward.text) && !result.assigned && <small className="muted">Coins are rolled when sent to inventory.</small>}
        </div>)}
        <span className="sr-only" role="status">{message}</span>
      </section>
    </> : <div className="panel section small-empty"><Gift size={25} /><strong>No loot tables. Create one to get started.</strong></div>}
    {editing && <Modal wide title={editing === 'new' ? 'New loot table' : 'Edit loot table'} close={() => setEditing(undefined)}>
      <LootEditor items={items} table={editing === 'edit' ? table : undefined} close={() => setEditing(undefined)} saved={(next) => { saveLootTable(next); select(next.id); setEditing(undefined) }} />
    </Modal>}
    {deleting && table && <Modal title={`Delete ${table.name}?`} close={() => setDeleting(false)}>
      <p>This removes the table, not any rewards already assigned.</p><div className="dialog-actions"><button className="btn" onClick={() => setDeleting(false)}>Cancel</button><button className="btn destructive" onClick={() => { deleteLootTable(table.id); select(''); setDeleting(false) }}>Delete table</button></div>
    </Modal>}
  </>
}
