import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Mail } from 'lucide-react'
import { useData } from '../lib/data'
import { DEAL_STAGES, LEAD_SIDE, SOURCES, TEMPLATES, calendarLink, letter, stageName, templateFor } from '../lib/partners'
import { gmailLink, mailLink, trialOf } from '../lib/outreach'
import { digits } from '../lib/phone'
import { local } from '../lib/store'
import { BusinessLabels } from './Services'
import { Modal } from './ui'

const initials = (name) => name.split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)).slice(0, 2).map((w) => w.match(/[a-z0-9]/i)[0].toUpperCase()).join('') || '?'
export const Face = ({ p, big }) => <span className={'face' + (big ? ' big' : '')} aria-hidden="true">{initials(p.company)}</span>

const groups = (ids) => Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) => ids.slice(i * 100, i * 100 + 100))

// Every change to partners goes through here, so each page shows and saves it the same way.
export function usePartners() {
  const { change, live, partners, territories } = useData()
  const [msg, setMsg] = useState('')
  const [trial, setTrial] = useState(null)
  const run = async (patch, body, done) => {
    setMsg('')
    try {
      await change(patch, body)
      if (done) setMsg(live ? done : `${done} Sample data, so nothing is saved.`)
      return true
    } catch (e) {
      setMsg(`Not saved. ${e.message}.`)
      return false
    }
  }
  const edit = (ids, part) => (d) => ({ partners: d.partners.map((p) => (ids.includes(p.id) ? { ...p, ...part } : p)) })
  const count = (ids, word) => (ids.length === 1 ? `${partners.find((p) => p.id === ids[0])?.company} ${word}.` : `${ids.length} businesses ${word}.`)
  const place = (ids, stage) => run(edit(ids, { stage }), groups(ids).map((g) => ({ action: 'movePartners', ids: g, stage })), count(ids, `moved to ${stageName(stage)}`))
  return {
    msg,
    setMsg,
    run,
    edit,
    trial,
    setTrial,
    // Moving one business to Free Trial asks for its number and free leads first. A group is only moved.
    move: (ids, stage) => {
      const p = ids.length === 1 && stage === 'Free Trial' && partners.find((x) => x.id === ids[0])
      if (p && !trialOf({ territories }, p)) return setTrial(p)
      return place(ids, stage)
    },
    place,
    archive: (ids, archived) => run(edit(ids, { archived }), groups(ids).map((g) => ({ action: 'archivePartners', ids: g, archived })), count(ids, archived ? 'archived' : 'brought back')),
    remove: (ids) => run((d) => ({ partners: d.partners.filter((p) => !ids.includes(p.id)) }), groups(ids).map((g) => ({ action: 'deletePartners', ids: g })), count(ids, 'deleted')),
    log: (p, entry, done) => run((d) => ({
      partners: d.partners.map((x) => (x.id === p.id && entry.stage ? { ...x, stage: entry.stage } : x)),
      activity: [{ id: `new${Date.now()}`, partnerId: p.id, partner: p.company, note: '', date: new Date().toISOString(), ...entry }, ...d.activity],
    }), { action: 'logPartner', id: p.id, ...entry }, done),
  }
}

export const Toast = ({ msg, onClose }) => msg && <button className="toast" role="status" onClick={onClose}>{msg}</button>

const BLANK = { company: '', contact: '', phone: '', email: '', industry: '', trade: '', serviceIds: [], city: '', value: '', source: '', siteId: '', notes: '' }

