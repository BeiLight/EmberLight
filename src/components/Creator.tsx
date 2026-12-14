import { useState, type FormEvent } from 'react'
import { FlaskConical, Pencil, Plus, Trash2 } from 'lucide-react'
import { customItemSchema, customSpellSchema, damageTypes, schools, shopTag, type CustomItem, type CustomSpell } from '../custom'
import { denominations } from '../rules'
import { categories } from '../srd'
import { useLedger } from '../store'
import { CheckField, Field, Modal, Select, TextArea, listOf, valueOf } from './PhaseTwoFields'

function ItemForm({ item, close }: { item?: CustomItem; close: () => void }) {
  const saveItem = useLedger((state) => state.saveItem)
  const [category, setCategory] = useState<string>(item?.category ?? 'Adventuring Gear')
  const [stats, setStats] = useState(!!(item?.weapon || item?.armor))
  const [error, setError] = useState('')
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const get = (name: string) => valueOf(form, name)
    const number = (name: string) => Number(get(name))
    const optional = (name: string) => get(name) === '' ? undefined : number(name)
    const parsed = customItemSchema.safeParse({
      id: item?.id ?? crypto.randomUUID(), name: get('Name'), category, bio: get('Bio'),
      tags: listOf(form, 'Shop Tags'), weight: number('Weight (lbs)'),
      cost: { quantity: number('Cost'), unit: get('Denomination').toLowerCase() },
      weapon: stats && category === 'Weapon' ? { damage: get('Damage dice'), damageType: get('Damage type'), normalRange: number('Range (ft)'), longRange: optional('Long range (ft)'), properties: listOf(form, 'Weapon properties') } : undefined,
      armor: stats && category === 'Armor' ? { type: get('Armor type'), base: number('Base AC / shield bonus'), dexBonus: form.has('Add Dexterity modifier'), maxBonus: optional('Maximum Dexterity bonus'), strength: number('Strength required'), stealthDisadvantage: form.has('Stealth disadvantage') } : undefined,
    })
    if (!parsed.success) { setError(parsed.error.issues[0].message); return }
    if (parsed.data.tags.some((tag) => tag.startsWith('shop:') && !shopTag.test(tag))) { setError('Use shop tags like shop:blacksmith, separated by commas.'); return }
    saveItem(parsed.data)
    close()
  }
  return <form className="phase-form" onSubmit={submit}>
    <div className="field-grid">
      <Field label="Name" required maxLength={200} defaultValue={item?.name} />
      <Select label="Category" values={categories} value={category} onChange={(value) => { setCategory(value); setStats(false) }} />
      <Field label="Cost" type="number" min={0} step={1} required defaultValue={item?.cost.quantity ?? 0} />
      <Select label="Denomination" values={denominations.map((unit) => unit.toUpperCase())} defaultValue={item?.cost.unit.toUpperCase() ?? 'GP'} />
      <Field label="Weight (lbs)" type="number" min={0} max={999999} step=".01" required defaultValue={item?.weight ?? 0} />
      <Field label="Shop Tags" placeholder="shop:general, shop:magic" defaultValue={item?.tags.join(', ')} />
    </div>
    <p className="muted">Leave shop tags blank to keep the item out of every shop.</p>
    <TextArea label="Bio" defaultValue={item?.bio} />
    {(category === 'Weapon' || category === 'Armor') && <label className="check-row"><input type="checkbox" checked={stats} onChange={(e) => setStats(e.target.checked)} /> Include {category.toLowerCase()} stats</label>}
    {stats && category === 'Weapon' && <div className="field-grid">
      <Field label="Damage dice" required placeholder="1d8" defaultValue={item?.weapon?.damage} />
      <Select label="Damage type" values={damageTypes} defaultValue={item?.weapon?.damageType ?? 'Slashing'} />
      <Field label="Range (ft)" type="number" min={0} step={1} required defaultValue={item?.weapon?.normalRange ?? 5} />
      <Field label="Long range (ft)" type="number" min={0} step={1} defaultValue={item?.weapon?.longRange} />
      <Field label="Weapon properties" placeholder="Comma-separated" defaultValue={item?.weapon?.properties.join(', ')} />
    </div>}
    {stats && category === 'Armor' && <div className="field-grid">
      <Select label="Armor type" values={['Light', 'Medium', 'Heavy', 'Shield']} defaultValue={item?.armor?.type} />
      <Field label="Base AC / shield bonus" type="number" min={0} step={1} required defaultValue={item?.armor?.base ?? 10} />
      <Field label="Maximum Dexterity bonus" type="number" min={0} step={1} defaultValue={item?.armor?.maxBonus} />
      <Field label="Strength required" type="number" min={0} max={30} step={1} required defaultValue={item?.armor?.strength ?? 0} />
      <CheckField label="Add Dexterity modifier" defaultChecked={item?.armor?.dexBonus} />
      <CheckField label="Stealth disadvantage" defaultChecked={item?.armor?.stealthDisadvantage} />
    </div>}
    {error && <p role="alert" className="danger">{error}</p>}
    <div className="dialog-actions"><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary">Save item</button></div>
  </form>
}

