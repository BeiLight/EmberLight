import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import { Archive, Download, FileJson, Upload } from 'lucide-react'
import { equipment, spells } from '../srd'
import { useLedger } from '../store'
import { applyPacket, downloadPacket, exportBackup, exportCharacter, exportLoot, exportShop, exportWorld, playerDiff, readPacket, type Packet, type PlayerRequest } from '../transfer'
import { allowsPacket, visibleCharacter } from '../role'
import { CheckField, Modal, Select, TextArea, valueOf } from './PhaseTwoFields'

const packetNames = { backup: 'Full database backup', character: 'Character sheet', content: 'Custom item/spell pack', shop: 'Shop preset', request: 'Player Request', loot: 'Loot table', world: 'Export DM World Pack', handout: 'Handout', 'player-notebook': 'Player Notebook packet' } as const

function PacketReview({ packet, apply, close, imported }: { packet: Packet; apply: (targetId?: string) => Promise<void>; close: () => void; imported: (message: string) => void }) {
  const { characters: rawCharacters, customItems, customSpells, shops, lootTables, role } = useLedger()
  const characters = rawCharacters.map((character) => visibleCharacter(character, role))
  const match = packet.kind === 'character' ? characters.find(({ id }) => id === packet.data.character.id) : undefined
  const [targetId, setTargetId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const local = match ?? characters.find(({ id }) => id === targetId)
  const differences = packet.kind === 'character' ? playerDiff(packet.data.character, local) : []
  const requests = packet.kind === 'request' ? packet.data : null
  const playerCampaigns = packet.kind === 'character' || packet.kind === 'player-notebook' ? packet.data.playerCampaignNotes
    : packet.kind === 'handout' ? [packet.data.campaign] : []
  async function confirm() {
    if (packet.kind === 'request') return
    setBusy(true)
    setError('')
    try {
      await apply(local?.id)
      imported(packet.kind === 'backup' ? 'Database backup restored.' : packet.kind === 'world' ? 'DM World Pack imported.' : `${packetNames[packet.kind]} imported.`)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Import failed.')
    } finally {
      setBusy(false)
    }
  }
  return <Modal wide title={`Review ${packet.kind === 'world' ? 'DM World Pack' : packetNames[packet.kind]}`} close={() => { if (!busy) close() }}>
    {packet.kind === 'backup' && <>
      <p className="danger">Restoring replaces all of this browser’s Ember Ledger data, including DM notes and roll history. Export your current backup first if you want to keep it.</p>
      <p>{packet.data.characters.length} characters · {packet.data.customItems.length} custom items · {packet.data.customSpells.length} custom spells · {packet.data.shops.length} shops · {packet.data.rolls.length} rolls</p>
      <p>{packet.data.lootTables?.length ?? 0} loot tables · {packet.data.playerCampaignNotes.length} player campaigns · {packet.data.dmCampaignNotes.length} DM campaigns · {packet.data.customMonsters.length} custom monsters</p>
    </>}
    {!!playerCampaigns.length && <><p>These notes merge into the Player Campaign Notebook only. DM campaigns are not changed.</p>
      <ul className="request-list">{playerCampaigns.map(({ id, name, notes }) => <li key={id}>{name}: {notes.map(({ title }) => title).join(', ') || 'No notes'}</li>)}</ul></>}
    {packet.kind === 'character' && <>
      <p><strong>Incoming character:</strong> {packet.data.character.playerData.name || 'Unnamed character'} · Level {packet.data.character.playerData.level}</p>
      {match ? <p>Matched the local character <strong>{match.playerData.name}</strong> by ID.</p> : <>
        <p>No character matched this ID. Create a new character or select a local character to update.</p>
        <label className="field">Import destination<select aria-label="Import destination" value={targetId} onChange={(e) => setTargetId(e.target.value)}>
          <option value="">Import as new character</option>{characters.map(({ id, playerData }) => <option key={id} value={id}>{playerData.name || 'Unnamed character'} · {id.slice(0, 8)}</option>)}
        </select></label>
      </>}
      <p>{local ? 'Only player data is replaced. Local DM notes and the local character ID are preserved.' : 'The new character starts with blank DM notes.'} Referenced custom content is added only if its ID is not already local.</p>
      <h3>Player data changes</h3>
      <div className="diff-list">{differences.length ? differences.map(({ key, before, after }) => <details key={key}>
        <summary>{key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())}</summary>
        <div className="diff-columns"><div><span>Local</span><pre>{before === undefined ? '—' : JSON.stringify(before, null, 2)}</pre></div><div><span>Incoming</span><pre>{JSON.stringify(after, null, 2)}</pre></div></div>
      </details>) : <p>No changes detected.</p>}</div>
    </>}
    {packet.kind === 'content' && <><p>{packet.data.customItems.length} custom items · {packet.data.customSpells.length} custom spells</p><p>Matching custom IDs are replaced. All other entries are kept.</p><p>{[...packet.data.customItems, ...packet.data.customSpells].filter((entry) => customItems.some(({ id }) => id === entry.id) || customSpells.some(({ id }) => id === entry.id)).map(({ name }) => name).join(', ') || 'No existing names to replace.'}</p></>}
    {packet.kind === 'shop' && <><p><strong>{packet.data.shop.name}</strong> · {packet.data.shop.items.length} explicitly stocked items · {packet.data.shop.tags.length} tag filters</p><p>{shops.some(({ id }) => id === packet.data.shop.id) ? 'This replaces the local shop with the same ID, including its available stock.' : 'This adds a new merchant with its recorded stock.'} Existing custom item definitions are not overwritten.</p></>}
    {packet.kind === 'loot' && <><p><strong>{packet.data.table.name}</strong> · {packet.data.table.die} · {packet.data.table.rows.length} entries</p><p>{lootTables.some(({ id }) => id === packet.data.table.id) ? 'This replaces the local loot table with the same ID.' : 'This adds a new loot table.'} Existing custom item definitions are not overwritten.</p></>}
    {packet.kind === 'world' && <>
      <p>{packet.data.customItems.length} custom items · {packet.data.customSpells.length} custom spells · {packet.data.shops.length} shops · {packet.data.srdOverrides.filter(({ group }) => role === 'dm' || group !== 'monsters').length} visible SRD edits</p>
      <p>Matching IDs are replaced. All other local records, characters, and campaign notes are kept.</p>
      <ul className="request-list">{[...packet.data.customItems, ...packet.data.customSpells, ...packet.data.shops].map(({ id, name }, index) => <li key={`${id}:${index}`}>{name}</li>)}</ul>
    </>}
    {requests && <><p><strong>Requested for:</strong> {requests.characterName || 'Unnamed character'} ({requests.characterId})</p><p>{requests.note || 'No note included.'}</p><ul className="request-list">{requests.entries.map((entry, index) => <li key={index}>{entry.quantity} × {entry.name} <span className="muted">({entry.kind})</span></li>)}</ul><p>Review only. Opening a request does not grant items or spells or spend coins.</p></>}
    {error && <div role="alert" className="danger">{error}</div>}
    <div className="dialog-actions"><button className="btn" disabled={busy} onClick={close}>{requests ? 'Close review' : 'Cancel'}</button>{!requests && <button className={`btn ${packet.kind === 'backup' ? 'destructive' : 'primary'}`} disabled={busy} onClick={() => void confirm()}>{packet.kind === 'backup' ? 'Restore backup' : 'Confirm import'}</button>}</div>
  </Modal>
}

