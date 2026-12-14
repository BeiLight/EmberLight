import { useState, type FormEvent } from 'react'
import { effectiveEntry, overrideId, overrideSchema, type SrdGroup } from '../srdOverrides'
import { useLedger } from '../store'
import { Field, Modal } from './PhaseTwoFields'

type RuleField = [key: string, label: string, type?: 'number' | 'paragraphs' | 'boolean' | 'json']
const descriptions: RuleField = ['desc', 'Description', 'paragraphs']
const ruleFields: Record<SrdGroup, RuleField[]> = {
  equipment: [descriptions, ['weight', 'Weight (lbs)', 'number'], ['cost', 'Cost (JSON)', 'json'], ['armor_class', 'Armor Class (JSON)', 'json'], ['damage', 'Damage (JSON)', 'json']],
  spells: [descriptions, ['higher_level', 'At Higher Levels', 'paragraphs'], ['level', 'Spell Level', 'number'], ['casting_time', 'Casting Time'], ['range', 'Range'], ['duration', 'Duration'],
    ['concentration', 'Concentration', 'boolean'], ['ritual', 'Ritual', 'boolean'], ['material', 'Materials'], ['components', 'Components (JSON)', 'json']],
  monsters: [['hit_points', 'Hit Points', 'number'], ['hit_points_roll', 'Hit Dice Formula'], ['armor_class', 'Armor Class (JSON)', 'json'], ['challenge_rating', 'Challenge Rating', 'number'],
    ['strength', 'Strength', 'number'], ['dexterity', 'Dexterity', 'number'], ['constitution', 'Constitution', 'number'],
    ['intelligence', 'Intelligence', 'number'], ['wisdom', 'Wisdom', 'number'], ['charisma', 'Charisma', 'number'], ['languages', 'Languages'],
    ['special_abilities', 'Traits (JSON)', 'json'], ['actions', 'Actions (JSON)', 'json']],
  conditions: [descriptions],
}

export function SrdEntryEditor({ group, base }: { group: SrdGroup; base: { index: string; name: string } }) {
  const { role, overrides, saveOverride, resetOverride } = useLedger()
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  if (role !== 'dm') return null
  const id = overrideId(group, base.index)
  const stored = overrides.get(id)
  const entry = effectiveEntry(group, base, overrides) as Record<string, unknown>
  const fields: RuleField[] = [['name', 'Entry Name'], ...ruleFields[group]]
  const entryValue = (key: string, type?: RuleField[2]) => {
    const value = entry[key]
    if (value === undefined) return ''
    if (type === 'paragraphs' && Array.isArray(value)) return value.join('\n\n')
    if (type === 'json') {
      if (group === 'monsters' && (key === 'actions' || key === 'special_abilities') && Array.isArray(value)) {
        return JSON.stringify(value.map(({ name, desc }) => ({ name, desc })), null, 2)
      }
      return JSON.stringify(value, null, 2)
    }
    return String(value)
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    try {
      const patch: Record<string, unknown> = { ...stored?.patch }
      for (const [key, label, type] of fields) {
        const value = String(form.get(key) ?? '')
        if (value === entryValue(key, type)) continue
        if (!value && (type === 'number' || type === 'json')) { delete patch[key]; continue }
        try {
          patch[key] = type === 'number' ? Number(value) : type === 'boolean' ? value === 'true' : type === 'paragraphs' ? value.split(/\n\s*\n/).filter(Boolean) : type === 'json' ? JSON.parse(value) : value
        } catch { throw new Error(`${label} must contain valid JSON.`) }
      }
      const parsed = overrideSchema.safeParse({ id, index: base.index, group, patch })
      if (!parsed.success) { const issue = parsed.error.issues[0]; throw new Error(`${issue.path.join('.')}: ${issue.message}`) }
      if (Object.keys(parsed.data.patch).length) saveOverride(parsed.data)
      else resetOverride(id)
      setEditing(false)
    } catch (error) { setError(error instanceof Error ? error.message : 'Invalid rule edit.') }
  }
  return <div className="action-row srd-edit-actions">
    {stored && <span className="tag edited-tag">Edited</span>}
    <button className="btn" onClick={() => { setError(''); setEditing(true) }}>Edit Entry</button>
    {stored && <button className="btn" onClick={() => resetOverride(id)}>Reset to Default SRD</button>}
    {editing && <Modal title={`Edit Entry: ${entry.name}`} close={() => setEditing(false)} wide>
      <form className="phase-form" onSubmit={submit}>
        <p className="muted">Edits are saved locally as an override. Bundled SRD data is unchanged.</p>
        {fields.map(([key, label, type]) => type === 'paragraphs' || type === 'json'
          ? <label className="field" key={key}>{label}<textarea rows={type === 'json' ? 3 : 4} name={key} defaultValue={entryValue(key, type)} /></label>
          : type === 'boolean' ? <label className="field" key={key}>{label}<select name={key} defaultValue={entryValue(key, type) || 'false'}><option value="true">Yes</option><option value="false">No</option></select></label>
            : <Field key={key} label={label} name={key} required={key === 'name'} type={type ?? 'text'} step={type === 'number' ? 'any' : undefined} defaultValue={entryValue(key, type)} />)}
        {error && <p role="alert" className="danger">{error}</p>}
        <div className="dialog-actions"><button type="button" className="btn" onClick={() => setEditing(false)}>Cancel</button><button className="btn primary">Save Override</button></div>
      </form>
    </Modal>}
  </div>
}