function SpellForm({ spell, close }: { spell?: CustomSpell; close: () => void }) {
  const saveSpell = useLedger((state) => state.saveSpell)
  const [error, setError] = useState('')
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const get = (name: string) => valueOf(form, name)
    const parsed = customSpellSchema.safeParse({
      id: spell?.id ?? crypto.randomUUID(), name: get('Name'), school: get('School'), level: Number(get('Level')),
      castingTime: get('Casting time'), range: get('Range'), components: get('Components'), duration: get('Duration'),
      concentration: form.has('Concentration'), description: get('Description'),
    })
    if (!parsed.success) { setError(parsed.error.issues[0].message); return }
    saveSpell(parsed.data)
    close()
  }
  return <form className="phase-form" onSubmit={submit}>
    <div className="field-grid">
      <Field label="Name" required maxLength={200} defaultValue={spell?.name} />
      <Field label="Level" required type="number" min={0} max={9} step={1} defaultValue={spell?.level ?? 0} />
      <Select label="School" values={schools} defaultValue={spell?.school} />
      <Field label="Casting time" required maxLength={200} defaultValue={spell?.castingTime} />
      <Field label="Range" required maxLength={200} defaultValue={spell?.range} />
      <Field label="Components" maxLength={1000} defaultValue={spell?.components} placeholder="V, S, M (a pearl)" />
      <Field label="Duration" required maxLength={200} defaultValue={spell?.duration} />
      <CheckField label="Concentration" defaultChecked={spell?.concentration} />
    </div>
    <TextArea label="Description" defaultValue={spell?.description} required />
    {error && <p role="alert" className="danger">{error}</p>}
    <div className="dialog-actions"><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary">Save spell</button></div>
  </form>
}

export function Creator() {
  const { customItems, customSpells, deleteCustom } = useLedger()
  const [kind, setKind] = useState<'item' | 'spell'>('item')
  const [editing, setEditing] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<{ id: string; name: string }>()
  const entries = kind === 'item' ? customItems : customSpells
  return <>
    <header className="compendium-hero"><p className="eyebrow"><FlaskConical size={15} /> DM WORKSHOP</p><h1>Custom Creator</h1><p>Make new equipment and spells for your local compendium.</p></header>
    <nav className="tabs" aria-label="Custom content sections">
      <button aria-pressed={kind === 'item'} onClick={() => setKind('item')}>Custom Items</button>
      <button aria-pressed={kind === 'spell'} onClick={() => setKind('spell')}>Custom Spells</button>
    </nav>
    <section className="panel section">
      <div className="section-header"><h2>{kind === 'item' ? 'Custom Items' : 'Custom Spells'} <span className="count">{entries.length}</span></h2><button className="btn primary" onClick={() => setEditing('')}><Plus size={16} /> New {kind}</button></div>
      {!entries.length && <p className="small-empty">No custom {kind}s yet.</p>}
      {entries.map((entry) => <div className="inventory-row" key={entry.id}>
        <div><strong>{entry.name}</strong><div className="muted">{'category' in entry ? `${entry.category} · ${entry.tags.some((tag) => shopTag.test(tag)) ? entry.tags.filter((tag) => shopTag.test(tag)).join(', ') : 'Not stocked in shops'}` : `Level ${entry.level} · ${entry.school}`}</div></div>
        <div className="action-row"><button className="icon-btn" aria-label={`Edit ${entry.name}`} onClick={() => setEditing(entry.id)}><Pencil size={16} /></button><button className="icon-btn" aria-label={`Delete ${entry.name}`} onClick={() => setDeleting(entry)}><Trash2 size={16} /></button></div>
      </div>)}
    </section>
    {editing !== null && <Modal wide title={`${editing ? 'Edit' : 'New'} custom ${kind}`} close={() => setEditing(null)}>
      {kind === 'item' ? <ItemForm item={customItems.find(({ id }) => id === editing)} close={() => setEditing(null)} /> : <SpellForm spell={customSpells.find(({ id }) => id === editing)} close={() => setEditing(null)} />}
    </Modal>}
    {deleting && <Modal title={`Delete ${deleting.name}?`} close={() => setDeleting(undefined)}>
      <p>This removes the {kind} from the compendium and any character or shop using it.</p>
      {kind === 'item' && <p>Loot table references are kept as plain text.</p>}
      <div className="dialog-actions"><button className="btn" onClick={() => setDeleting(undefined)}>Cancel</button><button className="btn destructive" onClick={() => { deleteCustom(kind, deleting.id); setDeleting(undefined) }}>Delete {kind}</button></div>
    </Modal>}
  </>
}
