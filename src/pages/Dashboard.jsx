import { Link } from 'react-router-dom'
import { useData } from '../lib/data'
import { running, toPitch, trialOf } from '../lib/outreach'
import { isLead } from '../lib/partners'
import { AreaChart, Badge, Count, Info, PageHead } from '../components/ui'

export default function Dashboard() {
  const data = useData()
  const { calls, partners, territories, revenueSeries, live } = data
  const answered = calls.filter((c) => c.status === 'Answered').length
  const revenue = revenueSeries[revenueSeries.length - 1].v
  const trials = [...toPitch(data), ...running(data), ...partners.filter((p) => p.stage === 'Free Trial' && !p.archived && !trialOf(data, p)).map((p) => ({ p }))]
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
          <h3>Free trials</h3>
          {!trials.length && <p className="muted">No free trials running. Move a business to Free Trial on the Leads page to start one.</p>}
          {trials.map(({ t, p }) => (
            <div key={t?.id || p.id}>
              <div className="rowline">
                <div><Link to={`/partners/${p.id}`}><b>{p.company}</b></Link><small>{t ? `${t.name}. ${t.sent} of ${t.given} free leads sent` : 'No phone number picked yet'}</small></div>
                <Badge tone={!t ? 'gray' : t.sent >= t.given ? 'red' : 'gold'}>{!t ? 'Not started' : t.sent >= t.given ? 'Pitch now' : 'On trial'}</Badge>
              </div>
              {t && <progress max={t.given} value={t.sent} aria-label="Free leads used" />}
            </div>
          ))}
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
