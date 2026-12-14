import { useState, type FormEvent } from 'react'
import Markdown from 'react-markdown'
import { BookOpen, FileText, MapPin, Pencil, Plus, Scroll, Trash2, Users } from 'lucide-react'
import { campaignSchema, noteKinds, noteSchema, type CampaignNote, type NoteKind, type NotebookScope } from '../campaign'
import { useLedger } from '../store'
import { downloadPacket, exportHandout } from '../transfer'
import { visibleCampaigns } from '../role'
import { Field, Modal, valueOf } from './PhaseTwoFields'

export function MarkdownText({ children }: { children: string }) {
  return <div className="markdown"><Markdown skipHtml disallowedElements={['img']}>{children}</Markdown></div>
}

const noteIcons = { Sessions: FileText, NPCs: Users, Locations: MapPin, Quests: Scroll }

export function Notebook({ scope }: { scope: NotebookScope }) {
  const campaigns = useLedger((state) => visibleCampaigns(state.role, scope, state))
  const saveCampaign = useLedger((state) => state.saveCampaign)
  const deleteCampaign = useLedger((state) => state.deleteCampaign)
  const navigate = useLedger((state) => state.navigate)
  const [campaignId, setCampaignId] = useState('')
  const [kind, setKind] = useState<NoteKind>('Sessions')
  const [noteId, setNoteId] = useState('')
  const [preview, setPreview] = useState(true)
  const [dialog, setDialog] = useState<'new-campaign' | 'edit-campaign' | 'new-note' | 'rename-note' | 'delete-campaign' | 'delete-note' | 'handout'>()
  const [error, setError] = useState('')
  const campaign = campaigns.find(({ id }) => id === campaignId) ?? campaigns[0]
  const notes = campaign?.notes.filter((note) => note.kind === kind) ?? []
  const note = notes.find(({ id }) => id === noteId) ?? notes[0]
  function open(next: typeof dialog) { setError(''); setDialog(next) }
  function updateNote(entry: CampaignNote) {
    if (campaign) saveCampaign(scope, { ...campaign, notes: campaign.notes.some(({ id }) => id === entry.id)
      ? campaign.notes.map((current) => current.id === entry.id ? entry : current) : [...campaign.notes, entry] })
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = valueOf(new FormData(event.currentTarget), 'Name')
    if (dialog === 'new-campaign' || dialog === 'edit-campaign') {
      const parsed = campaignSchema.safeParse({ id: dialog === 'edit-campaign' ? campaign?.id : crypto.randomUUID(), name, notes: dialog === 'edit-campaign' ? campaign?.notes : [] })
      if (!parsed.success) { setError('Enter a valid campaign name.'); return }
      saveCampaign(scope, parsed.data)
      setCampaignId(parsed.data.id)
    } else {
      const parsed = noteSchema.safeParse({ id: dialog === 'rename-note' ? note?.id : crypto.randomUUID(), kind, title: name, markdown: dialog === 'rename-note' ? note?.markdown : '' })
      if (!parsed.success) { setError('Enter a valid note title.'); return }
      updateNote(parsed.data)
      setNoteId(parsed.data.id)
      if (dialog === 'new-note') setPreview(false)
    }
    setDialog(undefined)
  }
  const deleting = dialog === 'delete-campaign' || dialog === 'delete-note'
  const titles = { 'new-campaign': 'New campaign', 'edit-campaign': 'Rename campaign', 'new-note': `New ${kind === 'NPCs' ? 'NPC' : kind.slice(0, -1).toLowerCase()}`, 'rename-note': 'Rename note', 'delete-campaign': 'Delete campaign?', 'delete-note': 'Delete note?', handout: 'Export Handout JSON' }
  return <>
    <header className="compendium-hero dm-hero"><p className="eyebrow"><BookOpen size={15} /> THE CAMPAIGN ARCHIVE</p><h1>{scope === 'dm' ? 'DM' : 'Player'} Campaign Notebook</h1><p>{scope === 'dm' ? 'Keep private campaign prep in Markdown.' : 'Keep session recaps, discovered NPCs, locations, and quest leads in Markdown.'}</p></header>
    <div className="dm-toolbar">
      <label className="field dm-grow">Campaign<select aria-label="Campaign" value={campaign?.id ?? ''} onChange={(e) => { setCampaignId(e.target.value); setNoteId(''); setPreview(true) }}>
        {!campaign && <option value="">No campaigns</option>}{campaigns.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <button className="btn primary" onClick={() => open('new-campaign')}><Plus size={16} /> New campaign</button>
      {scope === 'player' && <button className="btn" onClick={() => navigate('transfer')}>Import handout or notes</button>}
      {campaign && <><button className="icon-btn" title="Rename campaign" aria-label="Rename campaign" onClick={() => open('edit-campaign')}><Pencil size={16} /></button><button className="icon-btn" title="Delete campaign" aria-label="Delete campaign" onClick={() => open('delete-campaign')}><Trash2 size={16} /></button></>}
    </div>
    {campaign ? <>
      <nav className="tabs" aria-label="Notebook sections">{noteKinds.map((value) => {
        const Icon = noteIcons[value]
        return <button key={value} aria-pressed={kind === value} onClick={() => { setKind(value); setNoteId(''); setPreview(true) }}><Icon size={16} /> {value}</button>
      })}</nav>
      <div className="panel section note-panel">
        <div className="dm-toolbar note-select"><label className="field dm-grow">Note<select aria-label="Note" value={note?.id ?? ''} onChange={(e) => { setNoteId(e.target.value); setPreview(true) }}>
          {!note && <option value="">No {kind.toLowerCase()} yet</option>}{notes.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
        </select></label><button className="btn" onClick={() => open('new-note')}><Plus size={16} /> {titles['new-note']}</button></div>
        {note ? <>
          <div className="section-header"><h2>{note.title}</h2><div className="action-row"><button className="icon-btn" title="Rename note" aria-label="Rename note" onClick={() => open('rename-note')}><Pencil size={15} /></button><button className="icon-btn" title="Delete note" aria-label="Delete note" onClick={() => open('delete-note')}><Trash2 size={15} /></button></div></div>
          <div className="note-mode" role="group" aria-label="Note mode"><button className="btn" aria-pressed={!preview} onClick={() => setPreview(false)}>Edit Markdown</button><button className="btn" aria-pressed={preview} onClick={() => setPreview(true)}>Preview Markdown</button></div>
          {scope === 'dm' && <button className="btn" onClick={() => open('handout')}>Export Handout JSON</button>}
          {preview ? note.markdown ? <MarkdownText>{note.markdown}</MarkdownText> : <p className="muted">This note is empty.</p>
            : <label className="field">Markdown<textarea rows={14} value={note.markdown} placeholder="# Session recap" onChange={(e) => updateNote({ ...note, markdown: e.target.value })} /></label>}
        </> : <div className="small-empty"><FileText size={22} /><strong>No {kind.toLowerCase()} yet</strong><p>Add a note to start this section.</p></div>}
      </div>
    </> : <div className="panel section small-empty"><BookOpen size={25} /><strong>Create a campaign to organize your notes.</strong></div>}
    {dialog && <Modal title={titles[dialog]} close={() => setDialog(undefined)}>
      {deleting ? <>
        <p>{dialog === 'delete-campaign' ? 'This permanently deletes the campaign and its notes.' : 'This permanently deletes the selected note.'}</p>
        <div className="dialog-actions"><button className="btn" onClick={() => setDialog(undefined)}>Cancel</button><button className="btn destructive" onClick={() => {
          if (campaign && dialog === 'delete-campaign') deleteCampaign(scope, campaign.id)
          if (campaign && note && dialog === 'delete-note') saveCampaign(scope, { ...campaign, notes: campaign.notes.filter(({ id }) => id !== note.id) })
          setDialog(undefined)
        }}>Delete</button></div>
      </> : dialog === 'handout' && campaign && note ? <form className="phase-form" onSubmit={(event) => {
        event.preventDefault()
        downloadPacket(exportHandout(campaign, note, new FormData(event.currentTarget).has('strip'), useLedger.getState().role))
        setDialog(undefined)
      }}>
        <p>Share only this note. Mark private Markdown with <code>:::secret</code> or <code>:::dm</code> on its own line, then end the section with <code>:::</code> on its own line.</p>
        <label className="check-row"><input type="checkbox" name="strip" defaultChecked /> Strip secret and DM-tagged sections</label>
        <div className="dialog-actions"><button type="button" className="btn" onClick={() => setDialog(undefined)}>Cancel</button><button className="btn primary">Download handout</button></div>
      </form> : <form className="phase-form" onSubmit={submit}>
        <Field label="Name" required maxLength={200} defaultValue={dialog === 'edit-campaign' ? campaign?.name : dialog === 'rename-note' ? note?.title : ''} />
        {error && <p className="danger" role="alert">{error}</p>}
        <div className="dialog-actions"><button className="btn" type="button" onClick={() => setDialog(undefined)}>Cancel</button><button className="btn primary">Save</button></div>
      </form>}
    </Modal>}
  </>
}
