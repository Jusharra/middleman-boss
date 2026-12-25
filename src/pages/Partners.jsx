import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Plus, Trash2 } from 'lucide-react'
import Pipeline from '../components/Pipeline'
import { PartnerForm, Toast, usePartners } from '../components/PartnerTools'
import { Badge, Modal, PageHead, Tabs, money } from '../components/ui'
import { NewService, ServiceMenus } from '../components/Services'
import { useData } from '../lib/data'
import { fits, industriesOf } from '../lib/services'
import { DEAL_STAGES, LEAD_SIDE, PARTNER_SIDE, stageName, total } from '../lib/partners'

const TABS = [['opportunities', 'Opportunities'], ['forecast', 'Forecast'], ['pipelines', 'Pipelines'], ['bulk', 'Bulk Actions']]
const plain = (s) => s.toLowerCase().replace(/[^a-z]/g, '')

function AreaForm({ onClose, onDone }) {
  const data = useData()
  const [form, setForm] = useState({ place: '', target: '', note: '' })
  const [pick, setPick] = useState({ industry: '', trade: '', service: '' })
  const [fresh, setFresh] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    const target = Number(form.target) || 0
    const known = data.niches.find((n) => n.name === pick.service && n.category === pick.trade)
    const service = fresh?.name || pick.service
    const area = { id: `new${Date.now()}`, name: `${service} - ${form.place}`, niche: service, industry: fresh?.industry || pick.industry, trade: fresh?.trade || pick.trade, place: form.place, stage: 'Research', target, note: form.note, population: 0, ticket: 0, trend: 0 }
    try {
      await data.change((d) => ({ territories: [...d.territories, area] }), { action: 'addArea', ...form, target, ...(fresh ? { fresh } : { service: known?.id }) })
      onDone(`${form.place} added.${data.live ? '' : ' Sample data, so nothing is saved.'}`)
    } catch (x) {
      setErr(`Not saved. ${x.message}.`)
      setBusy(false)
    }
  }
  return (
    <Modal open onClose={onClose} title="Add a city or area">
      <form className="form" onSubmit={save}>
        {fresh ? <NewService value={fresh} onChange={setFresh} /> : <ServiceMenus labels required value={pick} onChange={setPick} />}
        <div><button type="button" className="textlink" onClick={() => setFresh(fresh ? null : { industry: pick.industry, trade: pick.trade, name: '' })}>{fresh ? 'Pick from my list instead' : "Add one that isn't listed"}</button></div>
        <label>City, or area in a city<input required maxLength="100" placeholder="North Fresno, CA" value={form.place} onChange={set('place')} /></label>
        <label>What you'd like to make a month there ($)<input type="number" min="0" value={form.target} onChange={set('target')} /></label>
        <label>Why it looks good<textarea rows="3" maxLength="2000" value={form.note} onChange={set('note')} /></label>
        {err && <div className="err">{err}</div>}
        <div className="row"><button type="button" className="btn ghost" disabled={busy} onClick={onClose}>Go back</button><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Add'}</button></div>
      </form>
    </Modal>
  )
}

// Cities, or areas in a city, that have no partner yet.
function Forecast({ tabs }) {
  const { territories, partners } = useData()
  const tools = usePartners()
  const [pick, setPick] = useState({ industry: '', trade: '', service: '' })
  const [open, setOpen] = useState(null)
  const label = (t) => t.niche || t.name?.split(' - ')[0] || 'No industry yet'
  const where = (t) => t.place || [t.city, t.state].filter(Boolean).join(', ') || t.name
  const areas = territories.filter((t) => !t.partnerId && !t.partner && t.stage !== 'Dropped' && !t.stage.startsWith('Live'))
  const nearby = (t) => partners.filter((p) => !p.archived && p.city && plain(p.city) === plain(where(t)))
  const rows = areas.filter((t) => fits({ industry: t.industry || '', trade: t.trade || '', services: [label(t)] }, pick)).map((t) => ({ t, near: nearby(t) }))
    .sort((a, b) => (b.t.target || 0) - (a.t.target || 0) || b.near.length - a.near.length || (b.t.stage === 'Building') - (a.t.stage === 'Building') || where(a.t).localeCompare(where(b.t)))
  const goal = rows.reduce((s, { t }) => s + (t.target || 0), 0)
  return (
    <>
      <PageHead title="Partners" sub={`${rows.length} cities and areas with no partner yet${goal ? `, aiming for ${money(goal)} a month` : ''}`}>
        <button className="btn add" onClick={() => setOpen({ area: true })}><Plus size={16} /> Add a city or area</button>
      </PageHead>
      {tabs}
      <div className="filters"><ServiceMenus value={pick} onChange={setPick} /></div>
      {!rows.length && <div className="card muted">No open cities. Add a city or area you want to look into.</div>}
      <div className="grid3">
        {rows.map(({ t, near }) => (
          <div key={t.id} className="card area">
            <div className="rowline"><div><h3>{where(t)}</h3><small>{[t.industry, t.trade, label(t)].filter(Boolean).join(', ')}</small></div><Badge tone={t.stage === 'Building' ? 'gold' : 'gray'}>{t.stage === 'Building' ? 'Site being built' : t.stage === 'Paused' ? 'Paused' : 'Looking into it'}</Badge></div>
            <div className="kv">
              {!!t.target && <><span>Monthly goal</span><b className="goldtxt">{money(t.target)}</b></>}
              {!!t.population && <><span>People</span><b>{t.population.toLocaleString()}</b></>}
              {!!t.trend && <><span>Google search interest</span><b>{t.trend} of 100</b></>}
              {!!t.ticket && <><span>Average job</span><b>{money(t.ticket)}</b></>}
              <span>Businesses you know there</span><b>{near.length || 'None yet'}</b>
            </div>
            {near.slice(0, 3).map((p) => <Link key={p.id} className="chip" to={`/partners/${p.id}`}>{p.company}</Link>)}
            {t.note && <p className="muted">{t.note}</p>}
            <div className="row after"><button className="textlink" onClick={() => setOpen({ start: { stage: 'Prospect', industry: t.industry || '', trade: t.trade || '', serviceIds: t.nicheId ? [t.nicheId] : [], city: where(t) } })}>Add a business here</button><span className="grow" />
              {t.stage === 'Research' && <button className="mini-icon" aria-label={`Remove ${where(t)}`} title="Remove" onClick={() => setOpen({ gone: t })}><Trash2 size={15} /></button>}</div>
          </div>
        ))}
      </div>
      {open?.area && <AreaForm onClose={() => setOpen(null)} onDone={(m) => { setOpen(null); tools.setMsg(m) }} />}
      {open?.start && <PartnerForm start={open.start} onClose={() => setOpen(null)} onDone={(m) => { setOpen(null); tools.setMsg(m) }} />}
      {open?.gone && (
        <Modal open onClose={() => setOpen(null)} title={`Remove ${where(open.gone)}?`}>
          <p>{label(open.gone)} in {where(open.gone)} comes off this list and out of Airtable, with any notes and keywords saved for it.</p>
          <div className="row"><button className="btn ghost" onClick={() => setOpen(null)}>Go back</button><button className="btn" onClick={() => { const { id } = open.gone; setOpen(null); tools.run((d) => ({ territories: d.territories.filter((x) => x.id !== id) }), { action: 'deleteArea', id }, 'Removed.') }}>Remove</button></div>
        </Modal>
      )}
      <Toast msg={tools.msg} onClose={() => tools.setMsg('')} />
    </>
  )
}

