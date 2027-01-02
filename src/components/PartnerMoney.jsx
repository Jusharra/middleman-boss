import { useState } from 'react'
import { Link } from 'react-router-dom'
import InvoiceBox from './InvoiceBox'
import { InvoiceActions, InvoiceBadge, dueText } from './InvoiceTools'
import { Modal, money } from './ui'
import { Toast } from './PartnerTools'
import { useData } from '../lib/data'
import { DUE_DAYS, NEW_DEAL, TYPES, cash, has, shareOfPrice, sum } from '../lib/billing'
import { today, useBilling } from '../lib/useBilling'

const Num = ({ label, value, onChange, unit = '$', after, max = 100000, step = 'any' }) => <label>{label}<span className="unit">{!after && <i>{unit}</i>}<input type="number" min="0" max={max} step={step} value={value || value === 0 ? value : ''} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} />{after && <i>{after}</i>}</span></label>
const HELP = { call: 'They pay for each real call you send.', commission: 'They pay a share of each job they finish.', flat: 'They pay the same amount every month.', mix: 'Two or three of these together. Leave a box at 0 to skip it.' }

function Deal({ p, onMsg }) {
  const { change } = useData()
  const [deal, setDeal] = useState(() => ({ ...NEW_DEAL, start: today(), ...p.deal }))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (part) => setDeal({ ...deal, ...part })
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      await change((d) => ({ partners: d.partners.map((x) => (x.id === p.id ? { ...x, deal, commissionPct: has(deal, 'commission') ? deal.pct : 0 } : x)) }), { action: 'saveDeal', id: p.id, deal })
      onMsg('Deal saved.')
    } catch (x) {
      setErr(`Not saved. ${x.message}.`)
    }
    setBusy(false)
  }
  return (
    <form className="card form" onSubmit={save}>
      <h3>How they pay you</h3>
      <div className="chips">{Object.entries(TYPES).map(([k, n]) => <button type="button" key={k} className={'chip' + (deal.type === k ? ' on' : '')} aria-pressed={deal.type === k} onClick={() => set({ type: k })}>{n}</button>)}</div>
      <p className="muted">{HELP[deal.type] || 'Pick one to start billing them.'}</p>
      {has(deal, 'flat') && <Num label="Flat fee a month" value={deal.flat} onChange={(flat) => set({ flat })} />}
      {has(deal, 'call') && <>
        <Num label="Price for each call" max={10000} value={deal.fee} onChange={(fee) => set({ fee })} />
        <div className="pair"><Num label="Only count calls of at least" max={3600} step="1" value={deal.seconds} after="seconds" onChange={(seconds) => set({ seconds })} /><Num label="Same caller is free for" max={365} step="1" value={deal.repeat} after="days" onChange={(repeat) => set({ repeat })} /></div>
      </>}
      {has(deal, 'commission') && <>
        <div className="pair"><Num label="Your share" max={100} value={deal.pct} after="%" onChange={(pct) => set({ pct })} />
          <label>Taken from<select value={deal.base} onChange={(e) => set({ base: e.target.value })}><option value="price">The full job price</option><option value="profit">Their profit</option></select></label></div>
        {deal.base === 'profit' && <><Num label="Profit you agreed to assume" max={100} value={deal.margin} after="%" onChange={(margin) => set({ margin })} /><p className="tipline">You can't see their real costs, so agree on one percentage up front.{deal.pct > 0 && deal.margin > 0 && ` This comes to ${Math.round(shareOfPrice(deal) * 100) / 100}% of the job price.`}</p></>}
      </>}
      {deal.type && <>
        <div className="pair">
          <label>Billing starts<input required type="date" value={deal.start} onChange={(e) => set({ start: e.target.value })} /></label>
          <label>They have<select value={deal.due} onChange={(e) => set({ due: Number(e.target.value) })}>{Object.entries(DUE_DAYS).map(([d, n]) => <option key={d} value={d}>{n}</option>)}</select></label>
        </div>
        <p className="muted">Nothing before that day is billed, so free trial calls stay free.</p>
        {err && <div className="err" role="alert">{err}</div>}
        <div><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save the deal'}</button></div>
      </>}
    </form>
  )
}

