import { Link } from 'react-router-dom'
import { useData } from '../lib/data'
import { isLead } from '../lib/partners'
import { AreaChart, Badge, Count, Info, PageHead } from '../components/ui'

export default function Dashboard() {
  const { calls, partners, territories, revenueSeries, live } = useData()
  const answered = calls.filter((c) => c.status === 'Answered').length
  const revenue = revenueSeries[revenueSeries.length - 1].v
  const trial = partners.filter((p) => p.stage === 'Free Trial' && !p.archived)
  const leads = partners.filter((p) => isLead(p) && !p.archived)
  const byTerritory = Object.entries(
    calls.reduce((a, c) => ((a[c.city || 'No city'] = (a[c.city || 'No city'] || 0) + 1), a), {}),
  ).sort((a, b) => b[1] - a[1]).slice(0, 5)
  const max = byTerritory[0]?.[1] || 1

  return (
    <>
      <PageHead title="Dashboard" sub="Everything you own, at a glance" />
      <div className="grid4">
        <div className="card kpi tilt reveal"><small>Calls</small><b><Count value={calls.length} /></b><span className="up">{answered} answered</span></div>
        <div className="card kpi tilt reveal"><small>Leads</small><b><Count value={leads.length} /></b><span>Potential partners</span></div>
        <div className="card kpi tilt reveal"><small>Monthly revenue</small><b><Count value={revenue} prefix="$" /></b><span>{live ? 'Collected this month' : 'Sample figure'}</span></div>
        <div className="card kpi tilt reveal"><small>Territories</small><b><Count value={territories.length} /></b><span>{territories.filter((t) => t.stage === 'Building').length} building</span></div>
      </div>

      <div className="grid2">
        <div className="card reveal">
          <h3>Revenue <Info text="Everything marked Paid in your Revenue Ledger, by month." /></h3>
          <AreaChart data={revenueSeries} />
        </div>
        <div className="card reveal">
          <h3>Calls by city</h3>
          {!byTerritory.length && <p className="muted">No calls logged yet.</p>}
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
              <div><Link to={`/partners/${p.id}`}><b>{p.company}</b></Link><small>{p.freeAllowed ? `${p.freeUsed} of ${p.freeAllowed} free calls used` : 'No free-call limit set'}</small></div>
              <Badge tone="gold">{p.freeAllowed && p.freeUsed >= p.freeAllowed ? 'Pitch now' : 'On trial'}</Badge>
            </div>
          )) : <p className="muted">No partners on a free trial.</p>}
          <Link to="/leads" className="link">All potential partners →</Link>
        </div>
        <div className="card reveal">
          <h3>Recent calls</h3>
          {!calls.length && <p className="muted">No calls logged yet.</p>}
          {calls.slice(0, 5).map((c) => (
            <div key={c.id} className="rowline">
              <div><b>{c.caller}</b><small>{[c.site, c.city].filter(Boolean).join(' · ')}</small></div>
              <Badge tone={c.status === 'Answered' ? 'green' : 'red'}>{c.status}</Badge>
            </div>
          ))}
          <Link to="/calls" className="link">All calls →</Link>
        </div>
      </div>
    </>
  )
}
