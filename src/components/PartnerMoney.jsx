import { useState } from 'react'
import { Link } from 'react-router-dom'
import InvoiceBox from './InvoiceBox'
import { Badge, Modal, money } from './ui'
import { Toast } from './PartnerTools'
import { useData } from '../lib/data'
import { useBilling } from '../lib/billingStore'
import { TYPES, cash, sum } from '../lib/billing'
import { crms, sentTo, waitingOn } from '../data/billing'

const Money = ({ label, value, onChange, unit = '$', after }) => <label>{label}<span className="unit">{!after && <i>{unit}</i>}<input type="number" min="0" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} />{after && <i>{after}</i>}</span></label>
const HELP = { call: 'They pay for each real call you send.', commission: 'They pay a share of each job they finish.', flat: 'They pay the same amount every month.', mix: 'A smaller flat fee, plus a share or a price per call. Leave a box empty to skip it.' }

export function BillingTab({ p }) {
  const { deals, setDeal, open, invoices } = useBilling()
  const [box, setBox] = useState(false)
  const [msg, setMsg] = useState('')
  const deal = deals[p.id] || { type: '', due: 7 }
  const set = (part) => setDeal(p.id, { seconds: 60, repeat: 30, base: 'price', ...deal, ...part })
  const has = (t) => deal.type === t || deal.type === 'mix'
  const lines = open(p.id).filter((l) => l.amount)
  const mine = invoices.filter((i) => i.partnerId === p.id)
  return (
    <div className="split">
      <div className="card form">
        <h3>How they pay you</h3>
        <div className="chips">{Object.entries(TYPES).map(([k, n]) => <button key={k} className={'chip' + (deal.type === k ? ' on' : '')} aria-pressed={deal.type === k} onClick={() => set({ type: k })}>{n}</button>)}</div>
        <p className="muted">{HELP[deal.type] || 'Pick one to start billing them.'}</p>
        {has('flat') && <Money label="Flat fee a month" value={deal.flat} onChange={(flat) => set({ flat })} />}
        {has('call') && <>
          <Money label="Price for each call" value={deal.fee} onChange={(fee) => set({ fee })} />
          <div className="pair"><Money label="Only count calls longer than" value={deal.seconds} after="seconds" onChange={(seconds) => set({ seconds })} /><Money label="Same customer is free for" value={deal.repeat} after="days" onChange={(repeat) => set({ repeat })} /></div>
        </>}
        {has('commission') && <>
          <div className="pair"><Money label="Your share" value={deal.pct} after="%" onChange={(pct) => set({ pct })} />
            <label>Taken from<select value={deal.base} onChange={(e) => set({ base: e.target.value, margin: deal.margin || 40 })}><option value="price">The full job price</option><option value="profit">Their profit</option></select></label></div>
          {deal.base === 'profit' && <><Money label="Profit you agreed to assume" value={deal.margin} after="%" onChange={(margin) => set({ margin })} /><p className="tipline">You can't see their real costs, so agree on one percentage up front.</p></>}
        </>}
        {deal.type && <label>They have<select value={deal.due} onChange={(e) => set({ due: Number(e.target.value) })}><option value="0">to pay the same day</option><option value="7">7 days to pay</option><option value="14">14 days to pay</option><option value="30">30 days to pay</option></select></label>}
      </div>
      <div className="card form">
        <h3>Ready to bill</h3>
        <div className="kpi"><b>{money(sum(lines))}</b><span>{lines.length ? `${lines.length} ${lines.length === 1 ? 'item' : 'items'} not billed yet` : 'Nothing waiting'}</span></div>
        <button className="btn" disabled={!lines.length} onClick={() => setBox(true)}>Check and send invoice</button>
        <h4 className="sect">Invoices</h4>
        {!mine.length && <p className="muted">None yet.</p>}
        {mine.map((i) => <div key={i.id} className="rowline"><div>{i.what}<small>{i.id}, due {i.due}</small></div><span>{cash(i.amount)} <Badge tone={{ Paid: 'green', Overdue: 'red', Sent: 'gold' }[i.status]}>{i.status}</Badge></span></div>)}
        <Link className="link" to="/billing">All billing</Link>
      </div>
      {box && <InvoiceBox p={p} onClose={() => setBox(false)} onDone={(m) => { setBox(false); setMsg(m) }} />}
      <Toast msg={msg} onClose={() => setMsg('')} />
    </div>
  )
}

const Picker = ({ p }) => {
  const { crm, setCrm } = useBilling()
  return <label>What do they track jobs in?<select value={crm[p.id]?.name || ''} onChange={(e) => setCrm(p.id, { name: e.target.value, on: false })}><option value="">Not asked yet</option>{Object.keys(crms).map((c) => <option key={c}>{c}</option>)}</select></label>
}

// On a lead there is only the question. Connecting waits until there is a deal.
export const LeadCrm = ({ p }) => <div className="card form"><h3>Their CRM</h3><Picker p={p} /><p className="muted">Ask on the first call. You can connect it once they become a partner.</p></div>

function CheckIn({ p, onClose }) {
  const [said, setSaid] = useState({ w1: 'won' })
  return (
    <Modal open onClose={onClose} title="What they see on their phone">
      <div className="paper">
        <h3>Hi {p.company}, how did these go?</h3>
        {waitingOn.map((w) => <div key={w.id} className="checkrow"><b>{w.name}</b><small>{w.what}</small>
          <div className="chips">{[['won', 'Got the job'], ['open', 'Still talking'], ['lost', "Didn't get it"]].map(([k, n]) => <button key={k} className={'papchip' + (said[w.id] === k ? ' on' : '')} onClick={() => setSaid({ ...said, [w.id]: k })}>{n}</button>)}</div>
          {said[w.id] === 'won' && <label>Job total<input type="number" defaultValue={w.id === 'w1' ? 1850 : ''} placeholder="$" /></label>}</div>)}
        <button className="paybtn" onClick={onClose}>Send my answers</button>
      </div>
      <p className="muted">One private link per partner. No login, no app. The answers land in HQ, and you check them before billing.</p>
    </Modal>
  )
}

export function JobsTab({ p }) {
  const { jobs } = useData()
  const { crm, setCrm, open } = useBilling()
  const waiting = open(p.id).map((l) => l.id)
  const [box, setBox] = useState('')
  const [msg, setMsg] = useState('')
  const mine = crm[p.id] || {}
  const info = crms[mine.name]
  const stats = sentTo[p.id]
  const rows = jobs.filter((j) => j.partnerId === p.id)
  const connected = mine.on
  return (
    <>
      <div className="split">
        <div className="card form">
          <div className="rowline"><h3>Their CRM</h3><Badge tone={connected ? 'green' : 'gray'}>{connected ? 'Connected' : 'Not connected'}</Badge></div>
          <Picker p={p} />
          {connected && <><p className="muted">Checked today at 8:00 AM. HQ only reads. It never changes anything in their {mine.name}.</p><div><button className="btn ghost" onClick={() => setCrm(p.id, { ...mine, on: false })}>Disconnect</button></div></>}
          {!connected && info && info.how !== 'ask' && <><ol className="steps">{info.steps.map((s) => <li key={s}>{s}</li>)}</ol>
            {info.how === 'key' && <label>Key<input type="password" placeholder="Paste it here" autoComplete="off" /></label>}
            <div><button className="btn" onClick={() => { setCrm(p.id, { ...mine, on: true }); setMsg(`${mine.name} connected. Sample only.`) }}>{info.how === 'sign' ? 'Copy the link for them' : 'Connect'}</button></div></>}
          {!connected && info?.how === 'ask' && <><p>{info.note}</p><div><button className="btn" onClick={() => setBox('check')}>See the job check-in</button></div></>}
        </div>
        <div className="card">
          <h3>What HQ reads</h3>
          <div className="kv"><span>Job stage</span><b>Yes</b><span>Booked and finished dates</span><b>Yes</b><span>Invoice total</span><b>Yes</b><span>Customer phone number</span><b>Only to match your leads</b><span>Their other customers</span><b>Never saved</b></div>
          <p className="muted">A job counts as yours when its phone number matches someone who called your number or filled in your form.</p>
        </div>
      </div>
      {stats && connected && (
        <div className="split moneygap">
          <div className="card">
            <h3>What happened to your leads</h3>
            {stats.funnel.map(([n, v]) => <div key={n} className="bar funnel"><span>{n}</span><div><i style={{ width: `${(v / stats.funnel[0][1]) * 100}%` }} /></div><b>{v}</b></div>)}
          </div>
          <div className="card">
            <h3>How they're doing</h3>
            <div className="kv"><span>Leads they turn into jobs</span><b>{Math.round((stats.funnel[3][1] / stats.funnel[0][1]) * 100)}%</b><span>Average finished job</span><b>{money(stats.average)}</b><span>Leads with no result yet</span><b className="goldtxt">{stats.silent}</b></div>
            <p className="tipline">Your course notes say a partner should close about 30%.</p>
          </div>
        </div>
      )}
      {!!rows.length && connected && (
        <div className="card tablecard moneygap"><table><thead><tr><th>Job from your leads</th><th>Date</th><th>Total</th><th>Stage</th><th>Billing</th></tr></thead>
          <tbody>{rows.map((j) => <tr key={j.id}><td>{j.desc}</td><td>{j.date}</td><td>{money(j.total)}</td><td>{j.status}</td><td><Badge tone={j.paid ? 'green' : j.status === 'Done' ? 'gold' : 'gray'}>{j.paid ? 'Paid' : j.status !== 'Done' ? 'Not yet' : waiting.includes(j.id) ? 'Ready to bill' : 'Invoiced'}</Badge></td></tr>)}</tbody></table></div>
      )}
      {box === 'check' && <CheckIn p={p} onClose={() => setBox('')} />}
      <Toast msg={msg} onClose={() => setMsg('')} />
    </>
  )
}
