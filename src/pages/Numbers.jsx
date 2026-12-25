import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useData } from '../lib/data'
import { digits } from '../lib/phone'
import { Badge, PageHead } from '../components/ui'
import Credit, { useWallet } from '../components/Credit'
import PhoneNote from '../components/PhoneNote'

export const standing = (n) => {
  if (n.status === 'Retired') return ['Retired', 'red']
  if (n.callfire?.autoRenew === false) return ['Ending', 'red']
  return n.callfire ? ['Active', 'green'] : [n.status, 'gray']
}
export const forwards = (n) => (n.callfire ? n.callfire.forwardTo.join(', ') : n.forwardTo)

export default function Numbers() {
  const { numbers } = useData()
  const [q, setQ] = useState('')
  const go = useNavigate()
  const wallet = useWallet()
  const rows = numbers.filter((n) => {
    const words = [n.number, digits(n.number), forwards(n), n.site, n.partner, n.city].join(' ').toLowerCase()
    return words.includes(q.trim().toLowerCase())
  })

  return (
    <>
      <PageHead title="Active Numbers" sub={`${numbers.length} tracking numbers. Click one to control it.`}>
        <Credit wallet={wallet} />
        <Link to="/buy" className="btn">Buy a number</Link>
      </PageHead>
      <PhoneNote />
      {!numbers.length && <div className="card muted">No tracking numbers yet. Numbers in your CallFire account show up here.</div>}
      {!!numbers.length && <>
        <div className="filters reveal"><input aria-label="Search numbers" placeholder="Search number, website or partner" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="card tablecard reveal">
          <table className="numbers">
            <thead><tr><th>Number</th><th>Forwards to</th><th>Website</th><th>Partner</th><th>Status</th><th>Features on</th><th>Calls</th></tr></thead>
            <tbody>
              {rows.map((n) => {
                const to = `/numbers/${digits(n.number)}`
                const [word, tone] = standing(n)
                const c = n.callfire
                const on = c && [c.type === 'IVR' && 'Menu', c.greeting && 'Greeting', c.whisper && 'Whisper', c.screen && 'Screening', c.recorded && 'Recording', c.voicemail && 'Voicemail'].filter(Boolean)
                return (
                  <tr key={n.id} className="click" onClick={() => go(to)}>
                    <td><Link to={to} className="bignum" onClick={(e) => e.stopPropagation()}>{n.number}</Link><small>{[n.partner, n.city].filter(Boolean).join(' | ') || 'Not assigned yet'}</small></td>
                    <td>{forwards(n) || '—'}</td>
                    <td>{n.site || '—'}</td>
                    <td>{n.partner || '—'}{n.status.startsWith('Assigned') && <small>{n.status.replace('Assigned - ', '')}</small>}</td>
                    <td><Badge tone={tone}>{word}</Badge></td>
                    <td>{on?.length ? on.join(', ') : '—'}</td>
                    <td>{n.calls}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {!rows.length && <p className="muted none">No numbers match.</p>}
        </div>
      </>}
    </>
  )
}