export function PartnerForm({ partner, start, onClose, onDone }) {
  const { change, websites, live, niches } = useData()
  const [form, setForm] = useState(() => ({ ...BLANK, stage: 'Prospect', ...start, ...partner, value: partner?.value || '' }))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    const part = Object.fromEntries([...Object.keys(BLANK), 'stage'].map((k) => [k, form[k]]))
    part.value = Number(form.value) || 0
    const fits = form.fresh ? { industry: form.fresh.industry, trade: form.fresh.trade, services: [form.fresh.name] } : { services: niches.filter((n) => form.serviceIds.includes(n.id)).map((n) => n.name) }
    const shown = { ...part, ...fits, site: websites.find((w) => w.id === part.siteId)?.name || '' }
    const fresh = { archived: false, created: new Date().toISOString(), since: '', calls: 0, jobs: 0, jobValue: 0, commissionPct: 0, paid: 0, unpaid: 0, freeAllowed: 0, freeUsed: 0 }
    // An untouched website may come from their free trial area, so it is only sent when it was changed.
    const { siteId, ...rest } = part
    const body = { action: 'savePartner', ...rest, ...(form.fresh && { fresh: form.fresh }), ...(partner && { id: partner.id }), ...(siteId !== (partner?.siteId || '') && { siteId }) }
    try {
      await change((d) => ({ partners: partner ? d.partners.map((p) => (p.id === partner.id ? { ...p, ...shown } : p)) : [{ ...fresh, id: `new${Date.now()}`, ...shown }, ...d.partners] }), body)
      onDone(`${form.company} ${partner ? 'saved' : `added to ${stageName(form.stage)}`}.${live ? '' : ' Sample data, so nothing is saved.'}`)
    } catch (x) {
      setErr(`Not saved. ${x.message}.`)
      setBusy(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={partner ? `Edit ${partner.company}` : LEAD_SIDE.includes(form.stage) ? 'Add a lead' : 'Add a partner'} wide>
      <form className="form" onSubmit={save}>
        <label>Business name<input required maxLength="100" value={form.company} onChange={set('company')} autoFocus /></label>
        <BusinessLabels value={form} onChange={(part) => setForm({ ...form, ...part })} />
        <div className="pair">
          <label>City or area<input maxLength="100" value={form.city} onChange={set('city')} placeholder="Fresno, CA" /></label>
          <label>Contact name<input maxLength="100" value={form.contact} onChange={set('contact')} /></label>
          <label>Contact number<input type="tel" value={form.phone} onChange={set('phone')} /></label>
          <label>Email<input type="email" value={form.email} onChange={set('email')} /></label>
          <label>Value a month ($)<input type="number" min="0" step="1" value={form.value} onChange={set('value')} /></label>
          <label>Stage<select value={form.stage} onChange={set('stage')}>{DEAL_STAGES.map((s) => <option key={s} value={s}>{stageName(s)}</option>)}</select></label>
          <label>Website they're connected to<select value={form.siteId} onChange={set('siteId')}><option value="">None yet</option>{websites.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
          <label>How you found them<select value={form.source} onChange={set('source')}><option value="">Not set</option>{SOURCES.map((s) => <option key={s}>{s}</option>)}</select></label>
        </div>
        <label>Notes<textarea rows="3" maxLength="5000" value={form.notes} onChange={set('notes')} /></label>
        {err && <div className="err">{err}</div>}
        <div className="row"><button type="button" className="btn ghost" disabled={busy} onClick={onClose}>Go back</button><button className="btn" disabled={busy}>{busy ? 'Saving…' : partner ? 'Save changes' : 'Add'}</button></div>
      </form>
    </Modal>
  )
}

export function MessageForm({ p, tools, onClose, onEdit }) {
  const [from, setFrom] = useState(local.get('sign-as') || '')
  const [template, setTemplate] = useState(templateFor(p))
  const [mail, setMail] = useState(null)
  const draft = mail || letter(p, template, from)
  const sent = async () => {
    const stage = template === 'ballpark' && p.stage === 'Ballpark To Send' ? 'Ballpark Sent' : undefined
    if (await tools.log(p, { type: 'Email', what: `Emailed: ${draft.subject}`, ...(stage && { stage }) }, stage ? `Saved, and ${p.company} moved to Ballpark Sent.` : 'Email saved to their history.')) onClose()
  }
  return (
    <Modal open onClose={onClose} title={`Message ${p.company}`} wide>
      <div className="form pitch">
        <div className="pair">
          <label>Start from<select value={template} onChange={(e) => { setTemplate(e.target.value); setMail(null) }}>{Object.entries(TEMPLATES).map(([k, [name]]) => <option key={k} value={k}>{name}</option>)}</select></label>
          <label>Sign it as<input value={from} maxLength="60" placeholder="Your name" onChange={(e) => { setFrom(e.target.value); local.set('sign-as', e.target.value) }} /></label>
        </div>
        <label>Subject<input value={draft.subject} onChange={(e) => setMail({ ...draft, subject: e.target.value })} /></label>
        <label>Email<textarea rows="12" value={draft.body} onChange={(e) => setMail({ ...draft, body: e.target.value })} /></label>
        {p.email ? (
          <div className="row">
            <a className="btn" href={gmailLink(p.email, draft)} target="_blank" rel="noreferrer"><Mail size={15} /> Open in Gmail</a>
            <a className="btn ghost" href={mailLink(p.email, draft)}>Other email app</a>
            <span className="grow" />
            <button type="button" className="btn ghost" onClick={sent}>I sent it</button>
          </div>
        ) : <p className="tipline">There's no email for {p.company} yet. <button type="button" className="textlink" onClick={onEdit}>Add their email</button></p>}
        {p.email && <p className="muted">Goes to {p.email}. Nothing is sent until you press send in your own email.</p>}
      </div>
    </Modal>
  )
}

// Puts a business on free leads: which number, for which service and city, and how many leads they get.
export function TrialForm({ p, tools }) {
  const { numbers, territories, change, live } = useData()
  const areas = territories.filter((t) => !t.stage.startsWith('Live') && t.stage !== 'Dropped')
  const areaName = (t) => t.name || `${t.niche} - ${t.city}, ${t.state}`
  const [form, setForm] = useState(() => {
    const [service] = p.services
    const guess = service && p.city ? `${service} - ${p.city}` : ''
    const area = areas.find((t) => areaName(t).toLowerCase() === guess.toLowerCase())
    return { number: numbers.find((n) => n.partnerId === p.id)?.number || '', territoryId: area?.id || '', territoryName: area ? '' : guess, free: '3' }
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const close = () => tools.setTrial(null)
  const line = numbers.find((n) => n.number === form.number)
  const open = numbers.filter((n) => n.status !== 'Retired' && (!n.partnerId || n.partnerId === p.id))
  const start = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    const name = form.territoryId ? areaName(areas.find((t) => t.id === form.territoryId)) : form.territoryName.trim()
    const free = Number(form.free)
    const area = { stage: 'Live - Free Trial', partnerId: p.id, partner: p.company, name, sent: 0, given: free }
    try {
      await change((d) => ({
        partners: d.partners.map((x) => (x.id === p.id ? { ...x, stage: 'Free Trial' } : x)),
        territories: form.territoryId ? d.territories.map((t) => (t.id === form.territoryId ? { ...t, ...area } : t)) : [...d.territories, { id: `new${Date.now()}`, freeAllowed: free, freeUsed: 0, ...area }],
        numbers: d.numbers.map((n) => (n.number === form.number ? { ...n, partnerId: p.id, partner: p.company, status: 'Assigned - Trial' } : n)),
      }), { action: 'startTrial', partnerId: p.id, ...form })
      setDone(true)
    } catch (x) {
      setErr(`Not started. ${x.message}.`)
    }
    setBusy(false)
  }
  if (done) return (
    <Modal open onClose={close} title="Free trial started">
      <p>{p.company} gets the next {form.free} answered calls to {form.number} for free. You get an alert when they run out, and the email to send is waiting on Outreach.</p>
      <p className="tipline">{line?.forwardTo ? `That number rings ${line.forwardTo} right now. Make sure that is ${p.company}.` : `Make sure that number forwards to ${p.company}.`}</p>
      {!live && <p className="muted">Sample data, so nothing is saved.</p>}
      <div className="row"><Link className="btn" to={`/numbers/${digits(form.number)}?tab=Voice+Settings`}>Check forwarding</Link><button type="button" className="btn ghost" onClick={close}>Done</button></div>
    </Modal>
  )
  return (
    <Modal open onClose={close} title={`Free trial for ${p.company}`}>
      <form className="form" onSubmit={start}>
        <label>Phone number that sends them calls
          <select required value={form.number} onChange={set('number')}><option value="">{open.length ? 'Pick a number' : 'No free numbers'}</option>{open.map((n) => <option key={n.id} value={n.number}>{[n.number, n.site].filter(Boolean).join(', ')}</option>)}</select>
        </label>
        <label>Service and city
          <select value={form.territoryId} onChange={set('territoryId')}><option value="">Type it below</option>{areas.map((t) => <option key={t.id} value={t.id}>{areaName(t)}</option>)}</select>
        </label>
        {!form.territoryId && <input required aria-label="Service and city" placeholder="Roadside Assistance - Fresno, CA" maxLength="100" value={form.territoryName} onChange={set('territoryName')} />}
        <label>Free leads<input type="number" min="1" max="50" required value={form.free} onChange={set('free')} /></label>
        <p className="muted">Every answered call to this number counts as one free lead, starting now. This doesn't change where calls ring.</p>
        {err && <div className="err">{err}</div>}
        <div className="row"><button type="button" className="btn ghost" disabled={busy} onClick={close}>Go back</button><button className="btn" disabled={busy}>{busy ? 'Starting…' : 'Start free trial'}</button></div>
        {p.stage !== 'Free Trial' && <div><button type="button" className="textlink" disabled={busy} onClick={() => { close(); tools.place([p.id], 'Free Trial') }}>Just move them, I'll pick a number later</button></div>}
      </form>
    </Modal>
  )
}

const pad = (n) => String(n).padStart(2, '0')
const tomorrow = () => { const d = new Date(Date.now() + 86_400_000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }

export function MeetingForm({ p, tools, onClose }) {
  const early = LEAD_SIDE.includes(p.stage)
  const [form, setForm] = useState({ title: `Call with ${p.company}`, day: tomorrow(), time: '10:00', minutes: '30', note: '', move: early && p.stage !== 'Free Trial' })
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const start = new Date(`${form.day}T${form.time}`)
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    const ok = await tools.log(p, { type: 'Meeting', what: form.title, note: form.note, date: start.toISOString(), ...(form.move && { stage: 'Appointment' }) })
    setBusy(false)
    if (ok) setSaved(true)
    else onClose()
  }
  if (saved) return (
    <Modal open onClose={onClose} title="Meeting saved">
      <p>{form.title}, {start.toLocaleString([], { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.</p>
      <p className="muted">HQ reminds you in the bell that day. Add it to Google Calendar to get reminders on your phone.{p.email ? ` Google asks you before it invites ${p.email}.` : ''}</p>
      <div className="row"><a className="btn" href={calendarLink({ title: form.title, start, minutes: Number(form.minutes), note: form.note, email: p.email })} target="_blank" rel="noreferrer">Add to Google Calendar</a><button className="btn ghost" onClick={onClose}>Done</button></div>
    </Modal>
  )
  return (
    <Modal open onClose={onClose} title={`Meet with ${p.company}`}>
      <form className="form" onSubmit={save}>
        <label>What it's about<input required maxLength="150" value={form.title} onChange={set('title')} /></label>
        <div className="pair">
          <label>Day<input type="date" required value={form.day} onChange={set('day')} /></label>
          <label>Time<input type="time" required value={form.time} onChange={set('time')} /></label>
        </div>
        <label>How long<select value={form.minutes} onChange={set('minutes')}><option value="15">15 minutes</option><option value="30">30 minutes</option><option value="60">1 hour</option></select></label>
        <label>Notes<textarea rows="2" maxLength="800" value={form.note} onChange={set('note')} /></label>
        {early && <label className="check"><input type="checkbox" checked={form.move} onChange={(e) => setForm({ ...form, move: e.target.checked })} /> Move them to Appointments on the Partners page</label>}
        <div className="row"><button type="button" className="btn ghost" disabled={busy} onClick={onClose}>Go back</button><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save meeting'}</button></div>
      </form>
    </Modal>
  )
}

export function DeleteBox({ rows, tools, onClose, onDone }) {
  const [busy, setBusy] = useState(false)
  const one = rows.length === 1
  const go = async () => {
    setBusy(true)
    const ok = await tools.remove(rows.map((p) => p.id))
    if (ok && onDone) onDone()
    else onClose()
  }
  return (
    <Modal open onClose={onClose} title={one ? `Delete ${rows[0].company}?` : `Delete ${rows.length} businesses?`}>
      <p>This removes {one ? 'them' : 'all of them'} from HQ and Airtable for good. To keep the history and just hide {one ? 'them' : 'them all'}, archive instead.</p>
      <div className="row">
        <button className="btn ghost" disabled={busy} onClick={onClose}>Go back</button>
        <button className="btn ghost" disabled={busy} onClick={async () => { setBusy(true); await tools.archive(rows.map((p) => p.id), true); onClose() }}>Archive instead</button>
        <button className="btn" disabled={busy} onClick={go}>{busy ? 'Working…' : 'Delete for good'}</button>
      </div>
    </Modal>
  )
}
