import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Archive, ArchiveRestore, Calendar, ChevronLeft, ChevronRight, MapPin, MessageSquare, Phone, Plus, SlidersHorizontal, Trash2 } from 'lucide-react'
import { useData } from '../lib/data'
import { HINTS, NO_FILTERS, SORTS, SOURCES, forExport, fromCsv, onlyNew, pick, stageName, stageTone, total } from '../lib/partners'
import { trialOf } from '../lib/outreach'
import { labelOf } from '../lib/services'
import { digits } from '../lib/phone'
import { Badge, PageHead, ViewToggle, downloadCsv, money, parseCsv } from './ui'
import { ServiceMenus } from './Services'
import { DeleteBox, Face, MeetingForm, MessageForm, PartnerForm, Toast, TrialForm, usePartners } from './PartnerTools'

const Icon = ({ label, onClick, children }) => <button type="button" className="mini-icon" aria-label={label} title={label} onClick={onClick}>{children}</button>

function Card({ p, act }) {
  const trial = trialOf(useData(), p)
  return (
    <div className="lead card deal" draggable onDragStart={(e) => { e.dataTransfer.setData('id', p.id); e.dataTransfer.effectAllowed = 'move' }}>
      <div className="dealtop"><Face p={p} /><div><Link className="cover" to={`/partners/${p.id}`} draggable={false}>{p.company}</Link><small>{labelOf(p) || 'No industry yet'}</small></div></div>
      <small className="spot-line"><MapPin size={13} /> {p.city || 'No city yet'}</small>
      <div className="rowline"><span>{p.phone || <small>No number yet</small>}</span><b className="goldtxt">{money(p.value)}</b></div>
      {p.stage === 'Free Trial' && (trial
        ? <div><progress max={trial.given} value={trial.sent} aria-label="Free leads used" /><small>{trial.sent} of {trial.given} free leads sent</small></div>
        : <button type="button" className="textlink setup" onClick={() => act('trial', p)}>Pick their number to start</button>)}
      <div className="dealicons">
        {p.phone ? <a className="mini-icon" href={`tel:+1${digits(p.phone)}`} aria-label={`Call ${p.company}`} title="Call" draggable={false}><Phone size={16} /></a> : <Icon label={`Add a number for ${p.company}`} onClick={() => act('edit', p)}><Phone size={16} className="off" /></Icon>}
        <Icon label={`Message ${p.company}`} onClick={() => act('message', p)}><MessageSquare size={16} /></Icon>
        <Icon label={`Schedule a meeting with ${p.company}`} onClick={() => act('meet', p)}><Calendar size={16} /></Icon>
        <Icon label={`${p.archived ? 'Bring back' : 'Archive'} ${p.company}`} onClick={() => act('archive', p)}>{p.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}</Icon>
      </div>
    </div>
  )
}

