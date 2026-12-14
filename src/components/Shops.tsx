import { useMemo, useState, type FormEvent } from 'react'
import { Coins, Package, Pencil, Plus, Search, ShoppingBag, Store, Trash2 } from 'lucide-react'
import { catalogItem, coinAmount, type CustomItem } from '../custom'
import type { Character, PlayerData } from '../db'
import { abilities, abilityNames, denominations, type Currency } from '../rules'
import { isShopItem, merchantSchema, shopDepartments, shopOffers, type Merchant } from '../shop'
import { categoryOf, conditions, equipment, type Equipment } from '../srd'
import { useLedger } from '../store'
import { EquipmentDetails } from './EquipmentDetails'
import { CheckField, Field, Modal, Select, listOf, valueOf } from './PhaseTwoFields'

function MerchantForm({ merchant, customItems, close }: { merchant?: Merchant; customItems: CustomItem[]; close: () => void }) {
  const saveShop = useLedger((state) => state.saveShop)
  const [markup, setMarkup] = useState(merchant?.markup ?? 0)
  const [items, setItems] = useState(merchant?.items ?? [])
  const [taggedQuantities, setTaggedQuantities] = useState(merchant?.taggedQuantities ?? [])
  const [picked, setPicked] = useState('')
  const [error, setError] = useState('')
  const choices = useMemo(() => [...equipment, ...customItems.filter(isShopItem).map((item) => catalogItem(customItems, item.id)!)].sort((a, b) => a.name.localeCompare(b.name)), [customItems])
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const parsed = merchantSchema.safeParse({ id: merchant?.id ?? crypto.randomUUID(), name: valueOf(form, 'Merchant name'),
      markup, items, tags: listOf(form, 'Stock tag filters'), taggedStock: Number(valueOf(form, 'Default stock per tag match')), taggedQuantities,
    })
    if (!parsed.success) { setError(parsed.error.issues[0].message); return }
    saveShop(parsed.data)
    close()
  }
  return <form className="phase-form" onSubmit={submit}>
    <Field label="Merchant name" required maxLength={200} defaultValue={merchant?.name} />
    <label className="field">Price adjustment <output className="accent">{markup > 0 ? '+' : ''}{markup}%</output>
      <input type="range" min={-100} max={300} step={1} value={markup} onChange={(e) => setMarkup(e.target.valueAsNumber)} />
    </label>
    <div className="field-grid">
      <Field label="Stock tag filters" placeholder="shop:blacksmith, shop:magic" defaultValue={merchant?.tags.join(', ')} />
      <Field label="Default stock per tag match" type="number" min={0} step={1} required defaultValue={merchant?.taggedStock ?? 1} />
    </div>
    <p className="muted">Include custom items matching any listed tag, or add individual items below. Untagged custom items are never available.</p>
    <div className="action-row aligned-fields"><label className="field flex-1">Choose stock item<select aria-label="Choose stock item" value={picked} onChange={(e) => setPicked(e.target.value)}>
      <option value="">Select an item…</option>
      {choices.filter(({ index }) => !items.some(({ id }) => id === index)).map(({ index, name }) => <option key={index} value={index}>{name}</option>)}
    </select></label><button className="btn" type="button" disabled={!picked} onClick={() => { setItems([...items, { id: picked, quantity: 1 }]); setPicked('') }}><Plus size={16} /> Add stock item</button></div>
    {items.map(({ id, quantity }) => {
      const item = catalogItem(customItems, id)
      return <div className="stock-edit" key={id}>
        <span>{item?.name ?? id}</span><Field label={`Stock for ${item?.name ?? id}`} type="number" min={0} required step={1} value={Number.isFinite(quantity) ? quantity : ''} onChange={(e) => setItems(items.map((entry) => entry.id === id ? { id, quantity: e.target.valueAsNumber } : entry))} />
        <button className="icon-btn" type="button" aria-label={`Remove stock for ${item?.name ?? id}`} onClick={() => setItems(items.filter((entry) => entry.id !== id))}><Trash2 size={15} /></button>
      </div>
    })}
    {!!taggedQuantities.length && <button type="button" className="btn" onClick={() => setTaggedQuantities([])}>Restock all tag matches to default</button>}
    {error && <div role="alert" className="danger">{error}</div>}
    <div className="dialog-actions"><button className="btn" type="button" onClick={close}>Cancel</button><button className="btn primary">Save merchant</button></div>
  </form>
}

