import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ExternalLink, Pencil, Plus, RotateCcw, Save, Send, Trash2 } from 'lucide-react'
import { useData } from '../lib/data'
import { COLORS, EMAIL_STATUSES, PROVIDERS, TAB_NAMES, byStatus, emailTone, noAddress } from '../lib/inbox'
import { Badge, Modal, Tabs } from './ui'

const when = (d) => new Date(d).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const Tag = ({ i }) => <span className="mailtag"><i style={{ background: i.color }} />{i.service}</span>

export function EmailCard({ e, showPartner = true }) {
  const { partners, inboxes, change } = useData()
  const inbox = inboxes.find((i) => i.id === e.inboxId)
  const [text, setText] = useState(e.reply)
  const [asking, setAsking] = useState(false)
  const [note, setNote] = useState('')
  const set = (part) => change((d) => ({ emails: d.emails.map((x) => (x.id === e.id ? { ...x, ...part } : x)) }))
  const done = e.status === 'Done'
  const link = (ev) => {
    const p = partners.find((x) => x.id === ev.target.value)
    if (p) set({ partnerId: p.id, partner: p.company })
  }

  return (
    <div className="card form pitch email" style={{ borderLeft: `3px solid ${inbox.color}` }}>
      <div className="rowline">
        <div>
          <h3>{showPartner ? (e.partnerId ? <Link to={`/partners/${e.partnerId}`}>{e.partner}</Link> : e.name) : e.subject}</h3>
          <small>{[showPartner && e.subject, e.email, when(e.date)].filter(Boolean).join(' · ')}</small>
        </div>
        <div className="tags"><Tag i={inbox} /><Badge tone={emailTone[e.status]}>{TAB_NAMES[e.status]}</Badge></div>
      </div>
      <p className="notes">{e.summary}</p>
      {e.next && !done && <p className="tipline">Next: {e.next}</p>}
      {!e.partnerId && !done && <label>Who is this?<select value="" onChange={link}><option value="">Link to a lead or partner</option>{partners.map((p) => <option key={p.id} value={p.id}>{p.company}</option>)}</select></label>}
      {e.reply && !done && <label>Suggested reply, from {inbox.mailbox}<textarea rows="11" value={text} onChange={(x) => { setText(x.target.value); setNote('') }} /></label>}
      <div className="row after">
        {e.reply && !done && !asking && <>
          <button type="button" className="btn" onClick={() => setAsking(true)}><Send size={15} /> Send</button>
          <button type="button" className="btn ghost" onClick={() => setNote(`In the real version this is saved in the Drafts folder of ${inbox.mailbox}.`)}><Save size={15} /> Save as draft</button>
        </>}
        {asking && <>
          <span>Send this to {e.email} from <b>{inbox.mailbox}</b>?</span>
          <button type="button" className="btn" onClick={() => { setAsking(false); set({ status: 'Waiting', reply: '', next: '', summary: 'You just replied. Waiting to hear back.', date: new Date().toISOString() }) }}>Yes, send it</button>
          <button type="button" className="btn ghost" onClick={() => setAsking(false)}>Go back</button>
        </>}
        <span className="grow" />
        {!asking && <button type="button" className="btn ghost" onClick={() => set({ status: done ? 'Needs Reply' : 'Done' })}>{done ? <><RotateCcw size={15} /> Bring back</> : <><Check size={15} /> Done</>}</button>}
      </div>
      {note && <p className="muted">{note}</p>}
    </div>
  )
}

const BLANK = { provider: 'Gmail', mailbox: '', service: '', sign: '', offer: '' }

