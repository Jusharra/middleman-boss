import { useSearchParams } from 'react-router-dom'
import { useMemo, useState } from 'react'
import { useData } from '../lib/data'
import { Badge, PageHead, Modal, downloadCsv } from '../components/ui'
import PhoneNote from '../components/PhoneNote'

const fmt = (s) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '—')

export default function Calls() {
  const { calls } = useData()
  const [status, setStatus] = useState('All')
  const [site, setSite] = useState('All')
  const [q, setQ] = useState(useSearchParams()[0].get('q') || '')
  const [sel, setSel] = useState(null)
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
      {!!rows.length && <div className="card tablecard reveal">
        <table>
          <thead>
            <tr><th>Date</th><th>Caller</th><th>Website</th><th>City</th><th>Status</th><th>Duration</th><th>Recording</th><th>Job</th><th>Number</th></tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} onClick={() => setSel(c)} className="click">
                <td>{new Date(c.date).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td>
                <td>{c.caller}</td>
                <td>{c.site || '—'}</td>
                <td>{c.city || '—'}</td>
                <td><Badge tone={c.status === 'Answered' ? 'green' : 'red'}>{c.status}</Badge></td>
                <td>{fmt(c.duration)}</td>
                <td>{c.recording ? <a href={c.recording} target="_blank" rel="noreferrer" aria-label="Play recording" onClick={(e) => e.stopPropagation()}>▶</a> : '—'}</td>
                <td>{c.job ? <Badge tone="gold">Job</Badge> : '—'}</td>
                <td>{c.tracking || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
      <Modal open={!!sel} onClose={() => setSel(null)} title="Call details">
        {sel && (
          <div className="kv">
            <span>Caller</span><b>{sel.caller}</b>
            <span>Website</span><b>{sel.site || '—'}</b>
            <span>City</span><b>{sel.city || '—'}</b>
            <span>Tracking number</span><b>{sel.tracking || '—'}</b>
            <span>Status</span><b>{sel.status}</b>
            {sel.result && <><span>CallFire result</span><b>{sel.result}</b></>}
            <span>Duration</span><b>{fmt(sel.duration)}</b>
            <span>Recording</span><b>{sel.recording ? <audio controls preload="none" src={sel.recording} /> : 'None'}</b>
          </div>
        )}
      </Modal>
    </>
  )
}
