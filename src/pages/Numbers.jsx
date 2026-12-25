import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../lib/data'
import { Badge, Info, Modal, PageHead } from '../components/ui'
import PhoneNote from '../components/PhoneNote'

const tone = { 'Assigned - Paid': 'green', 'Assigned - Trial': 'gold', Retired: 'red', 'In CallFire': 'green' }

export default function Numbers() {
  const { numbers: rows, partners, live, change } = useData()
  const [edit, setEdit] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async () => {
    const { id, partnerId, forwardTo, whisper, status } = edit
    const partner = partners.find((p) => p.id === partnerId)?.company || ''
    const next = status === 'Retired' ? status : !partnerId ? 'Available' : status === 'Available' ? 'Assigned - Trial' : status
    setBusy(true)
    setErr('')
    try {
      await change((d) => ({ numbers: d.numbers.map((n) => (n.id === id ? { ...edit, partner, status: next } : n)) }), { action: 'assignNumber', id, partnerId, forwardTo, whisper, status })
      setEdit(null)
    } catch (e) {
      setErr(`Not saved. ${e.message}.`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHead title="Active Numbers" sub={`${rows.length} tracking numbers`}>
        <Link to="/buy" className="btn">Buy a number</Link>
      </PageHead>
      <PhoneNote />
      {!rows.length && <div className="card muted">No tracking numbers yet. Numbers in your CallFire account show up here.</div>}
      <div className="grid3">
        {rows.map((n) => (
          <div key={n.id} className="card reveal">
            <div className="rowline"><h3>{n.number}</h3><Badge tone={tone[n.status]}>{n.status}</Badge></div>
            <p className="muted">{[n.site, n.city].filter(Boolean).join(' · ') || 'No territory yet'}</p>
            <div className="kv">
              <span>Partner</span><b>{n.partner || 'Not assigned'}</b>
              <span>Forwards to</span><b>{(n.callfire ? n.callfire.forwardTo.join(', ') : n.forwardTo) || 'Not set'}</b>
              <span>Whisper <Info text="A short message the partner hears before the call connects, so they know it came from your site." /></span><b>{(n.callfire ? n.callfire.whisper : n.whisper) ? 'On' : 'Off'}</b>
              {n.callfire && <>
                <span>Greeting</span><b>{n.callfire.greeting ? 'On' : 'Off'}</b>
                <span>Recording</span><b>{n.callfire.recorded ? 'On' : 'Off'}</b>
                <span>Voicemail</span><b>{n.callfire.voicemail ? 'On' : 'Off'}</b>
                {n.callfire.type === 'IVR' && <><span>Setup</span><b>Phone menu (IVR)</b></>}
              </>}
              <span>Calls</span><b>{n.calls}</b>
            </div>
            {!n.id.startsWith('cf-') && <button className="btn ghost" onClick={() => { setErr(''); setEdit({ ...n }) }}>Assign / forward</button>}
          </div>
        ))}
      </div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={`Assign ${edit?.number}`}>
        {edit && (
          <div className="form">
            <label>Partner
              <select value={edit.partnerId} onChange={(e) => setEdit({ ...edit, partnerId: e.target.value })}>
                <option value="">Not assigned</option>
                {partners.map((p) => <option key={p.id} value={p.id}>{p.company}</option>)}
              </select>
            </label>
            <label>Forward calls to
              <input value={edit.forwardTo} onChange={(e) => setEdit({ ...edit, forwardTo: e.target.value })} placeholder="(555) 555-5555" />
            </label>
            <label>Whisper message
              <input value={edit.whisper} onChange={(e) => setEdit({ ...edit, whisper: e.target.value })} placeholder="New lead from your website" />
            </label>
            <p className="muted">{live ? 'Saves to Airtable only. It does not change CallFire yet.' : 'Sample data, so nothing is saved.'}</p>
            {err && <div className="err">{err}</div>}
            <button className="btn" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
          </div>
        )}
      </Modal>
    </>
  )
}
