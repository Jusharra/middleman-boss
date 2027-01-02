import { useState } from 'react'
import { Flag } from 'lucide-react'
import { Badge, Modal } from './ui'

const fmt = (s) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '—')

export default function CallTable({ rows }) {
  const [sel, setSel] = useState(null)
  return (
    <>
      {!!rows.length && <div className="card tablecard reveal">
        <table>
          <thead>
            <tr><th>Date</th><th>Caller</th><th>Website</th><th>Campaign</th><th>City</th><th>Status</th><th>Duration</th><th>Recording</th><th>Job</th><th>Number</th></tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} onClick={() => setSel(c)} className="click">
                <td>{new Date(c.date).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td>
                <td>{c.caller}</td>
                <td>{c.site || '—'}</td>
                <td>{c.campaign ? <span className="campaign"><i><Flag size={12} aria-hidden="true" /></i>{c.campaign}</span> : '—'}</td>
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
            <span>Campaign</span><b>{sel.campaign || '—'}</b>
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
