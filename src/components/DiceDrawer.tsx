import { useState, type FormEvent } from 'react'
import { Dices, X } from 'lucide-react'
import { rollDice, type RollMode } from '../dice'
import { useLedger } from '../store'

export function DiceDrawer() {
  const { rolls, addRoll, clearRolls, toggleDice, settings: { animationMs } } = useLedger()
  const [mode, setMode] = useState<RollMode>('normal')
  const [formula, setFormula] = useState('')
  const [error, setError] = useState('')
  const [rolling, setRolling] = useState(false)
  function roll(input: string) {
    try {
      if (rolling) return
      const result = rollDice(input, mode)
      if (animationMs === 0) addRoll(result)
      else {
        setRolling(true)
        window.setTimeout(() => { addRoll(result); setRolling(false) }, animationMs)
      }
      setError('')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Invalid dice formula.')
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    roll(formula)
  }
  return <section className="dice-drawer panel" id="dice-drawer" aria-labelledby="dice-title">
    <header className="panel-heading"><h2 id="dice-title"><Dices size={19} /> Dice Roller</h2><button className="icon-btn" aria-label="Close dice roller" onClick={toggleDice}><X size={19} /></button></header>
    <div className="dice-inner">
      <div className="dice-modes" role="group" aria-label="Roll mode">
        {(['normal', 'advantage', 'disadvantage'] as const).map((value) => <button key={value} className="btn" aria-pressed={mode === value} onClick={() => setMode(value)}>{value}</button>)}
      </div>
      <p className="muted dice-help">Advantage keeps the higher roll; disadvantage keeps the lower.</p>
      <div className="dice-buttons">{[4, 6, 8, 10, 12, 20, 100].map((sides) => <button className="btn" key={sides} disabled={rolling} onClick={() => roll(`d${sides}`)}>d{sides}</button>)}</div>
      <form className="dice-form" onSubmit={submit}><input aria-label="Dice formula" placeholder="Custom formula, e.g. 2d6+4" value={formula} onChange={(e) => setFormula(e.target.value)} /><button className="btn primary" disabled={rolling}>Roll</button></form>
      {rolling && <p className="dice-rolling inline" role="status"><Dices size={18} /> Rolling…</p>}
      {error && <p className="danger" role="alert">{error}</p>}
      <div className="history-heading"><h3>Roll history</h3>{rolls.length > 0 && <button className="text-btn" onClick={clearRolls}>Clear history</button>}</div>
      <div className="roll-history" aria-live="polite">
        {!rolls.length && <p className="muted">No rolls yet. Pick a die to get started.</p>}
        {rolls.map((entry, i) => <div className="roll" key={`${entry.timestamp}-${rolls.length - i}`}>
          <div><strong>{entry.formula}</strong>{entry.mode !== 'normal' && <span className="tag">{entry.mode}</span>}<div className="roll-detail">{entry.rolls.map((values, index) => <span key={index} className={index === entry.kept ? '' : 'discarded'}>[{values.join(', ')}]</span>)}{entry.bonus !== 0 && <span>{entry.bonus > 0 ? '+' : '−'} {Math.abs(entry.bonus)}</span>}</div></div>
          <strong className="roll-total">{entry.total}</strong>
        </div>)}
      </div>
    </div>
  </section>
}
