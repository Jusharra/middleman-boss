import { useData } from '../lib/data'
import { choose, industriesOf, servicesOf, tradesOf } from '../lib/services'

// Three menus that narrow each other: industry, then trade, then service.
export function ServiceMenus({ value, onChange, labels, required }) {
  const { niches } = useData()
  const set = (k) => (e) => onChange(choose(niches, value, { [k]: e.target.value }))
  const menus = [
    ['industry', 'Industry', 'All industries', industriesOf(niches)],
    ['trade', 'Trade', 'All trades', tradesOf(niches, value.industry)],
    ['service', 'Service', 'All services', servicesOf(niches, value).map((n) => n.name)],
  ]
  return menus.map(([k, name, all, options]) => {
    const menu = <select key={k} aria-label={name} required={required} value={value[k]} onChange={set(k)}><option value="">{labels ? 'Pick one' : all}</option>{options.map((o) => <option key={o}>{o}</option>)}</select>
    return labels ? <label key={k}>{name}{menu}</label> : menu
  })
}

const NEW = { industry: '', trade: '', name: '' }
export function NewService({ value, onChange }) {
  const { niches } = useData()
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value })
  return (
    <>
      <label>Industry<input required list="all-industries" maxLength="60" placeholder="Home Services" value={value.industry} onChange={set('industry')} /></label>
      <label>Trade<input required list="all-trades" maxLength="60" placeholder="Plumbing" value={value.trade} onChange={set('trade')} /></label>
      <label>Service<input required maxLength="80" placeholder="Water Heater" value={value.name} onChange={set('name')} /></label>
      <datalist id="all-industries">{industriesOf(niches).map((i) => <option key={i} value={i} />)}</datalist>
      <datalist id="all-trades">{tradesOf(niches, value.industry).map((i) => <option key={i} value={i} />)}</datalist>
    </>
  )
}

// For a business: one industry, one trade, and any number of services in that trade.
export function BusinessLabels({ value, onChange }) {
  const { niches } = useData()
  const { industry, trade, serviceIds, fresh } = value
  const pick = (k) => (e) => {
    const next = choose(niches, { industry, trade, service: '' }, { [k]: e.target.value })
    const left = next.trade ? servicesOf(niches, next).map((n) => n.id) : []
    onChange({ industry: next.industry, trade: next.trade, serviceIds: serviceIds.filter((id) => left.includes(id)) })
  }
  const flip = (id) => onChange({ serviceIds: serviceIds.includes(id) ? serviceIds.filter((x) => x !== id) : [...serviceIds, id] })
  if (fresh) return (
    <fieldset className="labels">
      <div className="pair"><NewService value={fresh} onChange={(f) => onChange({ fresh: f })} /></div>
      <button type="button" className="textlink" onClick={() => onChange({ fresh: null })}>Pick from my list instead</button>
    </fieldset>
  )
  return (
    <fieldset className="labels">
      <div className="pair">
        <label>Industry<select value={industry} onChange={pick('industry')}><option value="">Pick one</option>{industriesOf(niches).map((i) => <option key={i}>{i}</option>)}</select></label>
        <label>Trade<select value={trade} onChange={pick('trade')}><option value="">Pick one</option>{tradesOf(niches, industry).map((i) => <option key={i}>{i}</option>)}</select></label>
      </div>
      {trade && <div className="chips" role="group" aria-label="Services they take calls for">{servicesOf(niches, { industry, trade }).map((n) => <button key={n.id} type="button" aria-pressed={serviceIds.includes(n.id)} className={'chip' + (serviceIds.includes(n.id) ? ' on' : '')} onClick={() => flip(n.id)}>{n.name}</button>)}</div>}
      <small className="muted">{trade ? 'Tap every service they take calls for. ' : ''}<button type="button" className="textlink" onClick={() => onChange({ fresh: { ...NEW, industry, trade } })}>Add one that isn't listed</button></small>
    </fieldset>
  )
}
