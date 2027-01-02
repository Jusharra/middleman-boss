import { useState } from 'react'
import { SAID } from '../lib/jobs'

const nice = (d) => new Date(d.length === 10 ? `${d}T12:00` : d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

// What a partner sees on their phone. HQ shows the same form as a preview.
export default function CheckForm({ company, waiting, onSend }) {
  const [said, setSaid] = useState({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (id, part) => setSaid({ ...said, [id]: { ...said[id], ...part } })
  const answers = Object.entries(said).filter(([, a]) => a.said).map(([id, a]) => ({ id, said: a.said, total: a.said === 'won' ? a.total || '' : '' }))
  const send = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      await onSend(answers)
    } catch (x) {
      setErr(`${x.message}.`)
      setBusy(false)
    }
  }
  if (!waiting.length) return <div className="paper"><h3>Hi {company}</h3><p>You're all caught up. Nothing to answer right now.</p></div>
  return (
    <form className="paper" onSubmit={send}>
      <h3>Hi {company}, how did these go?</h3>
      {waiting.map((w) => (
        <div key={w.id} className="checkrow"><b>{w.who}</b><small>{w.about}, {nice(w.date)}</small>
          <div className="chips">{Object.entries(SAID).map(([k, n]) => <button type="button" key={k} className={'papchip' + (said[w.id]?.said === k ? ' on' : '')} aria-pressed={said[w.id]?.said === k} onClick={() => set(w.id, { said: k })}>{n}</button>)}</div>
          {said[w.id]?.said === 'won' && <label>Job total in dollars<input type="number" inputMode="decimal" min="0" max="1000000" step="0.01" placeholder="Empty if not done" value={said[w.id].total || ''} onChange={(e) => set(w.id, { total: e.target.value })} /></label>}
        </div>
      ))}
      {err && <p role="alert" style={{ color: '#970d24' }}>{err}</p>}
      <button className="paybtn" disabled={busy || !answers.length}>{busy ? 'Sending…' : 'Send my answers'}</button>
    </form>
  )
}