function Table({ rows, chosen, setChosen }) {
  const go = useNavigate()
  const all = rows.length > 0 && rows.every((p) => chosen?.has(p.id))
  const flip = (id) => { const next = new Set(chosen); if (!next.delete(id)) next.add(id); setChosen(next) }
  return (
    <div className="card tablecard">
      <table>
        <thead><tr>{chosen && <th><input type="checkbox" aria-label="Choose everyone shown" checked={all} onChange={() => setChosen(new Set(all ? [] : rows.map((p) => p.id)))} /></th>}<th>Business</th><th>Industry</th><th>Trade</th><th>Services</th><th>City</th><th>Phone</th><th>Email</th><th>Value</th><th>Stage</th></tr></thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id} className="click" onClick={() => (chosen ? flip(p.id) : go(`/partners/${p.id}`))}>
              {chosen && <td><input type="checkbox" aria-label={`Choose ${p.company}`} checked={chosen.has(p.id)} onClick={(e) => e.stopPropagation()} onChange={() => flip(p.id)} /></td>}
              <td><Link to={`/partners/${p.id}`} onClick={(e) => e.stopPropagation()}><b>{p.company}</b></Link></td><td>{p.industry || '—'}</td><td>{p.trade || '—'}</td><td>{p.services.join(', ') || '—'}</td><td>{p.city || '—'}</td><td>{p.phone || '—'}</td><td>{p.email || '—'}</td><td>{money(p.value)}</td>
              <td><Badge tone={stageTone[p.stage]}>{stageName(p.stage)}</Badge></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// The board used by both the Leads page (potential partners) and the Partners page. With `bulk`, it becomes a list with checkboxes.
export default function Pipeline({ title, sub, stages, tabs, empty, bulk }) {
  const { partners, websites, niches } = useData()
  const [params] = useSearchParams()
  const tools = usePartners()
  const [f, setF] = useState({ ...NO_FILTERS, industry: params.get('industry') || '', trade: params.get('trade') || '' })
  const [stage, setStage] = useState('')
  const [sort, setSort] = useState('newest')
  const [view, setView] = useState('board')
  const [more, setMore] = useState(false)
  const [shut, setShut] = useState([])
  const [open, setOpen] = useState(null)
  const [chosen, setChosen] = useState(new Set())
  const [over, setOver] = useState('')
  const file = useRef(null)

  const here = useMemo(() => partners.filter((p) => stages.includes(p.stage)), [partners, stages])
  const rows = useMemo(() => pick(here, f, sort).filter((p) => !stage || p.stage === stage), [here, f, sort, stage])
  const columns = stages.filter((s) => !stage || s === stage)
  const picked = rows.filter((p) => chosen.has(p.id))
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const extra = [f.site, f.source, f.contact, f.archived].filter(Boolean).length
  const filtered = extra || f.industry || f.trade || f.service || f.q || stage

  const act = (what, p) => (what === 'archive' ? tools.archive([p.id], !p.archived) : what === 'trial' ? tools.setTrial(p) : setOpen({ what, p }))
  const drop = (e, s) => {
    e.preventDefault()
    setOver('')
    const id = e.dataTransfer.getData('id')
    if (partners.some((p) => p.id === id && p.stage !== s)) tools.move([id], s)
  }
  const importCsv = async (e) => {
    const chosenFile = e.target.files[0]
    e.target.value = ''
    if (!chosenFile) return
    const read = fromCsv(parseCsv(await chosenFile.text()), stages[0], niches)
    const add = onlyNew(read, partners)
    const skipped = read.length - add.length
    const also = skipped ? ` ${skipped} already on your list ${skipped === 1 ? 'was' : 'were'} left out.` : ''
    if (!add.length) return tools.setMsg(read.length ? `Nothing new to add.${also}` : 'No businesses found in that file. It needs a column called Business Name.')
    const fresh = { archived: false, created: new Date().toISOString(), since: '', siteId: '', site: '', calls: 0, jobs: 0, jobValue: 0, commissionPct: 0, paid: 0, unpaid: 0, freeAllowed: 0, freeUsed: 0 }
    const parts = Array.from({ length: Math.ceil(add.length / 100) }, (_, i) => ({ action: 'addPartners', rows: add.slice(i * 100, i * 100 + 100) }))
    const unknown = add.filter((r) => !r.industry).length
    const elsewhere = add.filter((r) => !stages.includes(r.stage)).length
    tools.run((d) => ({ partners: [...add.map((r, i) => ({ ...fresh, ...r, id: `new${Date.now()}${i}` })), ...d.partners] }), parts, `${add.length} added.${elsewhere ? ` ${elsewhere} went to the other page because of their stage.` : ''}${unknown ? ` ${unknown} still ${unknown === 1 ? 'needs' : 'need'} an industry.` : ''}${also}`)
  }

  return (
    <>
      <PageHead title={title} sub={`${rows.length} ${sub}, worth ${money(total(rows))} a month`}>
        {!bulk && <ViewToggle value={view} onChange={setView} options={['board', 'cards', 'list']} />}
        <button className="btn ghost" onClick={() => file.current.click()}>Import</button>
        <input ref={file} type="file" accept=".csv" hidden onChange={importCsv} />
        <button className="btn add" onClick={() => setOpen({ what: 'add', start: { stage: stages[0], industry: f.industry, trade: f.trade, serviceIds: niches.filter((n) => f.service && n.name === f.service && n.category === f.trade).map((n) => n.id) } })}><Plus size={16} /> {stages.includes('Prospect') ? 'Add lead' : 'Add partner'}</button>
      </PageHead>
      {tabs}
      <div className="filters">
        <ServiceMenus value={{ industry: f.industry, trade: f.trade, service: f.service }} onChange={(v) => setF({ ...f, ...v })} />
        <input aria-label="Search" placeholder="Search name, city, phone…" value={f.q} onChange={set('q')} />
        <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}>{Object.entries(SORTS).map(([k, [name]]) => <option key={k} value={k}>{name}</option>)}</select>
        <button className={'btn ghost filterbtn' + (more ? ' on' : '')} aria-expanded={more} onClick={() => setMore(!more)}><SlidersHorizontal size={15} /> Filters{extra || stage ? ` (${extra + (stage ? 1 : 0)})` : ''}</button>
        {!!filtered && <button className="textlink" onClick={() => { setF(NO_FILTERS); setStage('') }}>Clear</button>}
      </div>
      {more && (
        <div className="filters">
          <select aria-label="Stage" value={stage} onChange={(e) => setStage(e.target.value)}><option value="">Any stage</option>{stages.map((s) => <option key={s} value={s}>{stageName(s)}</option>)}</select>
          <select aria-label="Website" value={f.site} onChange={set('site')}><option value="">Any website</option>{websites.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
          <select aria-label="How you found them" value={f.source} onChange={set('source')}><option value="">Found anywhere</option>{SOURCES.map((s) => <option key={s}>{s}</option>)}</select>
          <select aria-label="Contact info" value={f.contact} onChange={set('contact')}><option value="">Any contact info</option><option value="phone">Has a phone number</option><option value="email">Has an email</option><option value="none">No phone or email</option></select>
          <select aria-label="Archived" value={f.archived ? 'yes' : ''} onChange={(e) => setF({ ...f, archived: Boolean(e.target.value) })}><option value="">Not archived</option><option value="yes">Archived</option></select>
        </div>
      )}

      {bulk && (
        <div className="card bulkbar">
          <b>{picked.length ? `${picked.length} chosen` : 'Tick the businesses you want to change'}</b>
          <select aria-label="Move to stage" disabled={!picked.length} value="" onChange={async (e) => { if (await tools.move(picked.map((p) => p.id), e.target.value)) setChosen(new Set()) }}><option value="">Move to…</option>{bulk.map((s) => <option key={s} value={s}>{stageName(s)}</option>)}</select>
          <button className="btn ghost" disabled={!picked.length} onClick={async () => { if (await tools.archive(picked.map((p) => p.id), !f.archived)) setChosen(new Set()) }}>{f.archived ? 'Bring back' : 'Archive'}</button>
          <button className="btn ghost" disabled={!picked.length} onClick={() => downloadCsv('partners.csv', picked.map(forExport))}>Export</button>
          <button className="btn ghost" disabled={!picked.length} onClick={() => setOpen({ what: 'delete', rows: picked })}><Trash2 size={15} /> Delete</button>
        </div>
      )}

      {!rows.length && <div className="card muted">{filtered ? 'Nobody matches those filters.' : empty}</div>}
      {!bulk && view === 'board' && (!!here.length) && (
        <div className="board deals">
          {columns.map((s) => {
            const mine = rows.filter((p) => p.stage === s)
            const closed = shut.includes(s)
            const drag = { onDragOver: (e) => { e.preventDefault(); if (over !== s) setOver(s) }, onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver('') }, onDrop: (e) => drop(e, s) }
            return (
              <section key={s} className={'col' + (closed ? ' shut' : '') + (over === s ? ' over' : '')} aria-label={stageName(s)} {...drag}>
                <header title={HINTS[s]}><div><h4>{stageName(s)}</h4>{!closed && <small>{mine.length} {mine.length === 1 ? 'business' : 'businesses'} <b>{money(total(mine))}</b></small>}</div>
                  <Icon label={`${closed ? 'Open' : 'Close'} ${stageName(s)}`} onClick={() => setShut(closed ? shut.filter((x) => x !== s) : [...shut, s])}>{closed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}</Icon></header>
                {!closed && mine.map((p) => <Card key={p.id} p={p} act={act} />)}
              </section>
            )
          })}
        </div>
      )}
      {!bulk && view === 'cards' && <div className="dealgrid">{rows.map((p) => <Card key={p.id} p={p} act={act} />)}</div>}
      {(bulk || view === 'list') && !!rows.length && <Table rows={rows} {...(bulk && { chosen, setChosen })} />}

      {['add', 'edit'].includes(open?.what) && <PartnerForm partner={open.p} start={open.start} onClose={() => setOpen(null)} onDone={(m) => { setOpen(null); tools.setMsg(m) }} />}
      {open?.what === 'message' && <MessageForm p={open.p} tools={tools} onClose={() => setOpen(null)} onEdit={() => setOpen({ what: 'edit', p: open.p })} />}
      {open?.what === 'meet' && <MeetingForm p={open.p} tools={tools} onClose={() => setOpen(null)} />}
      {open?.what === 'delete' && <DeleteBox rows={open.rows} tools={tools} onClose={() => { setOpen(null); setChosen(new Set()) }} />}
      {tools.trial && <TrialForm p={tools.trial} tools={tools} />}
      <Toast msg={tools.msg} onClose={() => tools.setMsg('')} />
    </>
  )
}
