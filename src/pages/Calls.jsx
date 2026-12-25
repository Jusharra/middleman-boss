import { useSearchParams } from 'react-router-dom'
import { useMemo, useState } from 'react'
import { useData } from '../lib/data'
import { PageHead, downloadCsv } from '../components/ui'
import CallTable from '../components/CallTable'
import PhoneNote from '../components/PhoneNote'

export default function Calls() {
  const { calls } = useData()
  const [status, setStatus] = useState('All')
  const [site, setSite] = useState('All')
  const [q, setQ] = useState(useSearchParams()[0].get('q') || '')
  const sites = ['All', ...new Set(calls.map((c) => c.site).filter(Boolean))]

  const rows = useMemo(
    () => calls.filter((c) => (status === 'All' || c.status === status) && (site === 'All' || c.site === site) && (c.caller + c.city).toLowerCase().includes(q.toLowerCase())),
    [calls, status, site, q],
  )

  return (
    <>
      <PageHead title="Calls" sub={`${rows.length} calls`}>
        <button className="btn ghost" onClick={() => downloadCsv('calls.csv', rows.map(({ id, numberId, partnerId, recording, ...r }) => r))}>Export CSV</button>
      </PageHead>
      <PhoneNote />
      <div className="filters reveal">
        <input placeholder="Search caller or city" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          {['All', 'Answered', 'Missed'].map((s) => <option key={s} value={s}>{s === 'All' ? 'All statuses' : s}</option>)}
        </select>
        <select aria-label="Website" value={site} onChange={(e) => setSite(e.target.value)}>
          {sites.map((s) => <option key={s} value={s}>{s === 'All' ? 'All websites' : s}</option>)}
        </select>
      </div>
      {!rows.length && <div className="card muted">{calls.length ? 'No calls match.' : 'No calls yet. Calls to your CallFire numbers show up here.'}</div>}
      <CallTable rows={rows} />
    </>
  )
}