export function JobBox({ p, onClose, onDone }) {
  const { change, clients, jobs, invoices } = useData()
  const taken = new Set([...jobs.filter((j) => j.paid || (j.partnerId && j.partnerId !== p.id)).map((j) => j.id), ...invoices.filter((i) => i.status !== 'Cancelled').flatMap((i) => i.items)])
  const known = clients.flatMap((c) => c.jobs.map((j) => ({ ...j, name: c.name }))).filter((j) => !taken.has(j.id)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 100)
  const [form, setForm] = useState({ jobId: '', name: '', what: '', total: '', date: today() })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const pick = (e) => {
    const j = known.find((x) => x.id === e.target.value)
    setForm({ ...form, jobId: j?.id || '', name: j?.name || '', what: j?.service || '', total: j?.value || '' })
  }
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      const job = { id: form.jobId || crypto.randomUUID(), partnerId: p.id, date: form.date, desc: form.what, total: Number(form.total), status: 'Done', pct: 0, paid: false }
      await change((d) => ({ jobs: [job, ...d.jobs.filter((j) => j.id !== job.id)] }), { action: 'addJob', partnerId: p.id, ...form, total: Number(form.total) })
      onDone('Job saved. Your share is ready to bill.')
    } catch (x) {
      setErr(`Not saved. ${x.message}.`)
      setBusy(false)
    }
  }
  return (
    <Modal open onClose={() => !busy && onClose()} title="Add a finished job">
      <form className="form" onSubmit={save}>
        {!!known.length && <label>Customer<select value={form.jobId} onChange={pick}><option value="">Someone not in HQ yet</option>{known.map((j) => <option key={j.id} value={j.id}>{[j.name, j.service, j.date].filter(Boolean).join(', ')}</option>)}</select></label>}
        {!form.jobId && <label>Customer name<input required maxLength="100" value={form.name} onChange={set('name')} /></label>}
        <label>What was the job?<input required maxLength="100" value={form.what} onChange={set('what')} /></label>
        <div className="pair"><label>What the customer paid<span className="unit"><i>$</i><input required type="number" min="1" max="1000000" step="0.01" value={form.total} onChange={set('total')} /></span></label>
          <label>Finished on<input required type="date" value={form.date} onChange={set('date')} /></label></div>
        {form.date < p.deal.start && <p className="tipline">That is before billing starts, so it won't be billed.</p>}
        {err && <div className="err" role="alert">{err}</div>}
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save job'}</button>
      </form>
    </Modal>
  )
}

export function BillingTab({ p }) {
  const { open, invoices } = useBilling()
  const [box, setBox] = useState('')
  const [msg, setMsg] = useState('')
  const lines = open(p).filter((l) => !l.why)
  const mine = invoices.filter((i) => i.partnerId === p.id)
  const done = (m) => { setBox(''); setMsg(m) }
  return (
    <div className="split">
      <Deal key={p.id} p={p} onMsg={setMsg} />
      <div className="card form">
        <h3>Ready to bill</h3>
        <div className="kpi"><b>{money(sum(lines))}</b><span>{lines.length ? `${lines.length} ${lines.length === 1 ? 'item' : 'items'} not billed yet` : 'Nothing waiting'}</span></div>
        <div className="row"><button className="btn" disabled={!lines.length} onClick={() => setBox('send')}>Check and send invoice</button>{has(p.deal, 'commission') && <button className="btn ghost" onClick={() => setBox('job')}>Add a finished job</button>}</div>
        <h4 className="sect">Invoices</h4>
        {!mine.length && <p className="muted">None yet.</p>}
        {mine.map((i) => <div key={i.id} className="rowline"><div>{cash(i.amount)} <InvoiceBadge i={i} /><small>{[i.number, dueText(i)].filter(Boolean).join(', ')}</small></div><InvoiceActions i={i} onMsg={setMsg} /></div>)}
        <Link className="link" to="/billing">All billing</Link>
      </div>
      {box === 'send' && <InvoiceBox p={p} onClose={() => setBox('')} onDone={done} />}
      {box === 'job' && <JobBox p={p} onClose={() => setBox('')} onDone={done} />}
      <Toast msg={msg} onClose={() => setMsg('')} />
    </div>
  )
}
