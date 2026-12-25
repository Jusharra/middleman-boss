import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useData } from '../lib/data'
import { DONE_STAGES, LEAD_STAGES, jobStage } from '../lib/stages'
import { Badge, Drawer, Info, PageHead, ViewToggle, downloadCsv, money, parseCsv } from '../components/ui'

const jobTone = { 'New Lead': 'gold', 'Quote Needed': 'gold', 'Quote Sent': 'blue', Booked: 'blue', 'Job Done': 'green', Won: 'green', Paid: 'green', Lost: 'red' }
const tone = { 'Follow up': 'gold', 'Followed up': 'blue', 'Repeat customer': 'green' }

export default function Clients() {
  const { clients, live, change } = useData()
  const [params] = useSearchParams()
  const [view, setView] = useState('cards')
  const [follow, setFollow] = useState('All')
  const [stage, setStage] = useState('')
  const [msg, setMsg] = useState('')
  const file = useRef(null)
  const [q, setQ] = useState(params.get('q') || '')
  const [openId, setOpenId] = useState('')
  const open = clients.find((c) => c.jobs.some((j) => j.id === openId))
  const setOpen = (c) => setOpenId(c?.jobs[0].id || '')
  const rows = clients.filter((c) => (follow === 'All' || c.follow === follow) && (!stage || c.stage === stage) && (c.name + c.service + c.city + c.partner).toLowerCase().includes(q.toLowerCase()))

  const save = async (patch, body, done) => {
    setMsg('')
    try {
      await change(patch, body)
      setMsg(live ? done : `${done} Sample data, so nothing is saved.`)
    } catch (e) {
      setMsg(`Not saved. ${e.message}.`)
    }
  }
  const move = (job, s) => save(
    (d) => ({ clients: d.clients.map((c) => (c.jobs.some((j) => j.id === job.id) ? { ...c, ...(c.id === job.id && { stage: s }), jobs: c.jobs.map((j) => (j.id === job.id ? { ...j, stage: s } : j)) } : c)) }),
    { action: 'moveLead', id: job.id, stage: s }, `Job moved to ${jobStage(s)}.`)
  const importCsv = async (e) => {
    const chosen = e.target.files[0]
    e.target.value = ''
    if (!chosen) return
    const today = new Date().toLocaleDateString('en-CA')
    const add = parseCsv(await chosen.text()).map((raw) => Object.fromEntries(Object.entries(raw).map(([k, v]) => [k.toLowerCase(), v]))).filter((r) => r.name).map((r) => ({
      name: r.name, service: r.service || '', city: r.city || '', phone: r.phone || '', email: r.email || '',
      value: Number(String(r.value || '').replace(/[$,]/g, '')) || 0, stage: LEAD_STAGES.find((s) => [s, jobStage(s)].includes(r.stage)) || 'New Lead',
    }))
    if (!add.length) return setMsg('No clients found in that file. It needs a column called Name.')
    save((d) => ({ clients: [...add.map((r, i) => { const id = `new${Date.now()}${i}`; return { ...r, id, partner: '', spent: 0, last: today, follow: '', discount: false, jobs: [{ id, service: r.service, stage: r.stage, value: r.value, date: today }] } }), ...d.clients] }), { action: 'addLeads', rows: add }, `${add.length} added.`)
  }

  return (
    <>
      <PageHead title="Clients" sub="Customers whose jobs came through your sites">
        <ViewToggle value={view} onChange={setView} />
        <button className="btn ghost" onClick={() => downloadCsv('clients.csv', rows.map(({ id, jobs, ...r }) => ({ ...r, stage: jobStage(r.stage) })))}>Export CSV</button>
        <button className="btn ghost" onClick={() => file.current.click()}>Import</button>
        <input ref={file} type="file" accept=".csv" hidden onChange={importCsv} />
      </PageHead>
      <div className="filters reveal">
        <input aria-label="Search clients" placeholder="Search clients" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Job stage" value={stage} onChange={(e) => setStage(e.target.value)}><option value="">All jobs</option>{LEAD_STAGES.map((s) => <option key={s} value={s}>{jobStage(s)}</option>)}</select>
        <select aria-label="Follow-up status" value={follow} onChange={(e) => setFollow(e.target.value)}>
          {['All', ...Object.keys(tone)].map((s) => <option key={s} value={s}>{s === 'All' ? 'All follow-ups' : s}</option>)}
        </select>
      </div>
      {!rows.length && <div className="card muted">{clients.length ? 'No clients match. Clear the search or pick another status.' : 'No clients yet. Customers whose jobs come through your sites show up here.'}</div>}
      {view === 'cards' ? (
        <div className="grid3">
          {rows.map((c) => (
            <button key={c.id} className="card click reveal" onClick={() => setOpen(c)}>
              <div className="rowline"><h3>{c.name}</h3><Badge tone={jobTone[c.stage]}>{jobStage(c.stage)}</Badge></div>
              <p className="muted">{[c.service, c.city].filter(Boolean).join(' · ')}</p>
              <div className="kv"><span>Partner</span><b>{c.partner || '—'}</b><span>Spent</span><b>{money(c.spent)}</b>{c.follow && <><span>Follow-up</span><b>{c.follow}</b></>}</div>
            </button>
          ))}
        </div>
      ) : !!rows.length && (
        <div className="card tablecard reveal">
          <table>
            <thead><tr><th>Client</th><th>Service</th><th>City</th><th>Partner</th><th>Spent</th><th>Job</th><th>Follow-up</th></tr></thead>
            <tbody>{rows.map((c) => <tr key={c.id} className="click" onClick={() => setOpen(c)}><td>{c.name}</td><td>{c.service}</td><td>{c.city}</td><td>{c.partner}</td><td>{money(c.spent)}</td><td><Badge tone={jobTone[c.stage]}>{jobStage(c.stage)}</Badge></td><td>{c.follow ? <Badge tone={tone[c.follow]}>{c.follow}</Badge> : '—'}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      <Drawer open={!!open} onClose={() => setOpen(null)} title={open?.name}>
        {open && (
          <>
            <div className="kv">
              {open.phone && <><span>Phone</span><b><a href={`tel:${open.phone}`}>{open.phone}</a></b></>}
              {open.email && <><span>Email</span><b>{open.email}</b></>}
              <span>Last service</span><b>{open.service}</b>
              <span>City</span><b>{open.city || '—'}</b>
              <span>Partner</span><b>{open.partner || '—'}</b>
              <span>Last job</span><b>{open.last}</b>
              <span>Follow-up</span><b>{open.follow || 'After the job is done'}</b>
              <span>Repeat discount <Info text="10% off the next service, paid from your cut so the partner still gets their full amount." /></span><b className="goldtxt">{open.discount ? 'Eligible' : 'Not set'}</b>
            </div>
            <h4 className="sect">Jobs</h4>
            {open.jobs.map((j) => (
              <div key={j.id} className="rowline"><div>{j.service || 'Job'}<small>{j.date}{j.value ? `, ${money(j.value)}` : ''}</small></div>
                <select aria-label={`Stage of ${j.service || 'job'}`} value={j.stage} onChange={(e) => move(j, e.target.value)}>{[...new Set([...LEAD_STAGES, j.stage])].map((s) => <option key={s} value={s}>{jobStage(s)}</option>)}</select></div>
            ))}
            {open.jobs.some((j) => DONE_STAGES.includes(j.stage)) && <>
            <h4 className="sect">Follow-up message</h4>
            <p className="msg">Hi, thanks for booking with us. How did your {open.service.toLowerCase()} go? If you were happy with it, a Google review would mean a lot.{open.discount && ' Mention this message for 10% off your next service.'} Reply STOP to opt out.</p>
            <p className="muted">Preview only. Messages send once CallFire is connected. Finish an activity linked to this job in Airtable to mark it followed up.</p>
            </>}
          </>
        )}
      </Drawer>
      {msg && <button className="toast" role="status" onClick={() => setMsg('')}>{msg}</button>}
    </>
  )
}
