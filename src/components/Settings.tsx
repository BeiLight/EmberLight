import { useState, type FormEvent } from 'react'
import { Settings2 } from 'lucide-react'
import { animationPresets, validPin, type Role, type Settings as LocalSettings } from '../role'
import { useLedger } from '../store'
import { Field, Modal, valueOf } from './PhaseTwoFields'
import { InstallApp } from './PwaControls'

const roleTitle = { player: 'Player Mode', dm: 'DM Mode' }

export function RoleSwitcher() {
  const { role, ready, requestRole } = useLedger()
  return <label className="field role-switcher"><span className="sr-only">Role mode</span><select disabled={!ready} value={role} onChange={(event) => requestRole(event.target.value as Role)}>
    <option value="player">Player Mode</option><option value="dm">DM Mode</option>
  </select></label>
}

export function UnlockDm() {
  const { unlockDm, closeUnlock } = useLedger()
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!await unlockDm(valueOf(new FormData(event.currentTarget), 'DM PIN'))) setError('Incorrect DM PIN.')
  }
  return <Modal title="Unlock DM Mode" close={closeUnlock}><form className="phase-form" onSubmit={(event) => void submit(event)}>
    <Field label="DM PIN" type="password" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required autoFocus />
    {error && <p className="danger" role="alert">{error}</p>}
    <div className="dialog-actions"><button type="button" className="btn" onClick={closeUnlock}>Cancel</button><button className="btn primary">Unlock</button></div>
  </form></Modal>
}

export function Settings() {
  const { role, settings, saveSettings, changePin, navigate } = useLedger()
  const [pinAction, setPinAction] = useState<'set' | 'clear'>()
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const next = pinAction === 'clear' ? null : valueOf(data, 'New PIN')
    if (next !== null && !validPin(next)) { setError('Enter exactly four digits.'); return }
    if (!await changePin(valueOf(data, 'Current PIN'), next)) { setError('Incorrect current PIN.'); return }
    setPinAction(undefined)
  }
  return <>
    <header className="compendium-hero"><p className="eyebrow"><Settings2 size={16} /> LOCAL PREFERENCES</p><h1>Settings</h1><p>Manage your workspace on this device.</p></header>
    <div className="phase-grid settings-grid">
      <section className="panel section phase-form"><h2>Role &amp; Security</h2><RoleSwitcher />
        <label className="field">Default startup mode<select aria-label="Default startup mode" value={settings.defaultRole} onChange={(event) => saveSettings({ defaultRole: event.target.value as Role })}>
          {Object.entries(roleTitle).map(([key, title]) => <option value={key} key={key}>{title}</option>)}
        </select></label>
        <p className="muted">The PIN is a local convenience lock, not encryption or account security.</p>
        {role === 'dm' ? <div className="action-row">
          <button className="btn" onClick={() => { setError(''); setPinAction('set') }}>{settings.pinHash ? 'Change PIN' : 'Set PIN'}</button>
          {settings.pinHash && <button className="btn" onClick={() => { setError(''); setPinAction('clear') }}>Clear PIN</button>}
        </div> : <p className="muted">Unlock DM Mode to manage the PIN.</p>}
      </section>
      <section className="panel section phase-form"><h2>Dice Roller</h2>
        <label className="field">Dice Roll Animation Speed<select aria-label="Dice Roll Animation Speed" value={settings.animationMs} onChange={(event) => saveSettings({ animationMs: Number(event.target.value) as LocalSettings['animationMs'] })}>
          {Object.entries(animationPresets).map(([duration, label]) => <option key={duration} value={duration}>{label}</option>)}
        </select></label>
      </section>
      <section className="panel section phase-form"><h2>Data Management</h2><p className="muted">{role === 'dm' ? 'Export or restore a full database backup.' : 'Exchange player-safe files. Full backups require DM Mode.'}</p><div><button className="btn" onClick={() => navigate('transfer')}>{role === 'dm' ? 'Full Backup Export/Import' : 'Open JSON Manager'}</button></div></section>
      <section className="panel section phase-form"><h2>Install on this device</h2><div><InstallApp settings /></div></section>
    </div>
    {pinAction && role === 'dm' && <Modal title={pinAction === 'clear' ? 'Clear DM PIN' : settings.pinHash ? 'Change DM PIN' : 'Set DM PIN'} close={() => setPinAction(undefined)}>
      <form className="phase-form" onSubmit={(event) => void submit(event)}>
        {settings.pinHash && <Field key="current" label="Current PIN" type="password" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required />}
        {pinAction === 'set' && <Field key="next" label="New PIN" type="password" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required />}
        {error && <p className="danger" role="alert">{error}</p>}
        <div className="dialog-actions"><button className="btn" type="button" onClick={() => setPinAction(undefined)}>Cancel</button><button className="btn primary">{pinAction === 'clear' ? 'Remove PIN' : 'Save PIN'}</button></div>
      </form>
    </Modal>}
  </>
}