function InboxForm({ inbox, onClose }) {
  const { niches, inboxes, change } = useData()
  const [form, setForm] = useState(inbox || BLANK)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const how = PROVIDERS[form.provider]
  const save = (e) => {
    e.preventDefault()
    change((d) => ({
      inboxes: inbox ? d.inboxes.map((i) => (i.id === inbox.id ? { ...i, ...form } : i))
        : [...d.inboxes, { ...form, id: `i${Date.now()}`, on: true, checked: '', summary: 'Connected. The first check is on its way.', color: COLORS[inboxes.length % COLORS.length] }],
    }))
    onClose()
  }
  return (
    <form className="form" onSubmit={save}>
      {!inbox && <>
        <div className="chips">{Object.keys(PROVIDERS).map((p) => <button type="button" key={p} aria-pressed={form.provider === p} className={'chip' + (form.provider === p ? ' on' : '')} onClick={() => setForm({ ...form, provider: p })}>{p === 'Hostinger' ? 'My domain (Hostinger)' : p}</button>)}</div>
        <label>Email address<input required type="email" placeholder={how.hint} value={form.mailbox} onChange={set('mailbox')} /></label>
        <div className="msg"><b>Get the password</b><ol className="steps">{how.steps.map((s) => <li key={s}>{s}</li>)}</ol><a className="link" href={how.where} target="_blank" rel="noreferrer">Open that page <ExternalLink size={13} /></a></div>
        <label>{how.secret}<input disabled placeholder="Turned off in this preview" /></label>
      </>}
      <label>What is this inbox for?<input required list="mail-services" placeholder="Roadside Assistance" value={form.service} onChange={set('service')} /></label>
      <datalist id="mail-services">{niches.map((n) => <option key={n.id} value={n.name} />)}</datalist>
      <label>Sign emails as<input placeholder="Your name, business name" value={form.sign} onChange={set('sign')} /></label>
      <label>How should outreach sound for this service?<textarea rows="4" placeholder="What you offer them, what matters in this industry, anything to never say" value={form.offer} onChange={set('offer')} /></label>
      <div className="row">
        <button type="button" className="btn ghost" onClick={onClose}>Go back</button><button className="btn">{inbox ? 'Save' : 'Connect inbox'}</button>
        {inbox && <><span className="grow" /><button type="button" className="btn ghost" onClick={() => { change((d) => ({ inboxes: d.inboxes.filter((i) => i.id !== inbox.id), emails: d.emails.filter((e) => e.inboxId !== inbox.id) })); onClose() }}><Trash2 size={15} /> Remove</button></>}
      </div>
    </form>
  )
}

export default function Inbox() {
  const { emails, inboxes, partners } = useData()
  const [tab, setTab] = useState('')
  const [only, setOnly] = useState('')
  const [form, setForm] = useState(null)
  const chosen = inboxes.find((i) => i.id === only)
  const groups = byStatus(emails.filter((e) => !chosen || e.inboxId === chosen.id))
  const shown = tab || EMAIL_STATUSES.find((s) => groups[s].length) || 'Needs Reply'
  const missing = noAddress(partners)
  const waiting = (id) => emails.filter((e) => e.status === 'Needs Reply' && (!id || e.inboxId === id)).length
  const Pick = ({ id, color, title, sub }) => (
    <button type="button" className={'mailbox' + (only === id ? ' on' : '')} aria-pressed={only === id} onClick={() => { setOnly(id); setTab('') }}>
      <i style={{ background: color }} /><span><b>{title}</b><small>{sub}</small></span>{!!waiting(id) && <em>{waiting(id)}</em>}
    </button>
  )

  return (
    <section className="inbox">
      <div className="rowline"><h2>Partner email</h2><button type="button" className="btn add" onClick={() => setForm({})}><Plus size={16} /> Add an inbox</button></div>
      <div className="mail">
        <nav className="mailboxes" aria-label="Your inboxes">
          <Pick id="" color="#fff" title="All inboxes" sub={`${inboxes.length} connected`} />
          {inboxes.map((i) => <Pick key={i.id} id={i.id} color={i.color} title={i.service} sub={i.mailbox} />)}
        </nav>
        <div className="mailmain">
          <div className="card">
            <div className="rowline"><h3>{chosen ? chosen.service : 'Summary'}</h3>{chosen && <button type="button" className="textlink" onClick={() => setForm(chosen)}><Pencil size={13} /> Edit this inbox</button>}</div>
            {(chosen ? [chosen] : inboxes).map((i) => <p key={i.id} className="notes">{!chosen && <Tag i={i} />}{i.summary}</p>)}
            {chosen?.checked && <small className="muted">Checked {when(chosen.checked)}</small>}
            {!chosen && !!missing.length && <p className="tipline">{missing.length} businesses have no email address saved, so their messages can't be matched yet.</p>}
          </div>
          <Tabs value={shown} onChange={setTab} options={EMAIL_STATUSES.map((s) => [s, `${TAB_NAMES[s]} (${groups[s].length})`])} />
          <div className="pitches">{groups[shown].map((e) => <EmailCard key={e.id + e.status} e={e} />)}</div>
          {!groups[shown].length && <div className="card muted">Nothing here right now.</div>}
        </div>
      </div>
      <Modal open={Boolean(form)} onClose={() => setForm(null)} title={form?.id ? form.mailbox : 'Add an inbox'}>{form && <InboxForm inbox={form.id ? form : null} onClose={() => setForm(null)} />}</Modal>
    </section>
  )
}