// One pipeline for each industry, like Construction or Home Services, split by trade and by stage.
function Pipelines({ tabs }) {
  const data = useData()
  const partners = data.partners.filter((p) => !p.archived)
  const names = [...new Set([...industriesOf([...data.niches, ...partners]), ...(partners.some((p) => !p.industry) ? [''] : [])])]
  const sized = names.map((name) => ({ name, mine: partners.filter((p) => p.industry.toLowerCase() === name.toLowerCase()) })).sort((a, b) => b.mine.length - a.mine.length)
  const find = (page, name, trade) => `${page}?${new URLSearchParams({ industry: name, ...(trade && { trade }) })}`
  const home = (list) => (list.some((p) => PARTNER_SIDE.includes(p.stage)) ? '/partners' : '/leads')
  return (
    <>
      <PageHead title="Partners" sub="One pipeline for each industry" />
      {tabs}
      <div className="grid3">
        {sized.map(({ name, mine }) => {
          const side = (list) => mine.some((p) => list.includes(p.stage))
          const trades = [...new Set(mine.map((p) => p.trade).filter(Boolean))].sort()
          return (
            <div key={name} className="card">
              <div className="rowline"><h3>{name || 'No industry yet'}</h3><b className="goldtxt">{money(total(mine))}</b></div>
              {!mine.length && <p className="muted">No businesses yet.</p>}
              {!!trades.length && <div className="chips tradechips">{trades.map((t) => { const list = mine.filter((p) => p.trade === t); return <Link key={t} className="chip" to={find(home(list), name, t)}>{t} {list.length}</Link> })}</div>}
              {DEAL_STAGES.map((s) => [s, mine.filter((p) => p.stage === s).length]).filter(([, n]) => n).map(([s, n]) => (
                <div key={s} className="bar"><span>{stageName(s)}</span><div><i style={{ width: `${(n / mine.length) * 100}%` }} /></div><b>{n}</b></div>
              ))}
              {!!name && !!mine.length && <div className="row after">
                {side(LEAD_SIDE) && <Link className="textlink" to={find('/leads', name)}>See leads</Link>}
                {side(PARTNER_SIDE) && <Link className="textlink" to={find('/partners', name)}>See partners</Link>}
              </div>}
            </div>
          )
        })}
      </div>
    </>
  )
}

export default function Partners() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.some(([id]) => id === params.get('tab')) ? params.get('tab') : 'opportunities'
  const tabs = <Tabs value={tab} onChange={(t) => setParams(t === 'opportunities' ? {} : { tab: t })} options={TABS} />
  if (tab === 'forecast') return <Forecast tabs={tabs} />
  if (tab === 'pipelines') return <Pipelines tabs={tabs} />
  if (tab === 'bulk') return <Pipeline title="Partners" sub="leads and partners" stages={DEAL_STAGES} bulk={DEAL_STAGES} tabs={tabs} empty="Nobody to change yet." />
  return <Pipeline title="Partners" sub="partners and deals" stages={PARTNER_SIDE} tabs={tabs} empty={<>No partners yet. Businesses start on the <Link className="link" to="/leads">Leads page</Link> and move here once you have a meeting or a price to talk about.</>} />
}
