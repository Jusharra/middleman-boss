import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Mail, Phone, Plus } from 'lucide-react'
import { useData } from '../lib/data'
import { gmailLink, mailLink, pitch, running, toPitch, waiting } from '../lib/outreach'
import { digits } from '../lib/phone'
import { local } from '../lib/store'
import Inbox from '../components/Inbox'
import { Badge, Modal, PageHead } from '../components/ui'

const when = (d) => new Date(d).toLocaleDateString([], { month: 'short', day: 'numeric' })

function Pitch({ item, from }) {
  const { change, live } = useData()
  const { t, p } = item
  const [mail, setMail] = useState(null)
  const [contact, setContact] = useState({ partnerEmail: p.email || '', partnerPhone: p.phone || '' })
  const [fix, setFix] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const draft = mail || pitch(item, from)

  const run = async (patch, body) => {
    setBusy(true)
    setErr('')
    try {
      await change(patch, body)
      return true
    } catch (e) {
      setErr(`Not saved. ${e.message}.`)
    } finally {
      setBusy(false)
    }
  }
  const partner = (part) => (d) => ({ partners: d.partners.map((x) => (x.id === p.id ? { ...x, ...part } : x)) })
  const done = (type) => run(partner({ stage: 'Pitched' }), { action: 'logOutreach', partnerId: p.id, territoryId: t.id, type, subject: draft.subject })
  const save = async (e) => {
    e.preventDefault()
    if (await run(partner({ email: contact.partnerEmail, phone: contact.partnerPhone }), { action: 'savePartnerContact', id: p.id, ...contact })) setFix(false)
  }

  return (
    <div className="card form pitch">
      <div className="rowline"><div><h3>{p.company}</h3><small>{t.name}. Got {t.sent} of {t.given} free leads.</small></div><Badge tone="red">Free leads used up</Badge></div>
      {p.email && !fix && <>
        <p className="muted">To: {p.contact ? `${p.contact}, ` : ''}{p.email} <button type="button" className="textlink" onClick={() => setFix(true)}>Change</button></p>
        <label>Subject<input value={draft.subject} onChange={(e) => setMail({ ...draft, subject: e.target.value })} /></label>
        <label>Email<textarea rows="13" value={draft.body} onChange={(e) => setMail({ ...draft, body: e.target.value })} /></label>
        <div className="row">
          <a className="btn" href={gmailLink(p.email, draft)} target="_blank" rel="noreferrer"><Mail size={15} /> Open in Gmail</a>
          <a className="btn ghost" href={mailLink(p.email, draft)}>Other email app</a>
        </div>
      </>}
      {(!p.email || fix) && (
        <form className="form" onSubmit={save}>
          {!p.email && <p className="tipline">There's no email for this partner. {p.phone ? 'Give them a call, or add an email to write to them.' : 'Add an email or phone number so you can reach them.'}</p>}
          <div className="pair">
            <label>Email<input type="email" value={contact.partnerEmail} onChange={(e) => setContact({ ...contact, partnerEmail: e.target.value })} /></label>
            <label>Phone<input type="tel" value={contact.partnerPhone} onChange={(e) => setContact({ ...contact, partnerPhone: e.target.value })} /></label>
          </div>
          <div className="row"><button className="btn ghost" disabled={busy}>Save contact</button></div>
        </form>
      )}
      <div className="row after">
        {p.phone && <a className="btn ghost" href={`tel:+1${digits(p.phone)}`}><Phone size={15} /> Call {p.phone}</a>}
        <span className="grow" />
        {p.email && <button type="button" className="btn ghost" disabled={busy} onClick={() => done('Email')}>I sent it</button>}
        <button type="button" className="btn ghost" disabled={busy} onClick={() => done('Call')}>I called them</button>
      </div>
      {err && <div className="err">{err}</div>}
      {!live && <p className="muted">Sample partner, so nothing is saved.</p>}
    </div>
  )
}

const BLANK = { number: '', territoryId: '', territoryName: '', partnerId: '', company: '', contact: '', partnerEmail: '', partnerPhone: '', free: '3' }

function StartTrial({ onClose, onDone }) {
  const { numbers, territories, partners, change, live } = useData()
  const [form, setForm] = useState(BLANK)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const free = territories.filter((t) => !t.stage.startsWith('Live'))
  const choosePartner = (e) => {
    const p = partners.find((x) => x.id === e.target.value)
    setForm({ ...form, partnerId: e.target.value, contact: p?.contact || '', partnerEmail: p?.email || '', partnerPhone: p?.phone || '' })
  }
  const start = async (e) => {
    e.preventDefault()
    if (!live) return setErr('This is sample data, so a trial can\'t be started.')
    setBusy(true)
    setErr('')
    try {
      await change(() => ({}), { action: 'startTrial', ...form })
      onDone(form.number)
    } catch (x) {
      setErr(`${x.message}.`)
      setBusy(false)
    }
  }

  return (
    <form className="form" onSubmit={start}>
      <label>Phone number
        <select required value={form.number} onChange={set('number')}><option value="">Pick a number</option>{numbers.filter((n) => n.status !== 'Retired').map((n) => <option key={n.id} value={n.number}>{[n.number, n.site].filter(Boolean).join(', ')}</option>)}</select>
      </label>
      <label>Service and city
        <select value={form.territoryId} onChange={set('territoryId')}><option value="">Type a new one</option>{free.map((t) => <option key={t.id} value={t.id}>{t.name || [t.niche, t.city].join(' - ')}</option>)}</select>
      </label>
      {!form.territoryId && <input required aria-label="New service and city" placeholder="Roadside Assistance - Fresno, CA" maxLength="100" value={form.territoryName} onChange={set('territoryName')} />}
      <label>Partner
        <select value={form.partnerId} onChange={choosePartner}><option value="">New partner</option>{partners.map((p) => <option key={p.id} value={p.id}>{p.company}</option>)}</select>
      </label>
      {!form.partnerId && <input required aria-label="Company name" placeholder="Company name" maxLength="100" value={form.company} onChange={set('company')} />}
      <div className="pair">
        <label>Contact name<input value={form.contact} onChange={set('contact')} /></label>
        <label>Free leads<input type="number" min="1" max="50" required value={form.free} onChange={set('free')} /></label>
        <label>Email<input type="email" value={form.partnerEmail} onChange={set('partnerEmail')} /></label>
        <label>Phone<input type="tel" value={form.partnerPhone} onChange={set('partnerPhone')} /></label>
      </div>
      <p className="muted">Every answered call to this number counts as one free lead, starting now. This doesn't change where calls ring.</p>
      {err && <div className="err">{err}</div>}
      <div className="row"><button type="button" className="btn ghost" disabled={busy} onClick={onClose}>Go back</button><button className="btn" disabled={busy}>{busy ? 'Starting…' : 'Start free trial'}</button></div>
    </form>
  )
}

export default function Outreach() {
  const data = useData()
  const [open, setOpen] = useState(false)
  const [started, setStarted] = useState('')
  const [from, setFrom] = useState(local.get('sign-as') || '')
  const ready = toPitch(data)
  const active = running(data)
  const sent = waiting(data)

  return (
    <>
      <PageHead title="Outreach" sub="Partner emails, free trials and offers">
        <button className="btn add" onClick={() => setOpen(true)}><Plus size={16} /> Start a free trial</button>
      </PageHead>
      {started && <div className="okay bought" role="status"><span>The free trial is on. Make sure {started} forwards to your partner.</span><Link className="btn" to={`/numbers/${digits(started)}?tab=Voice+Settings`}>Check forwarding</Link></div>}

      <Inbox />

      <div className="rowline gap"><h2>Free leads used up</h2>{!!ready.length && <label className="signas">Sign emails as <input value={from} placeholder="Your name" maxLength="60" onChange={(e) => { setFrom(e.target.value); local.set('sign-as', e.target.value) }} /></label>}</div>
      {!ready.length && <div className="card muted">Nobody to pitch right now. When a partner uses up their free leads, their email shows up here for you to check and send.</div>}
      <div className="pitches">{ready.map((x) => <Pitch key={x.t.id} item={x} from={from} />)}</div>

      <h2 className="gap">Free trials running</h2>
      {!active.length ? <div className="card muted">No trials running. Start one when you give a partner their first free leads.</div> : (
        <div className="grid3">{active.map(({ t, p }) => (
          <div key={t.id} className="card"><h3>{p?.company || t.partner}</h3><p className="muted">{t.name}</p><progress max={t.given} value={t.sent} aria-label="Free leads used" /><p>{t.sent} of {t.given} free leads sent</p></div>
        ))}</div>
      )}

      {!!sent.length && <>
        <h2 className="gap">Waiting for an answer</h2>
        <div className="card">{sent.map(({ t, p }) => {
          const last = data.outreach.find((o) => o.partnerId === p.id)
          return <div key={t.id} className="rowline"><div><b>{p.company}</b><small>{t.name}{last ? `. ${last.type === 'Email' ? 'Emailed' : 'Called'} ${when(last.date)}` : ''}</small></div><Badge tone="gold">{p.stage}</Badge></div>
        })}</div>
      </>}

      <Modal open={open} onClose={() => setOpen(false)} title="Start a free trial">
        <StartTrial onClose={() => setOpen(false)} onDone={(n) => { setOpen(false); setStarted(n) }} />
      </Modal>
    </>
  )
}
