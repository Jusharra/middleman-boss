import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Plus, Trash2 } from 'lucide-react'
import Pipeline from '../components/Pipeline'
import { PartnerForm, Toast, usePartners } from '../components/PartnerTools'
import { Badge, Modal, PageHead, Tabs, money } from '../components/ui'
import { useData } from '../lib/data'
import { DEAL_STAGES, LEAD_SIDE, PARTNER_SIDE, industriesIn, industryIdeas, stageName, total } from '../lib/partners'

const TABS = [['opportunities', 'Opportunities'], ['forecast', 'Forecast'], ['pipelines', 'Pipelines'], ['bulk', 'Bulk Actions']]
const plain = (s) => s.toLowerCase().replace(/[^a-z]/g, '')

function AreaForm({ onClose, onDone }) {
  const data = useData()
  const [form, setForm] = useState({ service: '', place: '', target: '', note: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    const target = Number(form.target) || 0
    const area = { id: `new${Date.now()}`, name: `${form.service} - ${form.place}`, niche: form.service, place: form.place, stage: 'Research', target, note: form.note, population: 0, ticket: 0, trend: 0 }
    try {
      await data.change((d) => ({ territories: [...d.territories, area] }), { action: 'addArea', ...form, target })
      onDone(`${form.place} added.${data.live ? '' : ' Sample data, so nothing is saved.'}`)
    } catch (x) {
      setErr(`Not saved. ${x.message}.`)
      setBusy(false)
    }
  }
  return (
    <Modal open onClose={onClose} title="Add a city or area">
      <form className="form" onSubmit={save}>
        <label>Industry<input required list="services" maxLength="80" value={form.service} onChange={set('service')} /></label>
        <datalist id="services">{industryIdeas(data).map((i) => <option key={i} value={i} />)}</datalist>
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
  const [industry, setIndustry] = useState('')
  const [open, setOpen] = useState(null)
  const label = (t) => t.niche || t.name?.split(' - ')[0] || 'No industry yet'
  const where = (t) => t.place || [t.city, t.state].filter(Boolean).join(', ') || t.name
  const areas = territories.filter((t) => !t.partnerId && !t.partner && t.stage !== 'Dropped' && !t.stage.startsWith('Live'))
  const nearby = (t) => partners.filter((p) => !p.archived && p.city && plain(p.city) === plain(where(t)))
  const rows = areas.filter((t) => !industry || label(t) === industry).map((t) => ({ t, near: nearby(t) }))
    .sort((a, b) => (b.t.target || 0) - (a.t.target || 0) || b.near.length - a.near.length || (b.t.stage === 'Building') - (a.t.stage === 'Building') || where(a.t).localeCompare(where(b.t)))
  const goal = rows.reduce((s, { t }) => s + (t.target || 0), 0)
  return (
    <>
      <PageHead title="Partners" sub={`${rows.length} cities and areas with no partner yet${goal ? `, aiming for ${money(goal)} a month` : ''}`}>
        <button className="btn add" onClick={() => setOpen({ area: true })}><Plus size={16} /> Add a city or area</button>
      </PageHead>
      {tabs}
      <div className="filters"><select aria-label="Industry" value={industry} onChange={(e) => setIndustry(e.target.value)}><option value="">All industries</option>{[...new Set(areas.map(label))].sort().map((i) => <option key={i}>{i}</option>)}</select></div>
      {!rows.length && <div className="card muted">No open cities. Add a city or area you want to look into.</div>}
      <div className="grid3">
        {rows.map(({ t, near }) => (
          <div key={t.id} className="card area">
            <div className="rowline"><div><h3>{where(t)}</h3><small>{label(t)}</small></div><Badge tone={t.stage === 'Building' ? 'gold' : 'gray'}>{t.stage === 'Building' ? 'Site being built' : t.stage === 'Paused' ? 'Paused' : 'Looking into it'}</Badge></div>
            <div className="kv">
              {!!t.target && <><span>Monthly goal</span><b className="goldtxt">{money(t.target)}</b></>}
              {!!t.population && <><span>People</span><b>{t.population.toLocaleString()}</b></>}
              {!!t.trend && <><span>Google search interest</span><b>{t.trend} of 100</b></>}
              {!!t.ticket && <><span>Average job</span><b>{money(t.ticket)}</b></>}
              <span>Businesses you know there</span><b>{near.length || 'None yet'}</b>
            </div>
            {near.slice(0, 3).map((p) => <Link key={p.id} className="chip" to={`/partners/${p.id}`}>{p.company}</Link>)}
            {t.note && <p className="muted">{t.note}</p>}
            <div className="row after"><button className="textlink" onClick={() => setOpen({ start: { stage: 'Prospect', industry: label(t), city: where(t) } })}>Add a business here</button><span className="grow" />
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

// One pipeline for each industry, from first hello to paying.
function Pipelines({ tabs }) {
  const partners = useData().partners.filter((p) => !p.archived)
  const names = [...industriesIn(partners), ...(partners.some((p) => !p.industry) ? [''] : [])]
  return (
    <>
      <PageHead title="Partners" sub="One pipeline for each industry" />
      {tabs}
      {!names.length && <div className="card muted">No pipelines yet. Each industry you add a business in gets its own.</div>}
      <div className="grid3">
        {names.map((name) => {
          const mine = partners.filter((p) => p.industry.toLowerCase() === name.toLowerCase())
          const side = (list) => mine.filter((p) => list.includes(p.stage)).length
          const link = (page) => `${page}${name ? `?industry=${encodeURIComponent(name)}` : ''}`
          return (
            <div key={name} className="card">
              <div className="rowline"><h3>{name || 'No industry yet'}</h3><b className="goldtxt">{money(total(mine))}</b></div>
              {DEAL_STAGES.map((s) => [s, mine.filter((p) => p.stage === s).length]).filter(([, n]) => n).map(([s, n]) => (
                <div key={s} className="bar"><span>{stageName(s)}</span><div><i style={{ width: `${(n / mine.length) * 100}%` }} /></div><b>{n}</b></div>
              ))}
              <div className="row after">
                {!!side(LEAD_SIDE) && <Link className="textlink" to={link('/leads')}>See leads</Link>}
                {!!side(PARTNER_SIDE) && <Link className="textlink" to={link('/partners')}>See partners</Link>}
              </div>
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
