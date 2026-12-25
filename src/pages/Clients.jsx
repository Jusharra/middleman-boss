import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useData } from '../lib/data'
import { Badge, Drawer, Info, PageHead, ViewToggle, downloadCsv, money } from '../components/ui'

const tone = { 'Follow up': 'gold', 'Followed up': 'blue', 'Repeat customer': 'green' }

export default function Clients() {
  const { clients } = useData()
  const [params] = useSearchParams()
  const [view, setView] = useState('cards')
  const [follow, setFollow] = useState('All')
  const [q, setQ] = useState(params.get('q') || '')
  const [open, setOpen] = useState(null)
  const rows = clients.filter((c) => (follow === 'All' || c.follow === follow) && (c.name + c.service + c.city + c.partner).toLowerCase().includes(q.toLowerCase()))

  return (
    <>
      <PageHead title="Clients" sub="Customers whose jobs came through your sites">
        <ViewToggle value={view} onChange={setView} />
        <button className="btn ghost" onClick={() => downloadCsv('clients.csv', rows.map(({ id, ...r }) => r))}>Export CSV</button>
      </PageHead>
      <div className="filters reveal">
        <input aria-label="Search clients" placeholder="Search clients" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Follow-up status" value={follow} onChange={(e) => setFollow(e.target.value)}>
          {['All', ...Object.keys(tone)].map((s) => <option key={s} value={s}>{s === 'All' ? 'All follow-ups' : s}</option>)}
        </select>
      </div>
      {!rows.length && <div className="card muted">{clients.length ? 'No clients match. Clear the search or pick another follow-up status.' : 'No clients yet. A lead shows up here once it reaches Job Done or Paid.'}</div>}
      {view === 'cards' ? (
        <div className="grid3">
          {rows.map((c) => (
            <button key={c.id} className="card click reveal" onClick={() => setOpen(c)}>
              <div className="rowline"><h3>{c.name}</h3><Badge tone={tone[c.follow]}>{c.follow}</Badge></div>
              <p className="muted">{[c.service, c.city].filter(Boolean).join(' · ')}</p>
              <div className="kv"><span>Partner</span><b>{c.partner || '—'}</b><span>Spent</span><b>{money(c.spent)}</b></div>
            </button>
          ))}
        </div>
      ) : !!rows.length && (
        <div className="card tablecard reveal">
          <table>
            <thead><tr><th>Client</th><th>Service</th><th>City</th><th>Partner</th><th>Spent</th><th>Follow-up</th></tr></thead>
            <tbody>{rows.map((c) => <tr key={c.id} className="click" onClick={() => setOpen(c)}><td>{c.name}</td><td>{c.service}</td><td>{c.city}</td><td>{c.partner}</td><td>{money(c.spent)}</td><td><Badge tone={tone[c.follow]}>{c.follow}</Badge></td></tr>)}</tbody>
          </table>
        </div>
      )}
      <Drawer open={!!open} onClose={() => setOpen(null)} title={open?.name}>
        {open && (
          <>
            <div className="kv">
              <span>Last service</span><b>{open.service}</b>
              <span>City</span><b>{open.city || '—'}</b>
              <span>Partner</span><b>{open.partner || '—'}</b>
              <span>Last job</span><b>{open.last}</b>
              <span>Follow-up</span><b>{open.follow}</b>
              <span>Repeat discount <Info text="10% off the next service, paid from your cut so the partner still gets their full amount." /></span><b className="goldtxt">{open.discount ? 'Eligible' : 'Not set'}</b>
            </div>
            <h4 className="sect">Follow-up message</h4>
            <p className="msg">Hi, thanks for booking with us. How did your {open.service.toLowerCase()} go? If you were happy with it, a Google review would mean a lot.{open.discount && ' Mention this message for 10% off your next service.'} Reply STOP to opt out.</p>
            <p className="muted">Preview only. Messages send once CallFire and Make are connected. Finish an activity linked to this job in Airtable to mark it followed up.</p>
          </>
        )}
      </Drawer>
    </>
  )
}