function DmEdit({ player, close }: { player: PlayerData; close: () => void }) {
  const updatePlayer = useLedger((state) => state.updatePlayer)
  const [error, setError] = useState('')
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const number = (label: string) => Number(valueOf(data, label))
    const currency = Object.fromEntries(denominations.map((unit) => [unit, number(unit.toUpperCase())])) as Currency
    const stats = Object.fromEntries(abilities.map((ability) => [ability, number(abilityNames[ability])])) as PlayerData['stats']
    const hp = { current: number('Current HP'), max: number('Max HP'), temp: number('Temp HP') }
    if ([...Object.values(currency), ...Object.values(stats), ...Object.values(hp)].some((value) => !coinAmount.safeParse(value).success)) {
      setError('Enter a valid nonnegative whole number in every field.')
      return
    }
    updatePlayer(() => ({ currency, stats, hp, conditions: conditions.filter(({ name }) => data.has(name)).map(({ index }) => index) }), 'DM Override')
    close()
  }
  return <form className="phase-form" onSubmit={submit}>
    <p>The item was added without deducting any coins. Adjust {player.name}’s balances, HP, ability scores, or conditions below.</p>
    <h3>Currency</h3>
    <div className="currency-grid">{denominations.map((unit) => <Field key={unit} label={unit.toUpperCase()} required type="number" min={0} step={1} defaultValue={player.currency[unit]} />)}</div>
    <h3>Hit points</h3>
    <div className="field-grid health-fields">{(['current', 'max', 'temp'] as const).map((key) => <Field key={key} label={{ current: 'Current HP', max: 'Max HP', temp: 'Temp HP' }[key]} required type="number" min={0} step={1} defaultValue={player.hp[key]} />)}</div>
    <h3>Ability scores</h3>
    <div className="field-grid health-fields">{abilities.map((ability) => <Field key={ability} label={abilityNames[ability]} required type="number" min={1} max={30} step={1} defaultValue={player.stats[ability]} />)}</div>
    <h3>Conditions</h3>
    <div className="condition-grid">{conditions.map(({ index, name }) => <CheckField key={index} label={name} defaultChecked={player.conditions.includes(index)} />)}</div>
    {error && <div role="alert" className="danger">{error}</div>}
    <div className="dialog-actions"><button type="button" className="btn" onClick={close}>Keep current stats</button><button className="btn primary">Save DM edits</button></div>
  </form>
}

