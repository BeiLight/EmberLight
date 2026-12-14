import { Swords } from 'lucide-react'
import type { publicInitiative } from '../role'

export function InitiativeView({ order }: { order: ReturnType<typeof publicInitiative> }) {
  return <>
    <header className="compendium-hero"><p className="eyebrow"><Swords size={15} /> ENCOUNTER DESK</p><h1>Initiative Order</h1><p>Read-only encounter view</p></header>
    <section className="panel section">
      <div className="section-header"><h2>Round {order.round}</h2></div>
      {order.participants.length === 0 && <p className="muted">No combatants yet.</p>}
      <ol className="initiative-list">{order.participants.map(({ id, name, initiative, current, statuses }) =>
        <li key={id} className={`public-initiative ${current ? 'initiative-current' : ''}`} aria-current={current ? 'step' : undefined}>
          <strong>{name}</strong><span>Initiative {initiative}{current && ' · Current turn'}</span>
          {!!statuses.length && <span className="muted">{statuses.map(({ name }) => name).join(', ')}</span>}
        </li>)}</ol>
    </section>
  </>
}
