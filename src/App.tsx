import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Archive, BookOpen, Check, ChevronRight, Dices, FlaskConical, PanelLeftClose, PanelLeftOpen, Plus, ScrollText, Shield, Store, Swords } from 'lucide-react'
import { CharacterSheet } from './components/CharacterSheet'
import { Compendium } from './components/Compendium'
import { DiceDrawer } from './components/DiceDrawer'
import { Creator } from './components/Creator'
import { Shops } from './components/Shops'
import { Transfer } from './components/Transfer'
import { useLedger, type Screen } from './store'

const workspace = {
  character: { label: 'Character Sheet', Icon: ScrollText },
  compendium: { label: 'SRD Compendium', Icon: BookOpen },
  shops: { label: 'Shops', Icon: Store },
  creator: { label: 'Custom Creator', Icon: FlaskConical },
  transfer: { label: 'JSON Manager', Icon: Archive },
}

export function App() {
  const { ready, error, activeId, characters, collapsed, screen, diceOpen, createCharacter, selectCharacter, navigate, toggleSidebar, toggleDice } = useLedger()
  const active = characters.find(({ id }) => id === activeId)
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState('')
  useEffect(() => { window.scrollTo(0, 0) }, [screen, activeId])
  function openNew() {
    setName('')
    dialog.current?.showModal()
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim()) return
    createCharacter(name)
    dialog.current?.close()
  }

  return <div className={`layout ${collapsed ? 'collapsed' : ''}`}>
    <aside className="sidebar" aria-label="Sidebar">
      <div className="brand">
        <img src="/icon.svg" alt="" width="40" height="40" />
        <div className="side-label"><strong>Ember Ledger</strong><span>5E COMPANION</span></div>
      </div>
      <div className="side-group">
        <div className="side-heading side-label">WORKSPACE</div>
        {(Object.keys(workspace) as Screen[]).map((id) => {
          const { Icon, label } = workspace[id]
          return <button key={id} className={`nav-item ${screen === id ? 'current' : ''}`} aria-label={label} aria-current={screen === id ? 'page' : undefined} onClick={() => navigate(id)}><Icon size={18} /><span className="side-label">{label}</span></button>
        })}
      </div>
      <div className="side-group roster">
        <div className="side-heading side-label">CHARACTERS</div>
        {characters.map((character) => <button key={character.id} className={`nav-item roster-item ${character.id === activeId ? 'selected' : ''}`} onClick={() => selectCharacter(character.id)} title={character.playerData.name} aria-label={character.playerData.name}>
          <span className="initial">{character.playerData.name[0]?.toUpperCase()}</span><span className="side-label truncate">{character.playerData.name}</span>{character.id === activeId && <Check size={14} className="side-label ml-auto shrink-0" />}
        </button>)}
        <button className="nav-item new-char" disabled={!ready} onClick={openNew} aria-label="New character"><Plus size={18} /><span className="side-label">New character</span></button>
      </div>
      <div className="sidebar-bottom">
        <div className="local side-label"><span /> Stored on this device</div>
        <button className="nav-item" onClick={toggleSidebar} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}<span className="side-label">Collapse sidebar</span></button>
      </div>
    </aside>

    <main>
      <div className="topbar">
        <div className="crumb"><span>Workspace</span><ChevronRight size={13} /><strong>{workspace[screen].label}</strong></div>
        <span className="edition">SRD 5.1 · 2014 RULES</span>
      </div>
      {error && <div role="alert" className="error-banner">{error}</div>}
      <div className="content">
        {!ready ? !error && <p role="status">Opening local ledger…</p>
          : screen === 'compendium' ? <Compendium active={active} />
          : screen === 'shops' ? <Shops active={active} />
          : screen === 'creator' ? <Creator />
          : screen === 'transfer' ? <Transfer />
          : active ? <CharacterSheet key={active.id} character={active} />
          : <section className="empty-home">
              <div className="empty-art"><Swords size={42} strokeWidth={1.4} /></div>
              <p className="eyebrow"><Shield size={14} /> YOUR ADVENTURE STARTS HERE</p>
              <h1>Character Sheet</h1>
              <p>Create your first character to track abilities, equipment, spells, and private DM notes. Everything stays on this device.</p>
              <button className="btn primary" onClick={openNew}><Plus size={17} /> Create character</button>
            </section>}
      </div>
    </main>

    {ready && <button className="dice-toggle" onClick={toggleDice} aria-expanded={diceOpen} aria-controls={diceOpen ? 'dice-drawer' : undefined}><Dices size={21} /> Dice Roller</button>}
    {diceOpen && <DiceDrawer />}
    <dialog className="dialog" ref={dialog} aria-labelledby="new-character-title">
      <form onSubmit={submit}>
        <h2 id="new-character-title">New character</h2>
        <p>Give your adventurer a name. You can fill in the rest on the sheet.</p>
        <label className="field">Character name<input autoFocus required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Rowan Vale" /></label>
        <div className="dialog-actions"><button className="btn" type="button" onClick={() => dialog.current?.close()}>Cancel</button><button className="btn primary" disabled={!name.trim()}>Create character</button></div>
      </form>
    </dialog>
  </div>
}
