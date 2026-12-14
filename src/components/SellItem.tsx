import { useState, type FormEvent } from 'react'
import { saleValue } from '../shop'
import type { Equipment } from '../srd'
import { useLedger } from '../store'
import { Field, Modal, valueOf } from './PhaseTwoFields'

export function SellItem({ item, close }: { item: Equipment; close: () => void }) {
  const sellItem = useLedger((state) => state.sellItem)
  const dm = useLedger((state) => state.role === 'dm')
  const [error, setError] = useState('')
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sellItem(item.index, Number(valueOf(new FormData(event.currentTarget), 'Sale price')))) close()
    else setError('Unable to sell this item for that amount.')
  }
  return <Modal title={`Sell ${item.name}`} close={close}>
    <form className="phase-form" onSubmit={submit}>
      <p>Sell one item. The suggested price is half the base value, rounded down, in the original denomination.</p>
      <Field label="Sale price" type="number" min={0} defaultValue={saleValue(item)} required step={1} readOnly={!dm} />
      <span className="muted">Denomination: {item.cost.unit.toUpperCase()}</span>
      {error && <div role="alert" className="danger">{error}</div>}
      <div className="dialog-actions"><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn primary">Confirm sale</button></div>
    </form>
  </Modal>
}
