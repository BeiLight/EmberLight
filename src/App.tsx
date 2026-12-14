import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Archive, BookOpen, BookOpenText, Check, ChevronRight, Columns2, Dices, FlaskConical, Gift, PanelLeftClose, PanelLeftOpen, Plus, Scroll, ScrollText, Settings2, Shield, Store, Swords } from 'lucide-react'
import { CharacterSheet } from './components/CharacterSheet'
import { Compendium } from './components/Compendium'
import { DiceDrawer } from './components/DiceDrawer'
import { Creator } from './components/Creator'
import { Shops } from './components/Shops'
import { Transfer } from './components/Transfer'
import { CombatTracker } from './components/CombatTracker'
import { LootTables } from './components/LootTables'
import { MonsterBlock } from './components/MonsterBlock'
import { Notebook } from './components/Notebook'
import { InitiativeView } from './components/InitiativeView'
import { RoleSwitcher, Settings, UnlockDm } from './components/Settings'
import { InstallApp, UpdateBanner } from './components/PwaControls'
import type { MonsterRef } from './combat'
import { allowedScreen, publicInitiative, visibleCharacter } from './role'
import { conditions } from './srd'
import { effectiveEntry } from './srdOverrides'
import { useLedger, type Screen } from './store'

const workspace = {
  character: { label: 'Character Sheet', Icon: ScrollText },
  compendium: { label: 'SRD Compendium', Icon: BookOpen },
  shops: { label: 'Shops', Icon: Store },
  creator: { label: 'Custom Creator', Icon: FlaskConical },
  transfer: { label: 'JSON Manager', Icon: Archive },
  loot: { label: 'Loot Tables', Icon: Gift },
  combat: { label: 'Combat Tracker', Icon: Swords },
  notebook: { label: 'DM Campaign Notebook', Icon: BookOpenText },
  playerNotebook: { label: 'Player Campaign Notebook', Icon: BookOpenText },
  monster: { label: 'Monster Stat Block', Icon: Scroll },
  settings: { label: 'Settings', Icon: Settings2 },
}

export function App() {
  const { ready, error, activeId, characters, collapsed, screen: rawScreen, diceOpen, role, unlockPending, createCharacter, selectCharacter, navigate, toggleSidebar, toggleDice, encounter, overrides } = useLedger()
  const order = useMemo(() => publicInitiative(encounter, characters,
    new Map(conditions.map((base) => effectiveEntry('conditions', base, overrides)).map(({ index, name }) => [index, name]))), [encounter, characters, overrides])
  const screen = allowedScreen(role, rawScreen)
  const screens = (Object.keys(workspace) as Screen[]).filter((id) => allowedScreen(role, id) === id)
  const roster = characters.map((character) => visibleCharacter(character, role))
  const active = roster.find(({ id }) => id === activeId)
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState('')
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 1280px)').matches)
  const [split, setSplit] = useState(false)
  const [right, setRight] = useState<Screen>('monster')
  const [focusedMonster, setFocusedMonster] = useState<MonsterRef>()
  const splitActive = wide && split
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1280px)')
    const onChange = () => setWide(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])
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
  function inspect(reference: MonsterRef, pane: 'left' | 'right') {
    setFocusedMonster(reference)
    if (!splitActive) navigate('monster')
    else if (pane === 'left') setRight('monster')
    else navigate('monster')
  }
  function renderView(view: Screen, pane: 'left' | 'right') {
    switch (allowedScreen(role, view)) {
      case 'compendium': return <Compendium active={active} />
      case 'shops': return <Shops active={active} />
      case 'creator': return <Creator />
      case 'transfer': return <Transfer />
      case 'loot': return <LootTables />
      case 'combat': return role === 'dm' ? <CombatTracker inspect={(reference) => inspect(reference, pane)} /> : <InitiativeView order={order} />
      case 'notebook': return <Notebook key="dm" scope="dm" />
      case 'playerNotebook': return <Notebook key="player" scope="player" />
      case 'monster': return <MonsterBlock focused={focusedMonster} select={setFocusedMonster} />
      case 'settings': return <Settings />
      case 'character': return active ? <CharacterSheet key={active.id} character={active} /> : <section className="empty-home">
        <div className="empty-art"><Swords size={42} strokeWidth={1.4} /></div>
        <p className="eyebrow"><Shield size={14} /> YOUR ADVENTURE STARTS HERE</p>
        <h1>Character Sheet</h1>
        <p>Create your first character to track abilities, equipment, spells, and private DM notes. Everything stays on this device.</p>
        <button className="btn primary" onClick={openNew}><Plus size={17} /> Create character</button>
      </section>
    }
  }

  return <div className={`layout ${collapsed ? 'collapsed' : ''}`}>
    <aside className="sidebar" aria-label="Sidebar">
      <div className="brand">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width="40" height="40" />
        <div className="side-label"><strong>Ember Ledger</strong><span>5E COMPANION</span></div>
      </div>
      <div className="side-group">
        <div className="side-heading side-label">WORKSPACE</div>
        {screens.map((id) => {
          const { Icon, label } = workspace[id]
          return <button key={id} className={`nav-item ${screen === id ? 'current' : ''}`} aria-label={label} aria-current={screen === id ? 'page' : undefined} onClick={() => navigate(id)}><Icon size={18} /><span className="side-label">{label}</span></button>
        })}
      </div>
      <div className="side-group roster">
        <div className="side-heading side-label">CHARACTERS</div>
        {roster.map((character) => <button key={character.id} className={`nav-item roster-item ${character.id === activeId ? 'selected' : ''}`} onClick={() => selectCharacter(character.id)} title={character.playerData.name} aria-label={character.playerData.name}>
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
        <div className="topbar-tools"><span className="edition">SRD 5.1 · 2014 RULES</span>
          <RoleSwitcher />
          <InstallApp />
          <button className="btn split-toggle" aria-pressed={splitActive} disabled={!wide || !ready} onClick={() => setSplit(!split)} title={wide ? 'Toggle side-by-side workspace' : 'Available at 1280px and wider'}><Columns2 size={16} /> DM Split-View</button>
        </div>
      </div>
      <UpdateBanner />
      {error && <div role="alert" className="error-banner">{error}</div>}
      <div className="content" key={role}>
        {!ready ? !error && <p role="status">Opening local ledger…</p> : splitActive ? <div className="dm-split">
          {([{ pane: 'left', view: screen, change: navigate }, { pane: 'right', view: allowedScreen(role, right), change: setRight }] as const).map(({ pane, view, change }) =>
            <section className="dm-pane" aria-label={`${pane === 'left' ? 'Left' : 'Right'} panel`} key={pane}>
              <label className="field dm-panel-picker">{pane === 'left' ? 'Left panel' : 'Right panel'}<select aria-label={pane === 'left' ? 'Left panel view' : 'Right panel view'} value={view} onChange={(e) => change(e.target.value as Screen)}>
                {screens.map((id) => <option value={id} key={id}>{workspace[id].label}</option>)}
              </select></label>
              {renderView(view, pane)}
            </section>)}
        </div> : renderView(screen, 'left')}
      </div>
    </main>

    {ready && <button className="dice-toggle" onClick={toggleDice} aria-expanded={diceOpen} aria-controls={diceOpen ? 'dice-drawer' : undefined}><Dices size={21} /> Dice Roller</button>}
    {diceOpen && <DiceDrawer />}
    {unlockPending && <UnlockDm />}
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
