import { useCallback, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Trash2 } from 'lucide-react'
import { useData } from '../lib/data'
import { digits } from '../lib/phone'
import { change as phoneChange, read } from '../lib/callfire'
import { Badge, Modal } from '../components/ui'
import CallTable from '../components/CallTable'
import PhoneNote from '../components/PhoneNote'
import VoiceSettings from '../components/VoiceSettings'
import { forwards, standing } from './Numbers'

const TABS = ['General', 'Voice Settings', 'Call History', 'Webhook', 'Release Number']
const day = (d) => new Date(d).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })

function General({ n }) {
  const { websites, partners, live, change } = useData()
  const [form, setForm] = useState({ siteId: n.siteId || '', partnerId: n.partnerId || '', status: n.status, forwardTo: n.forwardTo, whisper: n.whisper })
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(null)
  const set = (part) => { setForm({ ...form, ...part }); setNote(null) }
  const c = n.callfire

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    const body = { siteId: form.siteId, partnerId: form.partnerId, status: form.status, ...(!c && { forwardTo: form.forwardTo, whisper: form.whisper }) }
    const site = websites.find((w) => w.id === form.siteId)?.name || ''
    const partner = partners.find((p) => p.id === form.partnerId)?.company || ''
    const known = !n.id.startsWith('cf-')
    const status = form.status === 'Retired' ? 'Retired' : !form.partnerId ? 'Available' : form.status.startsWith('Assigned') ? form.status : 'Assigned - Trial'
    try {
      await change((d) => ({ numbers: d.numbers.map((x) => (x.id === n.id ? { ...x, ...body, site, partner, status } : x)) }), { action: 'assignNumber', ...(known ? { id: n.id } : { number: n.number }), ...body })
      setNote({ ok: true, text: live ? 'Saved.' : 'Sample data, so nothing is saved.' })
    } catch (x) {
      setNote({ text: `Not saved. ${x.message}.` })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="split">
      <form className="card form" onSubmit={save}>
        <h3>Who this number is for</h3>
        <label>Website
          <select value={form.siteId} onChange={(e) => set({ siteId: e.target.value })}>
            <option value="">No website</option>
            {websites.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </label>
        <label>Partner
          <select value={form.partnerId} onChange={(e) => set({ partnerId: e.target.value })}>
            <option value="">Not assigned</option>
            {partners.map((p) => <option key={p.id} value={p.id}>{p.company}</option>)}
          </select>
        </label>
        {form.partnerId && <label>Deal
          <select value={form.status.startsWith('Assigned') ? form.status : 'Assigned - Trial'} onChange={(e) => set({ status: e.target.value })}>
            <option value="Assigned - Trial">Free trial</option>
            <option value="Assigned - Paid">Paid</option>
          </select>
        </label>}
        {!c && <>
          <label>Forwards to<input type="tel" value={form.forwardTo} onChange={(e) => set({ forwardTo: e.target.value })} /></label>
          <label>Whisper message<input value={form.whisper} onChange={(e) => set({ whisper: e.target.value })} /></label>
        </>}
        <p className="muted">Calls to this number show up under its website. Choosing a partner here doesn't change where calls ring. That's in Voice Settings.</p>
        {note && <div className={note.ok ? 'okay' : 'err'} role="status">{note.text}</div>}
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      </form>
      <div className="card">
        <h3>In CallFire</h3>
        {c ? (
          <div className="kv">
            <span>Forwards to</span><b>{forwards(n) || 'Not set'}</b>
            <span>City</span><b>{c.city || '—'}</b>
            <span>Setup</span><b>{c.type === 'IVR' ? 'Keypad menu' : c.type ? 'Call forwarding' : 'Not set up'}</b>
            <span>Labels</span><b>{c.labels.join(', ') || 'None'}</b>
            <span>{c.autoRenew ? 'Renews' : 'Ends'}</span><b>{c.renews ? day(c.renews) : '—'}</b>
            <span>Calls</span><b>{n.calls}</b>
          </div>
        ) : <p className="muted">This number isn't in your CallFire account, so its voice settings can't be changed here.</p>}
      </div>
    </div>
  )
}

function Webhook() {
  const [hooks, setHooks] = useState(null)
  const [form, setForm] = useState({ name: '', url: '' })
  const [gone, setGone] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const run = useCallback(async (job) => {
    setBusy(true)
    setErr('')
    try {
      setHooks((await job()).webhooks)
      return true
    } catch (e) {
      setErr(`${e.message}.`)
    } finally {
      setBusy(false)
    }
  }, [])
  useEffect(() => { run(() => read('?webhooks=1')) }, [run])
  const add = async (e) => {
    e.preventDefault()
    if (await run(() => phoneChange('addWebhook', form))) setForm({ name: '', url: '' })
  }

  return (
    <div className="split">
      <form className="card form" onSubmit={add}>
        <h3>Add a webhook</h3>
        <p className="muted">A webhook tells another app each time a call ends. In CallFire a webhook covers every number in the account, not only this one.</p>
        <label>Name<input value={form.name} maxLength="80" placeholder="Call log" onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label>Web address<input value={form.url} required placeholder="https://" onChange={(e) => setForm({ ...form, url: e.target.value })} /></label>
        {err && <div className="err">{err}</div>}
        <button className="btn" disabled={busy}>Add webhook</button>
      </form>
      <div className="card">
        <h3>Webhooks in your account</h3>
        {!hooks && <p className="muted">{busy ? 'Loading…' : 'Not loaded.'}</p>}
        {hooks && !hooks.length && <p className="muted">None yet.</p>}
        {hooks?.map((h) => (
          <div className="rowline" key={h.id}>
            <span className="wrap"><b>{h.name || 'No name'}</b><small>{h.url}</small><small>{h.resource} {h.events.join(', ')}{h.on ? '' : ' (off)'}</small></span>
            <button className="iconbtn" aria-label={`Delete ${h.name || 'webhook'}`} onClick={() => setGone(h)}><Trash2 size={16} /></button>
          </div>
        ))}
      </div>
      <Modal open={!!gone} onClose={() => setGone(null)} title="Delete this webhook?">
        <p className="wrap">{gone?.name || 'No name'}: {gone?.url} will stop hearing about calls to all your numbers.</p>
        <div className="row">
          <button className="btn ghost" onClick={() => setGone(null)}>Keep it</button>
          <button className="btn" disabled={busy} onClick={async () => { await run(() => phoneChange('removeWebhook', { id: gone.id })); setGone(null) }}>Delete</button>
        </div>
      </Modal>
    </div>
  )
}

function Release({ line, onSaved }) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const last = digits(line.number).slice(-4)
  const end = line.renews ? day(line.renews) : 'the end of its billing period'
  const set = async (on) => {
    setBusy(true)
    setErr('')
    try {
      const { line: now, matches } = await phoneChange('setRenew', { number: line.number, on })
      onSaved(now)
      setTyped('')
      if (!matches) setErr('CallFire took the request, but the renewal setting did not change. Check it in CallFire.')
    } catch (e) {
      setErr(`${e.message}.`)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="card form narrow">
      <h3>{line.autoRenew ? 'Release this number' : 'This number is being released'}</h3>
      {line.autoRenew ? <>
        <p>This turns off renewal. The number keeps working until {end}, then CallFire takes it back. After that, calls stop and someone else can get it.</p>
        <label>Type the last 4 digits ({last}) to confirm<input inputMode="numeric" maxLength="4" value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
        <button className="btn" disabled={busy || typed !== last} onClick={() => set(false)}>{busy ? 'Working…' : 'Release number'}</button>
      </> : <>
        <p>It keeps working until {end}. You can still keep it until then.</p>
        <button className="btn" disabled={busy} onClick={() => set(true)}>{busy ? 'Working…' : 'Keep this number'}</button>
      </>}
      {err && <div className="err">{err}</div>}
    </div>
  )
}

export default function NumberPage() {
  const key = digits(useParams().number)
  // A fresh page for each number, so one number's unsaved settings never carry over to another.
  return <OneNumber key={key} id={key} />
}

function OneNumber({ id }) {
  const { numbers, calls, phone, live, loadPhone } = useData()
  const [query, setQuery] = useSearchParams()
  const tab = TABS.find((t) => t === query.get('tab')) || 'General'
  const n = numbers.find((x) => digits(x.number) === id)
  const [line, setLine] = useState(null)
  const [draft, setDraft] = useState(null)
  const [err, setErr] = useState('')
  const inCallfire = Boolean(n?.callfire)

  const load = useCallback(async () => {
    setErr('')
    try {
      const { line: got } = await read(`?number=${id}`)
      setLine(got)
      setDraft(got.voice)
    } catch (e) {
      setErr(`${e.message}.`)
    }
  }, [id])
  useEffect(() => { if (inCallfire) load() }, [inCallfire, load])
  const saved = (now) => { setLine(now); setDraft(now.voice); loadPhone() }

  if (!n) {
    return <>
      <Link to="/numbers" className="back"><ArrowLeft size={18} /> Active Numbers</Link>
      {live && phone.loading ? <PhoneNote /> : <div className="card muted">That number isn't on your list.</div>}
    </>
  }
  const [word, tone] = standing(n)
  const needsLine = !inCallfire
    ? <div className="card muted">{live ? "This number isn't in your CallFire account, so there is nothing to change here." : 'These are sample numbers. Sign in to control your real ones.'}</div>
    : err ? <div className="card"><div className="err">{err}</div><button className="btn" onClick={load}>Try again</button></div>
      : !line ? <p className="muted">Loading from CallFire…</p> : null

  return (
    <>
      <Link to="/numbers" className="back"><ArrowLeft size={18} /> Active Numbers</Link>
      <div className="pagehead numhead">
        <div>
          <h1>{n.number}</h1>
          <div className="stripes"><i /><i /></div>
          <p>{[n.partner || 'No partner', n.site || 'No website', n.city].filter(Boolean).join(' | ')}</p>
        </div>
        <Badge tone={tone}>{word}</Badge>
      </div>
      <nav className="tabs" aria-label="Number settings">
        {TABS.map((t) => <button key={t} aria-current={t === tab ? 'page' : undefined} className={t === tab ? 'on' : ''} onClick={() => setQuery({ tab: t }, { replace: true })}>{t}</button>)}
      </nav>
      {tab === 'General' && <General n={n} />}
      {tab === 'Voice Settings' && (needsLine || <VoiceSettings line={line} draft={draft} setDraft={setDraft} onSaved={saved} />)}
      {tab === 'Call History' && (() => {
        const mine = calls.filter((c) => digits(c.tracking) === id)
        return <><PhoneNote />{mine.length ? <CallTable rows={mine} /> : <div className="card muted">No calls to this number yet.</div>}</>
      })()}
      {tab === 'Webhook' && (needsLine || <Webhook />)}
      {tab === 'Release Number' && (needsLine || <Release line={line} onSaved={saved} />)}
    </>
  )
}