function RequestFields({ entries, setEntries }: { entries: PlayerRequest['entries']; setEntries: (entries: PlayerRequest['entries']) => void }) {
  const { customItems, customSpells } = useLedger()
  const [picked, setPicked] = useState('')
  const [query, setQuery] = useState('')
  const choices = useMemo(() => [
    ...[...equipment.map(({ index, name }) => ({ id: index, name })), ...customItems].map(({ id, name }) => ({ id, name, kind: 'item' as const, quantity: 1 })),
    ...[...spells.map(({ index, name }) => ({ id: index, name })), ...customSpells].map(({ id, name }) => ({ id, name, kind: 'spell' as const, quantity: 1 })),
  ].sort((a, b) => a.name.localeCompare(b.name)), [customItems, customSpells])
  const key = (entry: PlayerRequest['entries'][number]) => `${entry.kind}:${entry.id}`
  const options = choices.filter((entry) => entry.name.toLowerCase().includes(query.trim().toLowerCase()) && !entries.some((selected) => key(selected) === key(entry)))
  const selected = options.find((entry) => key(entry) === picked)
  return <>
    <p className="muted">Request equipment or spells from the compendium. The packet does not modify the receiving ledger.</p>
    <label className="field">Search request entries<input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setPicked('') }} /></label>
    <div className="action-row aligned-fields">
      <label className="field flex-1">Request entry<select aria-label="Request entry" value={picked} onChange={(e) => setPicked(e.target.value)}><option value="">Select an item or spell…</option>{options.map((entry) => <option key={key(entry)} value={key(entry)}>{entry.name} ({entry.kind})</option>)}</select></label>
      <button type="button" className="btn" disabled={!selected} onClick={() => { if (selected) setEntries([...entries, selected]); setPicked('') }}>Add request entry</button>
    </div>
    <div className="transfer-selection">{entries.map((entry, index) => <div className="stock-edit" key={key(entry)}>
      <span>{entry.name} <small className="muted">({entry.kind})</small></span>
      <label className="field">Quantity<input type="number" min={1} max={99999} step={1} required defaultValue={entry.quantity} name={`request-quantity:${index}`} /></label>
      <button type="button" className="btn" onClick={() => setEntries(entries.filter((current) => key(current) !== key(entry)))}>Remove</button>
    </div>)}</div>
    <TextArea label="Request note" placeholder="e.g. Please approve these supplies for the next session." />
  </>
}

