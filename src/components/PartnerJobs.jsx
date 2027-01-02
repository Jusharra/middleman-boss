import { useState } from 'react'
import { Link } from 'react-router-dom'
import CheckForm from './CheckForm'
import { JobBox } from './PartnerMoney'
import { Toast } from './PartnerTools'
import { Badge, Modal, money } from './ui'
import { useData } from '../lib/data'
import { NEW_DEAL } from '../lib/billing'
import { CRMS, results, waitingOn } from '../lib/jobs'

function useSave(onMsg) {
  const { change } = useData()
  return async (p, part, body, done) => {
    try {
      await change((d) => ({ partners: d.partners.map((x) => (x.id === p.id ? { ...x, ...part } : x)) }), { id: p.id, ...body })
      onMsg(done)
    } catch (e) {
      onMsg(`Not saved. ${e.message}.`)
    }
  }
}

function Picker({ p, onMsg }) {
  const save = useSave(onMsg)
  return <label>What do they track jobs in?<select value={p.crm} onChange={(e) => save(p, { crm: e.target.value }, { action: 'saveCrm', crm: e.target.value }, 'Saved.')}><option value="">Not asked yet</option>{Object.keys(CRMS).map((c) => <option key={c}>{c}</option>)}</select></label>
}

// On a lead there is only the question.
export const LeadCrm = ({ p, tools }) => <div className="card form"><h3>Their CRM</h3><Picker p={p} onMsg={tools.setMsg} /><p className="muted">Ask on the first call. It tells you how you'll follow their jobs later.</p></div>

const stageOf = (j) => (j.lost ? ["Didn't get it", 'gray'] : j.paid ? ['Paid', 'green'] : j.status === 'Done' ? ['Done', 'gold'] : ['In progress', 'gray'])

export function JobsTab({ p }) {
  const data = useData()
  const [msg, setMsg] = useState('')
  const [box, setBox] = useState('')
  const save = useSave(setMsg)
  const waiting = waitingOn(data, p)
  const r = results(data, p)
  const rows = data.jobs.filter((j) => j.partnerId === p.id).sort((a, b) => b.date.localeCompare(a.date))
  const billed = new Set(data.invoices.filter((i) => i.status !== 'Cancelled').flatMap((i) => i.items))
  const link = `${window.location.origin}/checkin/${p.checkIn}`
  const makeLink = (on, done) => save(p, { checkIn: on ? 'new' : '' }, { action: 'checkInLink', on }, done)
  const copy = () => navigator.clipboard.writeText(link).then(() => setMsg('Link copied. Send it to them by text or email.'), () => setMsg('Could not copy. Select the link and copy it.'))
  const bars = [['Customers you sent', r.sent], ['They told you about', r.told], ['Got the job', r.won], ['Job done', r.finished]]
  return (
    <>
      <div className="split">
        <div className="card form">
          <h3>Job check-in</h3>
          <p className="muted">A private link where they tap how each customer went and type the job total. No login and no app.</p>
          {p.checkIn ? <>
            <label>Their link<input readOnly value={link} onFocus={(e) => e.target.select()} /></label>
            <div className="row"><button className="btn" onClick={copy}>Copy link</button><button className="btn ghost" onClick={() => setBox('see')}>See what they see</button></div>
            <div className="row"><button className="textlink" onClick={() => makeLink(true, 'New link made. The old one stopped working.')}>Make a new link</button><button className="textlink" onClick={() => makeLink(false, 'The link is off.')}>Turn it off</button></div>
          </> : <div className="row"><button className="btn" onClick={() => makeLink(true, 'Link made. Copy it and send it to them.')}>Make their link</button><button className="btn ghost" onClick={() => setBox('see')}>See what they see</button></div>}
          <p className="muted">{waiting.length ? `${waiting.length} ${waiting.length === 1 ? 'customer is' : 'customers are'} waiting for an answer.` : 'Nothing is waiting for an answer.'} You check every job before it goes on an invoice.</p>
        </div>
        <div className="card form">
          <h3>Their CRM</h3>
          <Picker p={p} onMsg={setMsg} />
          {p.crm && <p>{CRMS[p.crm]}</p>}
          <p className="muted">HQ can't read a CRM directly yet. Until then, jobs come from the check-in link or from you.</p>
        </div>
      </div>
      <div className="split moneygap">
        <div className="card">
          <h3>What happened to your customers</h3>
          {bars.map(([n, v]) => <div key={n} className="bar funnel"><span>{n}</span><div><i style={{ width: `${r.sent ? (v / r.sent) * 100 : 0}%` }} /></div><b>{v}</b></div>)}
          <p className="muted">Counts people whose call was answered. The close rate uses the ones they told you about.</p>
        </div>
        <div className="card">
          <h3>How they're doing</h3>
          <div className="kv"><span>Close rate so far</span><b>{r.rate === null ? 'No answers yet' : `${r.rate}%`}</b><span>Average finished job</span><b>{r.average ? money(r.average) : 'None yet'}</b><span>Customers with no answer</span><b className="goldtxt">{r.sent - r.told}</b></div>
          <p className="tipline">Your course notes say a partner should close about 30%.</p>
        </div>
      </div>
      <div className="rowline moneygap"><h2>Jobs</h2><button className="btn ghost" onClick={() => setBox('job')}>Add a finished job</button></div>
      <div className={'card' + (rows.length ? ' tablecard' : '')}>
        {!rows.length ? <span className="muted">None yet.</span> : <table><thead><tr><th>Customer</th><th>Job</th><th>Date</th><th>Total</th><th>Stage</th><th>Billing</th></tr></thead>
          <tbody>{rows.map((j) => { const [name, tone] = stageOf(j); return <tr key={j.id}><td>{j.name || j.phone}</td><td>{j.desc}</td><td>{j.date}</td><td>{j.total ? money(j.total) : ''}</td><td><Badge tone={tone}>{name}</Badge></td><td>{billed.has(j.id) ? <Link className="link" to="/billing">On an invoice</Link> : ''}</td></tr> })}</tbody></table>}
      </div>
      {box === 'see' && <Modal open onClose={() => setBox('')} title="What they see on their phone"><CheckForm company={p.company} waiting={waiting} onSend={async () => { setBox(''); setMsg('This was only a look. Nothing was saved.') }} /></Modal>}
      {box === 'job' && <JobBox p={{ ...p, deal: p.deal || NEW_DEAL }} onClose={() => setBox('')} onDone={() => { setBox(''); setMsg('Job saved.') }} />}
      <Toast msg={msg} onClose={() => setMsg('')} />
    </>
  )
}
