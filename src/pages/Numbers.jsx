import { useState } from 'react'
import { Link } from 'react-router-dom'
import { numbers as seed, partners } from '../data/mock'
import { Badge, Info, Modal, PageHead } from '../components/ui'

const tone = { Forwarding: 'green', 'Free trial': 'gold', Unassigned: 'gray', Paused: 'red' }

export default function Numbers() {
  const [rows, setRows] = useState(seed)
  const [edit, setEdit] = useState(null)

  const save = () => {
    setRows(rows.map((n) => (n.id === edit.id ? { ...edit, status: edit.partner ? (edit.status === 'Unassigned' ? 'Forwarding' : edit.status) : 'Unassigned' } : n)))
    setEdit(null)
  }

  return (
    <>
      <PageHead title="Active Numbers" sub={`${rows.length} tracking numbers`}>
        <Link to="/buy" className="btn">Buy a number</Link>
      </PageHead>
      <div className="grid3">
        {rows.map((n) => (
          <div key={n.id} className="card reveal">
            <div className="rowline"><h3>{n.number}</h3><Badge tone={tone[n.status]}>{n.status}</Badge></div>
            <p className="muted">{n.site} · {n.city}</p>
            <div className="kv">
              <span>Partner</span><b>{n.partner || 'Not assigned'}</b>
              <span>Forwards to</span><b>{n.forwardTo || '—'}</b>
              <span>Whisper <Info text="A short message the partner hears before the call connects, so they know it came from your site." /></span><b>{n.whisper ? 'On' : 'Off'}</b>
              <span>Recording</span><b>{n.recording ? 'On' : 'Off'}</b>
              <span>Calls</span><b>{n.calls}</b>
            </div>
            <button className="btn ghost" onClick={() => setEdit({ ...n })}>Assign / forward</button>
          </div>
        ))}
      </div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={`Assign ${edit?.number}`}>
        {edit && (
          <div className="form">
            <label>Partner
              <select value={edit.partner} onChange={(e) => setEdit({ ...edit, partner: e.target.value })}>
                <option value="">Not assigned</option>
                {partners.map((p) => <option key={p.id}>{p.company}</option>)}
              </select>
            </label>
            <label>Forward calls to
              <input value={edit.forwardTo} onChange={(e) => setEdit({ ...edit, forwardTo: e.target.value })} placeholder="(555) 555-5555" />
            </label>
            <label className="check"><input type="checkbox" checked={edit.whisper} onChange={(e) => setEdit({ ...edit, whisper: e.target.checked })} /> Play whisper to partner</label>
            <label className="check"><input type="checkbox" checked={edit.recording} onChange={(e) => setEdit({ ...edit, recording: e.target.checked })} /> Record calls (add a "may be recorded" greeting for callers)</label>
            <p className="muted">Saved here in the demo only. Pushing this to CallFire needs the CallFire connection (see README).</p>
            <button className="btn" onClick={save}>Save</button>
          </div>
        )}
      </Modal>
    </>
  )
}