export function Transfer() {
  const { activeId, characters: rawCharacters, customItems, customSpells, shops, lootTables, playerCampaignNotes, role, flush, load } = useLedger()
  const characters = rawCharacters.map((character) => visibleCharacter(character, role))
  const formats = (Object.keys(packetNames) as Packet['kind'][]).filter((kind) => kind !== 'handout' && allowsPacket(role, kind, 'export')).map((kind) => packetNames[kind])
  const [format, setFormat] = useState<typeof packetNames[Packet['kind']]>(role === 'dm' ? 'Full database backup' : 'Character sheet')
  const [characterId, setCharacterId] = useState(activeId ?? characters[0]?.id ?? '')
  const [shopId, setShopId] = useState(shops[0]?.id ?? '')
  const [lootId, setLootId] = useState(lootTables[0]?.id ?? '')
  const [requestEntries, setRequestEntries] = useState<PlayerRequest['entries']>([])
  const [packet, setPacket] = useState<Packet>()
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const character = characters.find(({ id }) => id === characterId)
  const shop = shops.find(({ id }) => id === shopId)
  const loot = lootTables.find(({ id }) => id === lootId)
  const review = packet?.kind === 'world' && role === 'player'
    ? { ...packet, data: { ...packet.data, srdOverrides: packet.data.srdOverrides.filter(({ group }) => group !== 'monsters') } }
    : packet
  async function exportFile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setError(''); setStatus(''); setBusy(true)
    try {
      const envelope = { format: 'ember-ledger', version: 1 } as const
      let packet: Packet
      if (format === 'Full database backup') { await flush(); packet = await exportBackup(role) }
      else if (format === 'Export DM World Pack') { await flush(); packet = await exportWorld(role) }
      else if (format === 'Character sheet' && character) packet = exportCharacter(character, customItems, customSpells, playerCampaignNotes)
      else if (format === 'Player Notebook packet') packet = { ...envelope, kind: 'player-notebook', data: { playerCampaignNotes } }
      else if (format === 'Shop preset' && shop) packet = exportShop(shop, customItems)
      else if (format === 'Loot table' && loot) packet = exportLoot(loot, customItems)
      else if (format === 'Custom item/spell pack') {
        const items = customItems.filter(({ id }) => form.has(`pack-item:${id}`))
        const spells = customSpells.filter(({ id }) => form.has(`pack-spell:${id}`))
        if (!items.length && !spells.length) throw new Error('Select at least one custom item or spell.')
        packet = { ...envelope, kind: 'content', data: { customItems: items, customSpells: spells } }
      } else if (format === 'Player Request' && character) {
        const entries = requestEntries.map((entry, index) => ({ ...entry, quantity: Number(valueOf(form, `request-quantity:${index}`)) }))
        if (!entries.length) throw new Error('Select at least one item or spell to request.')
        packet = { ...envelope, kind: 'request', data: { characterId: character.id, characterName: character.playerData.name, note: valueOf(form, 'Request note'), entries } }
      } else throw new Error('Select a record to export.')
      downloadPacket(packet)
      setStatus(`${packetNames[packet.kind]} downloaded.`)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Export failed.')
    } finally { setBusy(false) }
  }
  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError(''); setStatus(''); setBusy(true)
    try {
      const imported = readPacket(JSON.parse(await file.text()))
      if (!allowsPacket(role, imported.kind, 'import')) throw new Error('This import requires DM Mode.')
      setPacket(imported)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not read this JSON file.')
    } finally { setBusy(false) }
  }
  return <>
    <header className="compendium-hero"><p className="eyebrow"><Archive size={15} /> THE BACKUP VAULT</p><h1>JSON Manager</h1><p>Back up this ledger or exchange selected records by file. Nothing is uploaded.</p></header>
    <div className="phase-grid">
      <section className="panel section">
        <h2><Download size={18} /> Export JSON</h2>
        <form className="phase-form" onSubmit={(e) => void exportFile(e)}>
          <Select label="Export format" values={formats} value={format} onChange={(value) => { setFormat(value as typeof format); setStatus(''); setError('') }} />
          {format === 'Full database backup' && <p className="muted">Includes all saved data, including private DM notes. Keep this file somewhere safe.</p>}
          {(format === 'Character sheet' || format === 'Player Request') && <label className="field">Character<select aria-label="Character" value={characterId} onChange={(e) => setCharacterId(e.target.value)}>
            <option value="">Select a character…</option>{characters.map(({ id, playerData }) => <option key={id} value={id}>{playerData.name || 'Unnamed character'}</option>)}
          </select></label>}
          {format === 'Character sheet' && <p className="muted">Exports player data and referenced custom content. DM notes are never included.</p>}
          {format === 'Custom item/spell pack' && <div className="transfer-selection">
            {customItems.map(({ id, name }) => <CheckField key={`item:${id}`} label={`Item: ${name}`} name={`pack-item:${id}`} defaultChecked />)}
            {customSpells.map(({ id, name }) => <CheckField key={`spell:${id}`} label={`Spell: ${name}`} name={`pack-spell:${id}`} defaultChecked />)}
            {!customItems.length && !customSpells.length && <p className="muted">No custom content yet.</p>}
          </div>}
          {format === 'Shop preset' && <label className="field">Shop<select aria-label="Shop" value={shopId} onChange={(e) => setShopId(e.target.value)}>
            <option value="">Select a merchant…</option>{shops.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>}
          {format === 'Loot table' && <label className="field">Loot table<select aria-label="Loot table" value={lootId} onChange={(e) => setLootId(e.target.value)}>
            <option value="">Select a loot table…</option>{lootTables.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select></label>}
          {format === 'Player Request' && (character ? <RequestFields entries={requestEntries} setEntries={setRequestEntries} /> : <p className="muted">Select a character to make a request.</p>)}
          <div><button className="btn primary" disabled={busy}><Download size={16} /> Download JSON</button></div>
        </form>
      </section>
      <section className="panel section">
        <h2><Upload size={18} /> Import JSON</h2>
        <div className="phase-form">
          <p className="muted">Open an Ember Ledger backup or modular packet. Review the contents before applying any changes.</p>
          <label className="field"><span className="inline"><FileJson size={15} /> Choose JSON file</span><input type="file" aria-label="Choose JSON file" accept=".json,application/json" disabled={busy} onChange={(e) => void importFile(e)} /></label>
        </div>
      </section>
    </div>
    {status && <p className="notice" role="status">{status}</p>}
    {error && <p className="notice danger" role="alert">{error}</p>}
    {review && <PacketReview packet={review} apply={async (targetId) => {
      if (!packet || packet.kind === 'request') return
      await flush()
      await applyPacket(packet, useLedger.getState().role, targetId)
      await load()
    }} close={() => setPacket(undefined)} imported={(message) => { setPacket(undefined); setStatus(message) }} />}
  </>
}
