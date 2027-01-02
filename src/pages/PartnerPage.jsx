import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Archive, ArchiveRestore, ArrowLeft, Calendar, MessageSquare, Pencil, Phone, Trash2 } from 'lucide-react'
import { DeleteBox, Face, MeetingForm, MessageForm, PartnerForm, Toast, TrialForm, usePartners } from '../components/PartnerTools'
import { EmailCard } from '../components/Inbox'
import { BillingTab } from '../components/PartnerMoney'
import { JobsTab, LeadCrm } from '../components/PartnerJobs'
import { Badge, Tabs, downloadCsv, money } from '../components/ui'
import { useData } from '../lib/data'
import { DEAL_STAGES, HINTS, WON, homeOf, isLead, stageName, stageTone } from '../lib/partners'
import { labelOf } from '../lib/services'
import { trialOf } from '../lib/outreach'
import { digits } from '../lib/phone'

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

const when = (d, time) => new Date(d).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', ...(time && { hour: 'numeric', minute: '2-digit' }) })

function Assigned({ p, tools }) {
  const { websites, numbers, territories } = useData()
  const [add, setAdd] = useState('')
  const mine = numbers.filter((n) => n.partnerId === p.id)
  const free = numbers.filter((n) => !n.partnerId && n.status !== 'Retired')
  const areas = territories.filter((t) => t.partnerId === p.id)
  const trial = trialOf({ territories }, p)
  const setSite = (siteId) => tools.run(tools.edit([p.id], { siteId, site: websites.find((w) => w.id === siteId)?.name || '' }), { action: 'assignSite', id: p.id, siteId }, siteId ? 'Website assigned.' : 'Website taken off.')
  const link = (n, on) => {
    const status = on ? (WON.includes(p.stage) ? 'Assigned - Paid' : 'Assigned - Trial') : 'Available'
    tools.run((d) => ({ numbers: d.numbers.map((x) => (x.id === n.id ? { ...x, partnerId: on ? p.id : '', partner: on ? p.company : '', status } : x)) }),
      { action: 'assignNumber', ...(n.id.startsWith('cf-') ? { number: n.number } : { id: n.id }), partnerId: on ? p.id : '', status }, on ? `${n.number} is now theirs. Check where it forwards on its page.` : `${n.number} is free again. It still forwards where it did before.`)
    setAdd('')
  }
  return (
    <div className="card form">
      <h3>What they're connected to</h3>
      <label>Website<select value={p.siteId} onChange={(e) => setSite(e.target.value)}><option value="">None yet</option>{websites.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
      <div>
        <small className="muted">Phone number you gave them</small>
        {mine.map((n) => <div key={n.id} className="rowline"><Link className="link" to={`/numbers/${digits(n.number)}`}>{n.number}</Link><button type="button" className="textlink" onClick={() => link(n, false)}>Take back</button></div>)}
        <div className="row numberpick">
          <select aria-label="Pick a number to give them" value={add} onChange={(e) => setAdd(e.target.value)}><option value="">{free.length ? (mine.length ? 'Give them another number' : 'Pick a number') : 'No free numbers'}</option>{free.map((n) => <option key={n.id} value={n.id}>{[n.number, n.site || n.city].filter(Boolean).join(', ')}</option>)}</select>
          <button type="button" className="btn ghost" disabled={!add} onClick={() => link(free.find((n) => n.id === add), true)}>Assign</button>
        </div>
      </div>
      {areas.map((t) => <div key={t.id} className="rowline"><div>{t.name || t.niche}</div><Badge tone={t.stage === 'Live - Paid' ? 'green' : 'gold'}>{t.stage === 'Live - Free Trial' ? 'Free trial' : t.stage === 'Live - Paid' ? 'Paid' : t.stage}</Badge></div>)}
      {trial && <div><progress max={trial.given} value={trial.sent} aria-label="Free leads used" /><small className="muted">{trial.sent} of {trial.given} free leads sent</small></div>}
      {!trial && isLead(p) && <div><button type="button" className="btn ghost" onClick={() => tools.setTrial(p)}>Start their free trial</button></div>}
    </div>
  )
}

function History({ p, tools }) {
  const { activity } = useData()
  const [note, setNote] = useState('')
  const mine = activity.filter((a) => a.partnerId === p.id)
  const now = new Date().toISOString()
  const add = async (e) => {
    e.preventDefault()
    if (await tools.log(p, { type: 'Note', what: note.trim() }, 'Note saved.')) setNote('')
  }
  return (
    <div className="card form">
      <h3>History</h3>
      <form className="row" onSubmit={add}><input required aria-label="Add a note" placeholder="Add a note" maxLength="200" value={note} onChange={(e) => setNote(e.target.value)} /><button className="btn ghost">Save</button></form>
      {!mine.length && <p className="muted">Nothing yet. Emails, calls, meetings and notes show up here.</p>}
      <ul className="changes">{mine.map((a) => <li key={a.id}><small>{a.type === 'Meeting' && a.date > now ? 'Coming up' : a.type}, {when(a.date, a.type === 'Meeting')}</small><b>{a.what}</b>{a.note && <span>{a.note}</span>}</li>)}</ul>
    </div>
  )
}

export default function PartnerPage() {
  const { id } = useParams()
  const { partners, jobs, emails } = useData()
  const tools = usePartners()
  const nav = useNavigate()
  const [open, setOpen] = useState('')
  const asked = useSearchParams()[0].get('tab')
  const [tab, setTab] = useState(['billing', 'jobs'].find((t) => t === asked) || 'about')
  const p = partners.find((x) => x.id === id)
  if (!p) return <div className="card"><p>This business isn't on your list any more.</p><Link className="link" to="/partners">See all partners</Link></div>
  const rows = jobs.filter((j) => j.partnerId === p.id && !j.lost)
  const mail = emails.filter((e) => e.partnerId === p.id)
  const close = () => setOpen('')
  const facts = [['Contact name', p.contact], ['Contact number', p.phone && <a href={`tel:+1${digits(p.phone)}`}>{p.phone}</a>], ['Email', p.email], ['Industry', p.industry], ['Trade', p.trade], ['Services', p.services.join(', ')], ['City', p.city], ['Value a month', p.value ? money(p.value) : ''], ['How you found them', p.source], ['Added', when(p.created)]]

  return (
    <>
      <Link className="back" to={homeOf(p)}><ArrowLeft size={16} /> {isLead(p) ? 'Leads' : 'Partners'}</Link>
      <div className="pagehead profile">
        <Face p={p} big />
        <div className="grow"><h1>{p.company}</h1><p>{[labelOf(p), p.city].filter(Boolean).join(', ')} <Badge tone={stageTone[p.stage]}>{stageName(p.stage)}</Badge> {p.archived && <Badge>Archived</Badge>}</p></div>
        <div className="actions">
          {p.phone && <a className="btn" href={`tel:+1${digits(p.phone)}`}><Phone size={15} /> Call</a>}
          <button className="btn ghost" onClick={() => setOpen('message')}><MessageSquare size={15} /> Message</button>
          <button className="btn ghost" onClick={() => setOpen('meet')}><Calendar size={15} /> Schedule</button>
          <button className="btn ghost" onClick={() => setOpen('edit')}><Pencil size={15} /> Edit</button>
          <button className="btn ghost" onClick={() => tools.archive([p.id], !p.archived)}>{p.archived ? <><ArchiveRestore size={15} /> Bring back</> : <><Archive size={15} /> Archive</>}</button>
          <button className="iconbtn" aria-label="Delete" title="Delete" onClick={() => setOpen('delete')}><Trash2 size={15} /></button>
        </div>
      </div>

      {!isLead(p) && <Tabs value={tab} onChange={setTab} options={[['about', 'About them'], ['billing', 'Deal and billing'], ['jobs', 'Jobs and CRM']]} />}
      {!isLead(p) && tab === 'billing' && <BillingTab p={p} />}
      {!isLead(p) && tab === 'jobs' && <JobsTab p={p} />}
      {(isLead(p) || tab === 'about') && <>
      <div className="card stagecard">
        <h3>Stage</h3>
        <div className="chips">{DEAL_STAGES.map((s) => <button key={s} title={HINTS[s]} aria-pressed={p.stage === s} className={'chip' + (p.stage === s ? ' on' : '')} onClick={() => p.stage !== s && tools.move([p.id], s)}>{stageName(s)}</button>)}</div>
      </div>

      <div className="split">
        <div className="card">
          <h3>Business and contact</h3>
          <div className="kv">{facts.map(([k, v]) => [<span key={k}>{k}</span>, <b key={`${k}v`}>{v || '—'}</b>])}</div>
          {p.notes && <><h4 className="sect">Notes</h4><p className="notes">{p.notes}</p></>}
        </div>
        <Assigned p={p} tools={tools} />
        {isLead(p) && <LeadCrm p={p} tools={tools} />}
        <History p={p} tools={tools} />
        <div className="card">
          <h3>Jobs and money</h3>
          <div className="kv">
            <span>Calls answered</span><b>{p.calls}</b>
            <span>Jobs done</span><b>{p.jobs}</b>
            <span>Total job value</span><b>{money(p.jobValue)}</b>
            <span>Commission rate</span><b>{p.commissionPct ? `${p.commissionPct}%` : 'Not set'}</b>
            <span>Commission paid</span><b>{money(p.paid)}</b>
            <span>Commission unpaid</span><b className="goldtxt">{money(p.unpaid)}</b>
          </div>
          {!!rows.length && <>
            <div className="jobs"><table className="mini">
              <thead><tr><th>Date</th><th>Job</th><th>Total</th><th>Commission</th><th></th></tr></thead>
              <tbody>{rows.map((j) => <tr key={j.id}><td>{j.date}</td><td>{j.desc}</td><td>{money(j.total)}</td><td>{money((j.total * j.pct) / 100)}</td><td><Badge tone={{ Paid: 'green', Unpaid: 'gold' }[state(j)]}>{state(j)}</Badge></td></tr>)}</tbody>
            </table></div>
            <div className="row"><button className="btn" onClick={() => openReport(p, rows)}>Generate statement</button><button className="btn ghost" onClick={() => downloadCsv(`${p.company}-jobs.csv`, rows.map(({ id: _, partnerId, lost, ...r }) => r))}>Export CSV</button></div>
          </>}
        </div>
      </div>

      </>}

      {!!mail.length && (isLead(p) || tab === 'about') && <><h2 className="gap">Emails</h2><div className="pitches">{mail.map((e) => <EmailCard key={e.id} e={e} showPartner={false} />)}</div></>}

      {open === 'edit' && <PartnerForm partner={p} onClose={close} onDone={(m) => { close(); tools.setMsg(m) }} />}
      {open === 'message' && <MessageForm p={p} tools={tools} onClose={close} onEdit={() => setOpen('edit')} />}
      {open === 'meet' && <MeetingForm p={p} tools={tools} onClose={close} />}
      {open === 'delete' && <DeleteBox rows={[p]} tools={tools} onClose={close} onDone={() => nav(homeOf(p))} />}
      {tools.trial && <TrialForm p={tools.trial} tools={tools} />}
      <Toast msg={tools.msg} onClose={() => tools.setMsg('')} />
    </>
  )
}
