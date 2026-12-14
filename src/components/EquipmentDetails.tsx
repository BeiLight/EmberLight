import { categoryOf, equipmentDescription, itemWeight, weaponProperties, type Equipment } from '../srd'

export function EquipmentDetails({ item }: { item: Equipment }) {
  const weight = itemWeight(item)
  const armor = item.armor_class
  return <div className="details">
    <dl className="details-stats">
      <div><dt>Category</dt><dd>{categoryOf(item)}</dd></div>
      <div><dt>Cost</dt><dd>{item.cost.quantity} {item.cost.unit.toUpperCase()}</dd></div>
      <div><dt>Weight (lbs)</dt><dd>{weight === undefined ? 'Not listed in SRD' : `${weight} lbs`}</dd></div>
      {item.weapon_category && <div><dt>Weapon type</dt><dd>{item.weapon_category} {item.weapon_range}</dd></div>}
      {item.weapon_category && <div><dt>Damage</dt><dd>{item.damage ? `${item.damage.damage_dice} ${item.damage.damage_type.name}` : 'None listed'}</dd></div>}
      {item.two_handed_damage && <div><dt>Two-handed damage</dt><dd>{item.two_handed_damage.damage_dice} {item.two_handed_damage.damage_type.name}</dd></div>}
      {item.range && <div><dt>Range</dt><dd>{item.range.normal}{item.range.long ? `/${item.range.long}` : ''} ft</dd></div>}
      {item.throw_range && <div><dt>Thrown range</dt><dd>{item.throw_range.normal}{item.throw_range.long ? `/${item.throw_range.long}` : ''} ft</dd></div>}
      {armor && <>
        <div><dt>Armor Class</dt><dd>{item.armor_category === 'Shield' ? '+' : ''}{armor.base}{armor.dex_bonus ? ` + DEX${armor.max_bonus == null ? '' : ` (max +${armor.max_bonus})`}` : ''}</dd></div>
        <div><dt>Strength required</dt><dd>{item.str_minimum || 'None'}</dd></div>
        <div><dt>Stealth disadvantage</dt><dd>{item.stealth_disadvantage ? 'Yes' : 'No'}</dd></div>
      </>}
      {item.speed && <div><dt>Speed</dt><dd>{item.speed.quantity} {item.speed.unit}</dd></div>}
      {item.capacity && <div><dt>Capacity</dt><dd>{item.capacity}</dd></div>}
    </dl>
    {equipmentDescription(item).map((line, i) => <p key={i}>{line}</p>)}
    {item.properties?.length ? <div className="detail-list"><h4>Weapon properties</h4>{item.properties.map((ref) => {
      const description = weaponProperties.get(ref.index)
      return <p key={ref.index}><strong>{ref.name}{description ? ':' : ''}</strong> {description}</p>
    })}</div> : item.weapon_category ? <p><strong>Weapon properties:</strong> None</p> : null}
    {item.special?.map((line, i) => <p key={i}>{line}</p>)}
    {item.contents && <div className="detail-list"><h4>Pack contents</h4><ul className="pack-list">{item.contents.map(({ item: ref, quantity }) => <li key={ref.index}>{quantity} × {ref.name}</li>)}</ul></div>}
  </div>
}
