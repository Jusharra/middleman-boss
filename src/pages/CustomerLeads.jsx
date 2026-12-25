import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useData } from '../lib/data'
import { LEAD_STAGES } from '../lib/stages'
import { Badge, Drawer, PageHead, ViewToggle, downloadCsv, money, parseCsv } from '../components/ui'

const tone = { 'New Lead': 'gold', 'Quote Needed': 'gold', 'Quote Sent': 'blue', Booked: 'blue', 'Job Done': 'green', Won: 'green', Paid: 'green', Lost: 'red' }

export default function CustomerLeads({ tabs }) {
  const [params] = useSearchParams()
  const { leads: rows, live, change } = useData()
  const leadStages = [...new Set([...LEAD_STAGES, ...rows.map((l) => l.stage)])]
  const [msg, setMsg] = useState('')
  const [view, setView] = useState('board')
  const [stage, setStage] = useState('All')
  const [q, setQ] = useState(params.get('q') || '')
  const [open, setOpen] = useState(null)
  const file = useRef(null)

  const list = useMemo(
    () => rows.filter((l) => (stage === 'All' || l.stage === stage) && (l.name + l.service + l.city + l.partner).toLowerCase().includes(q.toLowerCase())),
    [rows, stage, q],
  )

  const save = async (patch, body, done) => {
    setMsg('')
    try {
      await change(patch, body)
      if (done) setMsg(done)
    } catch (e) {
      setMsg(`Not saved. ${e.message}.`)
      setOpen(null)
    }
  }

  const move = (id, s) => {
    if (rows.find((l) => l.id === id)?.stage === s) return
    setOpen((o) => (o ? { ...o, stage: s } : o))
    save((d) => ({ leads: d.leads.map((l) => (l.id === id ? { ...l, stage: s } : l)) }), { action: 'moveLead', id, stage: s })
  }

  const importCsv = async (e) => {
    const f = e.target.files[0]
    if (!f) return
    const data = parseCsv(await f.text()).map((r, i) => ({
      id: 'imp' + Date.now() + i,
      name: r.name || r.Name || 'Imported lead',
      service: r.service || r.Service || '',
      city: r.city || r.City || '',
      stage: LEAD_STAGES.find((s) => s === (r.stage || r.Stage)) || 'New Lead',
      value: Number(String(r.value || r.Value || '').replace(/[$,]/g, '')) || 0,
      phone: r.phone || r.Phone || '',
      email: r.email || r.Email || '',
      partner: r.partner || '',
      date: new Date().toISOString().slice(0, 10),
    }))
    e.target.value = ''
    save((d) => ({ leads: [...data, ...d.leads] }), { action: 'addLeads', rows: data }, `${data.length} leads ${live ? 'saved to Airtable' : 'added to this demo'}.`)
  }

  const Card = ({ l }) => (
    <div className="lead card" onClick={() => setOpen(l)} draggable onDragStart={(e) => e.dataTransfer.setData('id', l.id)}>
      <b>{l.name}</b>
      <small>{l.service}</small>
      <small>{l.city}</small>
      <div className="rowline"><span>{money(l.value)}</span><Badge tone={tone[l.stage]}>{l.stage}</Badge></div>
    </div>
  )

  return (
    <>
      <PageHead title="Leads" sub={`${list.length} leads · ${money(list.reduce((s, l) => s + l.value, 0))} pipeline`}>
        <ViewToggle value={view} onChange={setView} options={['board', 'cards', 'list']} />
        <button className="btn ghost" onClick={() => file.current.click()}>Import CSV</button>
        <input ref={file} type="file" accept=".csv" hidden onChange={importCsv} />
        <button className="btn ghost" onClick={() => downloadCsv('leads.csv', list.map(({ id, ...r }) => r))}>Export CSV</button>
      </PageHead>
      {tabs}
      <div className="filters reveal">
        <input placeholder="Search leads" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={stage} onChange={(e) => setStage(e.target.value)}>
          {['All', ...leadStages].map((s) => <option key={s} value={s}>{s === 'All' ? 'All stages' : s}</option>)}
        </select>
      </div>

      {!rows.length && <div className="card muted">No customer leads yet. Import a CSV, or add them in Airtable under Opportunities with the Customer Leads pipeline.</div>}
      {!!rows.length && view === 'board' && (
        <div className="board reveal">
          {leadStages.map((s) => (
            <div key={s} className="col" onDragOver={(e) => e.preventDefault()} onDrop={(e) => move(e.dataTransfer.getData('id'), s)}>
              <h4>{s} <em>{list.filter((l) => l.stage === s).length}</em></h4>
              {list.filter((l) => l.stage === s).map((l) => <Card key={l.id} l={l} />)}
            </div>
          ))}
        </div>
      )}
      {view === 'cards' && <div className="grid3 reveal">{list.map((l) => <Card key={l.id} l={l} />)}</div>}
      {!!rows.length && view === 'list' && (
        <div className="card tablecard reveal">
          <table>
            <thead><tr><th>Name</th><th>Service</th><th>City</th><th>Partner</th><th>Value</th><th>Stage</th><th>Date</th></tr></thead>
            <tbody>
              {list.map((l) => (
                <tr key={l.id} className="click" onClick={() => setOpen(l)}>
                  <td>{l.name}</td><td>{l.service}</td><td>{l.city}</td><td>{l.partner || '—'}</td><td>{money(l.value)}</td>
                  <td><Badge tone={tone[l.stage]}>{l.stage}</Badge></td><td>{l.date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Drawer open={!!open} onClose={() => setOpen(null)} title={open?.name}>
        {open && (
          <>
            <div className="kv">
              <span>Service</span><b>{open.service || '—'}</b>
              <span>City</span><b>{open.city || '—'}</b>
              {open.phone && <><span>Phone</span><b><a href={`tel:${open.phone}`}>{open.phone}</a></b></>}
              <span>Partner</span><b>{open.partner || 'Not assigned'}</b>
              <span>Value</span><b>{money(open.value)}</b>
              <span>Created</span><b>{open.date}</b>
            </div>
            <h4 className="sect">Move to stage</h4>
            <div className="chips">
              {leadStages.map((s) => (
                <button key={s} className={'chip' + (open.stage === s ? ' on' : '')} onClick={() => move(open.id, s)}>{s}</button>
              ))}
            </div>
          </>
        )}
      </Drawer>
      {msg && <button className="toast" onClick={() => setMsg('')}>{msg}</button>}
    </>
  )
}
