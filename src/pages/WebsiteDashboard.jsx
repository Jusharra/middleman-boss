import { useEffect, useState } from 'react'
import { ArrowLeft, CalendarDays, Download, Globe, Phone, Plus, Trophy } from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { Badge, Modal, PageHead, downloadCsv } from '../components/ui'
import { RankChange, WebsiteDetails, WebsiteStatus, WebsiteThumbnail } from '../components/WebsiteCards'
import { websiteSnapshot } from '../data/websiteSnapshot'
import { useData } from '../lib/data'
import { digits } from '../lib/phone'
import { bestPosition, durationLabel, monthTotals, siteCalls, siteDomain, siteNumbers, useWebsiteKeywords, websiteCallContext } from '../lib/websitePerformance'
import './websites.css'

const demoAvailable = { id: 'demo-spare', number: '(559) 555-0119', city: 'Fresno CA', status: 'Available' }

export default function WebsiteDashboard() {
  const { siteId } = useParams()
  const { hash } = useLocation()
  const { websites, calls, live, numbers, change, phone } = useData()
  const { keywords, status: rankStatus } = useWebsiteKeywords(live)
  const { activity, status: callStatus, asOf } = websiteCallContext(live, calls, phone)
  const [period, setPeriod] = useState(0)
  const [assign, setAssign] = useState(false)
  const [numberId, setNumberId] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const site = websites.find((website) => website.id === siteId)
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
    else window.scrollTo(0, 0)
  }, [siteId, hash])
  if (!site) return <div className="card"><p>Website not found.</p><Link className="link" to="/websites">Back to Websites</Link></div>

  const linked = siteNumbers(site, numbers)
  const available = numbers.filter((number) => !number.siteId && !number.site && !number.partnerId && !number.partner && !/retired/i.test(number.status))
  if (!live && !websiteSnapshot && !numbers.some((number) => number.id === demoAvailable.id)) available.push(demoAvailable)
  const months = monthTotals(siteCalls(site, activity, linked), asOf)
  const month = months[period]
  const tracked = keywords.filter((keyword) => keyword.siteId === siteId).sort((a, b) => bestPosition(a) - bestPosition(b))
  const report = () => downloadCsv(`${site.name}-${month.label}-calls.csv`, [{
    Website: site.name, Month: month.label, Calls: month.count, Answered: month.answered, Missed: month.missed, 'Total duration (seconds)': month.seconds,
  }])

  async function saveNumber(event) {
    event.preventDefault()
    const selected = available.find((number) => number.id === numberId)
    if (!selected) return
    setBusy(true)
    setError('')
    const linkedNumber = { ...selected, siteId, site: site.name }
    try {
      await change((data) => ({
        numbers: data.numbers.some((number) => number.id === numberId)
          ? data.numbers.map((number) => number.id === numberId ? linkedNumber : number)
          : [...data.numbers, linkedNumber],
      }), { action: 'assignNumber', ...(numberId.startsWith('cf-') ? { number: selected.number } : { id: numberId }), siteId })
      setAssign(false)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="websites-page website-dashboard">
      <Link className="website-back" to="/websites"><ArrowLeft size={16} /> Website Collection</Link>
      <PageHead title={site.name} sub={`Website Dashboard${site.repo?.toLowerCase().endsWith('/curbside-auto') ? ' · Curbside Auto' : ''}`}>
        <WebsiteStatus status={site.status} />
        <Link className="btn website-icon-button" to={`/websites/${site.id}/edit`}>Edit website</Link>
        {site.url && <a className="btn ghost website-icon-button" href={site.url} target="_blank" rel="noreferrer"><Globe size={15} /> Open website</a>}
      </PageHead>
      <section className="card website-dashboard-profile">
        <WebsiteThumbnail site={site} />
        <div>
          <h3>Website details</h3>
          {site.url ? <a className="website-domain" href={site.url} target="_blank" rel="noreferrer">{siteDomain(site)}</a> : <span className="muted">Domain not added</span>}
          {site.note && <p className="website-note muted">{site.note}</p>}
          <WebsiteDetails site={site} />
        </div>
      </section>
      <section className="card website-dashboard-calls">
        <header className="website-section-head">
          <div><h3><Phone size={17} /> Call Overview</h3><p className="muted">{month.label}{live ? '' : websiteSnapshot ? (websiteSnapshot.callFire ? ` · From ${websiteSnapshot.data.calls.length} exported CallFire records` : '') : ' · Sample call data'}</p></div>
          <div className="row">
            <label className="website-period"><CalendarDays size={16} /><select aria-label="Call reporting period" value={period} onChange={(e) => setPeriod(Number(e.target.value))}><option value={0}>This month</option><option value={1}>Last month</option></select></label>
            <button className="btn ghost website-icon-button" onClick={report} disabled={!!callStatus || !month.count}><Download size={16} /> Export call summary</button>
          </div>
        </header>
        {callStatus ? <p className="muted">{callStatus}</p> : linked.length || month.count ? <div className="website-kpis">
          <div><span>Inbound calls</span><strong>{month.count}</strong></div>
          <div><span>Answered</span><strong>{month.answered}</strong></div>
          <div><span>Missed</span><strong>{month.missed}</strong></div>
          <div><span>Total duration</span><strong>{durationLabel(month.seconds)}</strong></div>
        </div> : <p className="muted">No tracking number is linked to this website.</p>}
      </section>
      <div className="website-dashboard-grid">
        <section className="card" id="keywords">
          <header className="website-section-head"><h3><Trophy size={17} /> Keyword Rankings</h3><span className="muted">{tracked.length} tracked</span></header>
          {tracked.length ? <div className="website-table"><table><thead><tr><th>Keyword</th><th>Position</th><th>Change</th></tr></thead><tbody>
            {tracked.map((keyword) => <tr key={keyword.id}><td>{keyword.keyword}<small>{keyword.city}</small></td><td>{keyword.position ? `#${keyword.position}` : '—'}</td><td><RankChange keyword={keyword} /></td></tr>)}
          </tbody></table></div> : <p className="muted">{{ loading: 'Loading rankings…', disconnected: 'Rank tracking is disconnected.', error: 'Rankings unavailable.' }[rankStatus] || 'No keywords are tracked for this website.'}</p>}
        </section>
        <section className="card">
          <header className="website-section-head">
            <h3><Phone size={17} /> Tracking Numbers</h3>
            <button className="btn ghost website-icon-button" onClick={() => { setAssign(true); setNumberId(''); setError('') }}><Plus size={15} /> Assign number</button>
          </header>
          {linked.length ? <div className="website-number-list">{linked.map((number) => (
            <div className="rowline" key={number.id}>
              <div>{number.id === demoAvailable.id ? <strong>{number.number}</strong> : <Link to={`/numbers/${digits(number.number)}`}>{number.number}</Link>}<small>{[number.city, number.partner].filter(Boolean).join(' · ')}</small></div>
              <Badge tone={number.partner ? 'gold' : 'gray'}>{number.status}</Badge>
            </div>
          ))}</div> : <p className="muted">No numbers assigned yet.</p>}
        </section>
      </div>
      <section className="card">
        <header className="website-section-head"><h3>Recent Calls</h3><span className="muted">{month.label}</span></header>
        {!callStatus && month.count ? <div className="website-table"><table><thead><tr><th>Date</th><th>City</th><th>Tracking Number</th><th>Status</th><th>Duration</th></tr></thead><tbody>
          {month.rows.slice(0, 6).map((call) => <tr key={call.id}><td>{new Date(call.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</td><td>{call.city || '—'}</td><td>{call.tracking || '—'}</td><td><Badge tone={call.status === 'Answered' ? 'green' : 'red'}>{call.status}</Badge></td><td>{durationLabel(call.duration || 0)}</td></tr>)}
        </tbody></table></div> : <p className="muted">{callStatus || 'No calls for this period.'}</p>}
      </section>
      <Modal open={assign} onClose={() => setAssign(false)} title="Assign tracking number">
        <form className="form" onSubmit={saveNumber}>
          <label>Available numbers<select value={numberId} onChange={(e) => setNumberId(e.target.value)} required>
            <option value="">{available.length ? 'Select a number' : 'No unassigned numbers available'}</option>
            {available.map((number) => <option value={number.id} key={number.id}>{number.number}{number.city ? ` · ${number.city}` : ''}</option>)}
          </select></label>
          {error && <p className="err">{error}</p>}
          <button className="btn" disabled={busy || !numberId}>{busy ? 'Assigning…' : 'Assign to website'}</button>
        </form>
      </Modal>
    </div>
  )
}
