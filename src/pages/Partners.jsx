import { useState } from 'react'
import { useData } from '../lib/data'
import { Badge, Drawer, PageHead, ViewToggle, money, downloadCsv } from '../components/ui'

const tone = { Paying: 'green', Exclusive: 'blue', 'Free Trial': 'gold', Pitched: 'gold', Negotiating: 'gold', Churned: 'red' }

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
// Commission is only owed once the job is done.
const state = (j) => (j.paid ? 'Paid' : j.status === 'Done' ? 'Unpaid' : 'In progress')

function openReport(p, rows) {
  const w = window.open('', '_blank')
  if (!w) return
  const total = rows.reduce((s, j) => s + j.total, 0)
  const due = rows.reduce((s, j) => s + (state(j) === 'Unpaid' ? (j.total * j.pct) / 100 : 0), 0)
  w.document.write(`<html><head><title>${esc(p.company)} statement</title><style>
    body{font-family:Arial;padding:32px;color:#111}h1{color:#8a1020;margin:0}table{border-collapse:collapse;width:100%;margin-top:20px}
    td,th{border-bottom:1px solid #ddd;padding:8px;text-align:left}.t{margin-top:20px;font-size:18px}</style></head><body>
    <h1>Partner statement</h1><p>${esc(p.company)} · ${new Date().toLocaleDateString()}</p>
    <table><tr><th>Date</th><th>Job</th><th>Total</th><th>Commission</th><th>Status</th></tr>
    ${rows.map((j) => `<tr><td>${j.date}</td><td>${esc(j.desc)}</td><td>${money(j.total)}</td><td>${money((j.total * j.pct) / 100)}</td><td>${state(j)}</td></tr>`).join('')}
    </table><p class="t">Total job value: <b>${money(total)}</b><br/>Commission due: <b>${money(due)}</b></p></body></html>`)
  w.document.close()
  w.print()
}

export default function Partners() {
  const { partners, jobs } = useData()
  const [view, setView] = useState('cards')
  const [open, setOpen] = useState(null)
  const rows = open ? jobs.filter((j) => j.partnerId === open.id) : []

  return (
    <>
      <PageHead title="Partners" sub="Click a partner for their jobs and statement">
        <ViewToggle value={view} onChange={setView} />
      </PageHead>
      {!partners.length && <div className="card muted">No partners yet. Add them in Airtable under Partners and they show up here.</div>}
      {view === 'cards' ? (
        <div className="grid3">
          {partners.map((p) => (
            <button key={p.id} className="card click reveal" onClick={() => setOpen(p)}>
              <div className="rowline"><h3>{p.company}</h3><Badge tone={tone[p.stage]}>{p.stage}</Badge></div>
              <div className="kv">
                <span>Calls</span><b>{p.calls}</b>
                <span>Jobs</span><b>{p.jobs}</b>
                <span>Job value</span><b>{money(p.jobValue)}</b>
                <span>Commission unpaid</span><b className={p.unpaid ? 'goldtxt' : ''}>{money(p.unpaid)}</b>
              </div>
            </button>
          ))}
        </div>
      ) : !!partners.length && (
        <div className="card tablecard reveal">
          <table>
            <thead><tr><th>Partner</th><th>Stage</th><th>Calls</th><th>Jobs</th><th>Job value</th><th>Unpaid</th></tr></thead>
            <tbody>
              {partners.map((p) => (
                <tr key={p.id} className="click" onClick={() => setOpen(p)}>
                  <td>{p.company}</td><td><Badge tone={tone[p.stage]}>{p.stage}</Badge></td><td>{p.calls}</td><td>{p.jobs}</td><td>{money(p.jobValue)}</td><td>{money(p.unpaid)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Drawer open={!!open} onClose={() => setOpen(null)} title={open?.company}>
        {open && (
          <>
            <div className="kv">
              <span>Stage</span><b>{open.stage}</b>
              <span>Contact</span><b>{open.contact || '—'}</b>
              <span>Commission rate</span><b>{open.commissionPct ? open.commissionPct + '%' : 'n/a'}</b>
              <span>Total job value</span><b>{money(open.jobValue)}</b>
              <span>Commission paid</span><b>{money(open.paid)}</b>
              <span>Commission unpaid</span><b className="goldtxt">{money(open.unpaid)}</b>
            </div>
            <h4 className="sect">Jobs</h4>
            {rows.length ? (
              <table className="mini">
                <thead><tr><th>Date</th><th>Job</th><th>Total</th><th>Commission</th><th></th></tr></thead>
                <tbody>{rows.map((j) => <tr key={j.id}><td>{j.date}</td><td>{j.desc}</td><td>{money(j.total)}</td><td>{money((j.total * j.pct) / 100)}</td><td><Badge tone={{ Paid: 'green', Unpaid: 'gold' }[state(j)]}>{state(j)}</Badge></td></tr>)}</tbody>
              </table>
            ) : <p className="muted">No jobs logged yet.</p>}
            <div className="row" style={{ marginTop: 18 }}>
              <button className="btn" disabled={!rows.length} onClick={() => openReport(open, rows)}>Generate statement</button>
              <button className="btn ghost" disabled={!rows.length} onClick={() => downloadCsv(`${open.company}-jobs.csv`, rows.map(({ id, partnerId, ...r }) => r))}>Export CSV</button>
            </div>
          </>
        )}
      </Drawer>
    </>
  )
}
