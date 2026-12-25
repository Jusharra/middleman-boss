import { Link } from 'react-router-dom'
import { calls, leads, partners, territories, revenueSeries } from '../data/mock'
import { AreaChart, Badge, Count, Info, PageHead } from '../components/ui'

export default function Dashboard() {
  const answered = calls.filter((c) => c.status === 'Answered').length
  const revenue = revenueSeries[revenueSeries.length - 1].v
  const trial = partners.filter((p) => p.stage === 'Live - Free Trial')
  const byTerritory = Object.entries(
    calls.reduce((a, c) => ((a[c.city] = (a[c.city] || 0) + 1), a), {}),
  ).sort((a, b) => b[1] - a[1]).slice(0, 5)
  const max = byTerritory[0]?.[1] || 1

  return (
    <>
      <PageHead title="Dashboard" sub="Everything you own, at a glance" />
      <div className="grid4">
        <div className="card kpi tilt reveal"><small>Calls</small><b><Count value={calls.length} /></b><span className="up">{answered} answered</span></div>
        <div className="card kpi tilt reveal"><small>Open leads</small><b><Count value={leads.filter((l) => !['Paid', 'Lost'].includes(l.stage)).length} /></b><span>{leads.length} total</span></div>
        <div className="card kpi tilt reveal"><small>Monthly revenue</small><b><Count value={revenue} prefix="$" /></b><span className="up">Demo figure</span></div>
        <div className="card kpi tilt reveal"><small>Territories</small><b><Count value={territories.length} /></b><span>{territories.filter((t) => t.stage === 'Building').length} building</span></div>
      </div>

      <div className="grid2">
        <div className="card reveal">
          <h3>Revenue <Info text="Commission plus flat fees collected through you. Demo numbers until Airtable is connected." /></h3>
          <AreaChart data={revenueSeries} />
        </div>
        <div className="card reveal">
          <h3>Calls by city</h3>
          {byTerritory.map(([city, n]) => (
            <div key={city} className="bar">
              <span>{city}</span>
              <div><i style={{ width: `${(n / max) * 100}%` }} /></div>
              <b>{n}</b>
            </div>
          ))}
        </div>
      </div>

      <div className="grid2">
        <div className="card reveal">
          <h3>Free trial watch</h3>
          {trial.length ? trial.map((p) => (
            <div key={p.id} className="rowline">
              <div><b>{p.company}</b><small>{p.calls} of 3 free calls used</small></div>
              <Badge tone="gold">{p.calls >= 3 ? 'Pitch now' : 'On trial'}</Badge>
            </div>
          )) : <p className="muted">No partners on a free trial.</p>}
          <Link to="/partners" className="link">All partners →</Link>
        </div>
        <div className="card reveal">
          <h3>Recent calls</h3>
          {calls.slice(0, 5).map((c) => (
            <div key={c.id} className="rowline">
              <div><b>{c.caller}</b><small>{c.site} · {c.city}</small></div>
              <Badge tone={c.status === 'Answered' ? 'green' : 'red'}>{c.status}</Badge>
            </div>
          ))}
          <Link to="/calls" className="link">All calls →</Link>
        </div>
      </div>
      
    </>
  )
}
