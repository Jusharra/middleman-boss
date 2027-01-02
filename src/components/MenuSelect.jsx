import { MENUS } from '../lib/menus'

// `automatic` is what the first choice says.
export default function MenuSelect({ value, automatic, onChange }) {
  return <>
    <label>Menu style<select value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{automatic}</option>
      {Object.entries(MENUS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select></label>
    <p className="muted">Every design starts with a menu of its own, so your websites don’t all share one.</p>
  </>
}