export function Shops({ active }: { active?: Pick<Character, 'playerData'> }) {
  const { customItems, shops, buyItem, deleteShop, role, overrides } = useLedger()
  const dm = role === 'dm'
  const [shopId, setShopId] = useState('')
  const [category, setCategory] = useState('All departments')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState('')
  const [editing, setEditing] = useState(false)
  const [merchantDraft, setMerchantDraft] = useState<Merchant>()
  const [deleting, setDeleting] = useState(false)
  const [blocked, setBlocked] = useState<{ item: Equipment; message: string }>()
  const [overridePlayer, setOverridePlayer] = useState<PlayerData>()
  const [status, setStatus] = useState('')
  const merchant = shops.find(({ id }) => id === shopId)
  const offers = useMemo(() => shopOffers(customItems, merchant, category === 'All departments' ? '' : category, overrides)
    .filter(({ item }) => item.name.toLowerCase().includes(query.trim().toLowerCase())), [customItems, merchant, category, query, overrides])
  const offer = offers.find(({ item }) => item.index === selected) ?? offers[0]
  function buy(item: Equipment, override = false) {
    const result = buyItem(item.index, merchant?.id, override)
    if (result.kind === 'blocked') setBlocked({ item, message: result.message })
    else {
      setBlocked(undefined)
      setStatus(result.kind === 'purchased' ? `Added ${item.name} to inventory${result.openDmEdit ? ' by DM override' : ''}.` : result.message)
      if (result.kind === 'purchased' && result.openDmEdit) setOverridePlayer(result.player)
    }
  }
  function selectShop(id: string) {
    setShopId(id); setQuery(''); setCategory('All departments'); setSelected(''); setStatus('')
  }
  return <>
    <header className="compendium-hero"><p className="eyebrow"><Store size={15} /> THE MARKET DISTRICT</p><h1>Shops</h1><p>Trade equipment using exact coin denominations. Only tagged custom items are stocked.</p></header>
    <nav className="tabs" aria-label="Merchants">
      <button aria-pressed={!merchant} onClick={() => selectShop('')}><Store size={16} /> General Store</button>
      {shops.map(({ id, name }) => <button key={id} aria-pressed={shopId === id} onClick={() => selectShop(id)}>{name}</button>)}
      {dm && <button onClick={() => { setMerchantDraft(undefined); setEditing(true) }}><Plus size={16} /> New merchant</button>}
    </nav>
    <section className="panel section shop-wallet">
      <div><p className="eyebrow"><Coins size={16} /> ACTIVE CHARACTER</p><h2>{active?.playerData.name || 'No character selected'}</h2></div>
      {active && <div className="wallet-balances">{denominations.map((unit) => <span key={unit}><b>{active.playerData.currency[unit]}</b> {unit.toUpperCase()}</span>)}</div>}
      {dm && merchant && <div className="action-row">
        <span className="tag">{merchant.markup > 0 ? '+' : ''}{merchant.markup}% prices</span>
        <button className="icon-btn" aria-label="Edit merchant" onClick={() => { setMerchantDraft(merchant); setEditing(true) }}><Pencil size={16} /></button>
        <button className="icon-btn" aria-label="Delete merchant" onClick={() => setDeleting(true)}><Trash2 size={16} /></button>
      </div>}
    </section>
    <div className="compendium-tools">
      <div className="search"><Search size={18} /><input type="search" aria-label="Search shop" placeholder="Find equipment…" value={query} onChange={(e) => { setQuery(e.target.value); setStatus('') }} /></div>
      <Select label="Shop category" values={['All departments', ...shopDepartments]} value={category} onChange={(value) => { setCategory(value); setStatus('') }} />
    </div>
    <div className="compendium-grid">
      <section className="panel results" aria-label="Shop inventory">
        <div className="results-heading"><span>{offers.length} offers</span><Package size={16} /></div>
        <div className="results-list">{offers.map(({ item, price, unit, stock }) => <button key={item.index} className="result" aria-pressed={offer?.item.index === item.index} onClick={() => { setSelected(item.index); setStatus('') }}>
          <span><strong>{item.name}</strong><small>{categoryOf(item)}{stock === undefined ? '' : ` · ${stock} in stock`}</small></span><b>{price} {unit.toUpperCase()}</b>
        </button>)}</div>
      </section>
      <section className="panel compendium-details" aria-label="Purchase details">
        {!offer ? <div className="small-empty"><ShoppingBag size={25} /><strong>No offers match this view</strong></div> : <>
          <div className="section-header"><div className="entry-header"><div className="summary-icon"><ShoppingBag size={19} /></div><div><p className="eyebrow">{merchant?.name ?? 'General Store'}</p><h2>{offer.item.name}</h2></div></div><span className="shop-price">{offer.price} {offer.unit.toUpperCase()}</span></div>
          <EquipmentDetails item={offer.item} />
          <div className="entry-actions">
            <button className="btn primary" disabled={!active || offer.stock === 0} onClick={() => buy(offer.item)}><ShoppingBag size={16} /> {offer.stock === 0 ? 'Out of stock' : `Buy for ${offer.price} ${offer.unit.toUpperCase()}`}</button>
            <div className="entry-status" role="status">{status}</div>
          </div>
        </>}
      </section>
    </div>
    {dm && editing && <Modal wide title={merchantDraft ? 'Edit merchant' : 'New merchant'} close={() => setEditing(false)}><MerchantForm merchant={merchantDraft} customItems={customItems} close={() => setEditing(false)} /></Modal>}
    {dm && deleting && merchant && <Modal title={`Delete ${merchant.name}?`} close={() => setDeleting(false)}><p>This removes the merchant and its stock settings, not any equipment.</p><div className="dialog-actions"><button className="btn" onClick={() => setDeleting(false)}>Cancel</button><button className="btn destructive" onClick={() => { deleteShop(merchant.id); selectShop(''); setDeleting(false) }}>Delete merchant</button></div></Modal>}
    {blocked && <Modal title="Purchase blocked" close={() => setBlocked(undefined)}><p role="alert">{blocked.message}</p><div className="dialog-actions"><button className="btn" onClick={() => setBlocked(undefined)}>{dm ? 'Cancel' : 'Close'}</button>{dm && <button className="btn primary" onClick={() => buy(blocked.item, true)}>DM Override</button>}</div></Modal>}
    {dm && overridePlayer && <Modal wide title="DM Edit" close={() => setOverridePlayer(undefined)}><DmEdit player={overridePlayer} close={() => setOverridePlayer(undefined)} /></Modal>}
  </>
}
