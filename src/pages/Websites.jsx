import { useEffect, useState } from 'react'
import { ArrowLeftRight, ArrowUpDown, ChevronRight, Plus, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useData } from '../lib/data'
import { SITE_GOAL as GOAL, SITE_STATUSES } from '../lib/stages'
import { session } from '../lib/store'
import { webAddress } from '../lib/url'
import { Badge, Modal, PageHead, ViewToggle } from '../components/ui'
import { WebsiteCard, WebsiteThumbnail } from '../components/WebsiteCards'
import { bestPosition, monthTotals, siteCalls, siteDomain, siteNumbers, useWebsiteKeywords, websiteCallContext } from '../lib/websitePerformance'
import { websiteSnapshot } from '../data/websiteSnapshot'
import './websites.css'

const blank = { name: '', url: '', repo: '', status: 'Live', note: '', counts: true }
const transferDraftKey = 'website-transfer-drafts'

function readTransferDrafts() {
  try {
    const ids = JSON.parse(session.get(transferDraftKey) || '[]')
    return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}

export default function Websites() {
  const { websites, numbers, calls, live, change, phone } = useData()
  const { keywords, status: rankStatus } = useWebsiteKeywords(live)
  const { activity, status: callStatus, asOf } = websiteCallContext(live, calls, phone)
  const [params, setParams] = useSearchParams()
  const [form, setForm] = useState(null)
  const [preview, setPreview] = useState(null)
  const [transferOpen, setTransferOpen] = useState(false)
  const [draftIds, setDraftIds] = useState(readTransferDrafts)
  const [transferSite, setTransferSite] = useState('')
  const [transferNotice, setTransferNotice] = useState('')
  const [doomed, setDoomed] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => session.set(transferDraftKey, JSON.stringify(draftIds)), [draftIds])
  const previewUrl = webAddress(preview?.url)
  const counted = websites.filter((w) => w.counts).length
  const others = websites.length - counted
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const view = params.get('view') === 'cards' ? 'cards' : 'list'
  const query = params.get('q') || ''
  const status = params.get('status') || ''
  const domain = params.get('domain') || ''
  const keywordFilter = params.get('keyword') || ''
  const sort = params.get('sort') || 'rank'
  const filter = (key, value) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  const open = (site) => { setErr(''); setForm(site) }
  const domains = [...new Set(websites.map(siteDomain).filter(Boolean))].sort()
  const keywordOptions = [...new Set(keywords.map((keyword) => keyword.keyword))].sort()
  const statuses = [...new Set([...SITE_STATUSES, ...websites.map((site) => site.status), 'In transfer'])]
  const sitesInTransfer = new Set(draftIds)
  const transferDrafts = websites.filter((site) => sitesInTransfer.has(site.id))
  const availableForTransfer = websites.filter((site) => !sitesInTransfer.has(site.id))
  const addTransferDraft = (event) => {
    event.preventDefault()
    if (availableForTransfer.some((site) => site.id === transferSite)) {
      setDraftIds((ids) => ids.includes(transferSite) ? ids : [...ids, transferSite])
      setTransferSite('')
      setTransferNotice('Outgoing draft added in this browser tab.')
    }
  }
  const cancelTransferDraft = (siteId) => {
    setDraftIds((ids) => ids.filter((id) => id !== siteId))
    setTransferNotice('Transfer draft cancelled. The website is back under its original status.')
    if (status === 'In transfer') filter('status', '')
  }
  const rows = websites.map((site) => {
    const tracked = keywords.filter((keyword) => keyword.siteId === site.id)
    const display = keywordFilter ? tracked.filter((keyword) => keyword.keyword === keywordFilter) : tracked
    const linked = siteNumbers(site, numbers)
    const matchingCalls = siteCalls(site, activity, linked)
    return {
      site, tracked, keyword: display.sort((a, b) => bestPosition(a) - bestPosition(b))[0],
      months: monthTotals(matchingCalls, asOf), hasCalls: Boolean(linked.length || matchingCalls.length),
    }
  }).filter(({ site, tracked }) => {
    const text = [site.name, site.url, site.repo, site.note, ...tracked.map((keyword) => keyword.keyword)].join(' ').toLowerCase()
    return text.includes(query.trim().toLowerCase())
      && (!status || (status === 'In transfer' ? sitesInTransfer.has(site.id) : site.status === status && !sitesInTransfer.has(site.id)))
      && (!domain || (domain === 'none' ? !site.url : siteDomain(site) === domain))
      && (!keywordFilter || tracked.some((keyword) => keyword.keyword === keywordFilter))
  }).sort((a, b) => {
    const order = sort === 'calls' ? b.months[0].count - a.months[0].count
      : sort === 'rank' ? (a.keyword?.position ?? Infinity) - (b.keyword?.position ?? Infinity) : 0
    return order || a.site.name.localeCompare(b.site.name)
  })

  const save = async (e) => {
    e.preventDefault()
    const url = webAddress(form.url)
    if (form.url.trim() && !url) return setErr('That web address does not look right.')
    setBusy(true)
    setErr('')
    try {
      const repo = form.repo.trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//, '').replace(/\/$/, '')
      const { id, name, status, note, counts } = form
      const existing = websites.find((site) => site.id === id)
      const site = { cities: 0, territories: 0, ...existing, id: id || `new-${Date.now()}`, name, status, note, counts, url, repo }
      await change(
        (d) => ({ websites: id ? d.websites.map((w) => (w.id === id ? site : w)) : [...d.websites, site] }),
        { action: 'saveSite', id, name, url, status, note, counts, repo: repo && `https://github.com/${repo}` },
      )
      setForm(null)
    } catch (e) {
      setErr(`Not saved. ${e.message}.`)
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    const { id } = doomed
    setBusy(true)
    setErr('')
    try {
      await change((d) => ({ websites: d.websites.filter((w) => w.id !== id) }), { action: 'deleteSite', id })
      setDraftIds((ids) => ids.filter((draftId) => draftId !== id))
      setDoomed(null)
    } catch (e) {
      setErr(`Not deleted. ${e.message}.`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="websites-page">
      <section className="card websites-collection">
        <PageHead title="Website Collection" sub={`${counted} of ${GOAL} sites${others ? ` · ${others} outside the ${GOAL}` : ''}`}>
          <button className="btn ghost" onClick={() => open(blank)}>Register existing site</button>
          <Link className="btn website-icon-button" to="/websites/new"><Plus size={17} /> Create New Website</Link>
        </PageHead>
        <button className="website-transfers" onClick={() => setTransferOpen(true)}>
          <span className="website-transfer-icon"><ArrowLeftRight size={19} /></span>
          <span><strong>Website Transfers</strong><small>View incoming and outgoing website transfers and their status.</small></span>
          {transferDrafts.length > 0 && <Badge tone="gold">{transferDrafts.length} {transferDrafts.length === 1 ? 'Transfer Draft' : 'Transfer Drafts'}</Badge>}
          <ChevronRight size={17} />
        </button>
        <div className="website-toolbar" aria-label="Website filters">
          <label className="website-search"><Search size={16} /><input aria-label="Search websites" placeholder="Search websites" value={query} onChange={(e) => filter('q', e.target.value)} /></label>
          <select aria-label="Status" value={status} onChange={(e) => filter('status', e.target.value)}><option value="">All Status</option>{statuses.map((value) => <option key={value}>{value}</option>)}</select>
          <select aria-label="Domains" value={domain} onChange={(e) => filter('domain', e.target.value)}><option value="">All Domains</option>{domains.map((value) => <option key={value}>{value}</option>)}<option value="none">Domain not added</option></select>
          <select aria-label="Keywords" value={keywordFilter} onChange={(e) => filter('keyword', e.target.value)}><option value="">All Keywords</option>{keywordOptions.map((value) => <option key={value}>{value}</option>)}</select>
          <div className="website-view"><ViewToggle value={view} onChange={(value) => filter('view', value)} /></div>
          <label className="website-sort"><ArrowUpDown size={14} /><span>Sort by</span><select aria-label="Sort by" value={sort} onChange={(e) => filter('sort', e.target.value)}><option value="rank">Keywords</option><option value="name">Name</option><option value="calls">Calls this month</option></select></label>
        </div>
      </section>
      {websiteSnapshot && <div className="muted website-data-source">HQ snapshot · {new Date(websiteSnapshot.capturedAt).toLocaleString()} · {websiteSnapshot.callFire ? `Airtable and ${websiteSnapshot.data.calls.length} CallFire records` : 'Airtable sites and rankings'}</div>}
      <div className={`website-collection-results ${view}`}>
        {rows.map(({ site, keyword, months, hasCalls }) => (
          <WebsiteCard key={site.id} {...{ site, keyword, months, hasCalls, rankStatus, callStatus }} inTransfer={sitesInTransfer.has(site.id)}
            onEdit={() => open({ ...site })} onPreview={() => setPreview(site)} onClone={() => open({ ...blank, name: `${site.name} Copy`, status: 'Planned', note: site.note, source: site.name })} />
        ))}
      </div>
      {!rows.length && <div className="card muted">{websites.length ? 'No websites match these filters.' : 'Create your first website to start the collection.'}</div>}
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.source ? `Clone ${form.source}` : form?.id ? `Quick Edit · ${websites.find((site) => site.id === form.id)?.name || 'Website'}` : 'Create New Website'}>
        {form && (
          <form className="form" onSubmit={save}>
            {form.source && <p className="muted">Start a separate website record with its own name, domain and repo. Add city-specific content and a tracking number before publishing.</p>}
            <label>Name
              <input required maxLength={200} value={form.name} onChange={set('name')} placeholder="Lux Connoisseurs" />
            </label>
            <label>Web address
              <input value={form.url} onChange={set('url')} placeholder="mysite.com" />
            </label>
            <label>Status
              <select value={form.status} onChange={set('status')}>{(SITE_STATUSES.includes(form.status) ? SITE_STATUSES : [form.status, ...SITE_STATUSES]).map((s) => <option key={s}>{s}</option>)}</select>
            </label>
            <label>GitHub repo (optional)
              <input value={form.repo} onChange={set('repo')} placeholder="Jusharra/my-site" />
            </label>
            <label>Note (optional)
              <textarea rows={3} maxLength={5000} value={form.note} onChange={set('note')} />
            </label>
            <label className="check"><input type="checkbox" checked={form.counts} onChange={set('counts')} /> Counts toward my {GOAL} sites</label>
            <p className="muted">{live ? 'Saves to Airtable.' : 'Changes stay in this preview session.'}</p>
            {err && <div className="err">{err}</div>}
            <div className="row">
              <button className="btn" disabled={busy}>{busy ? 'Saving…' : form.source ? 'Save clone draft' : 'Save website'}</button>
              {form.id && <button type="button" className="btn ghost" disabled={busy} onClick={() => { setDoomed(websites.find((site) => site.id === form.id)); setForm(null); setErr('') }}>Delete website</button>}
            </div>
          </form>
        )}
      </Modal>
      <Modal open={!!preview} onClose={() => setPreview(null)} title={preview ? `Preview · ${preview.name}` : 'Website preview'} wide>
        {preview && <div className="form">
          {previewUrl ? <>
            <div className="rowline"><span className="muted">{siteDomain(preview)}</span><a className="btn ghost" href={previewUrl} target="_blank" rel="noreferrer">Open website ↗</a></div>
            <iframe className="website-preview-frame" src={previewUrl} title={`${preview.name} website preview`} sandbox="allow-scripts" referrerPolicy="no-referrer" />
            <p className="muted">If the embedded preview is blank, use Open website.</p>
          </> : <><WebsiteThumbnail site={preview} large /><p className="muted">Add a web address to preview this site.</p></>}
        </div>}
      </Modal>
      <Modal open={transferOpen} onClose={() => setTransferOpen(false)} title="Website Transfers" wide>
        {transferDrafts.length ? <div className="website-transfer-list">{transferDrafts.map((site) => (
          <div className="rowline" key={site.id}><div><strong>{site.name}</strong><small>Outgoing · Draft</small></div><button type="button" className="btn ghost" onClick={() => cancelTransferDraft(site.id)}>Cancel transfer</button></div>
        ))}</div> : <p className="muted">No transfer drafts.</p>}
        <form className="form website-transfer-form" onSubmit={addTransferDraft}>
          <label>Website<select value={transferSite} onChange={(e) => setTransferSite(e.target.value)} required>
            <option value="">Choose a website</option>
            {availableForTransfer.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}
          </select></label>
          <button className="btn ghost" disabled={!transferSite}>Start outgoing draft</button>
          <p className="muted">Drafts stay in this browser tab. Your website stays accessible from its dashboard.</p>
        </form>
        {transferNotice && <p role="status" className="muted">{transferNotice}</p>}
      </Modal>
      <Modal open={!!doomed} onClose={() => setDoomed(null)} title={`Delete ${doomed?.name}?`}>
        {doomed && (
          <div className="form">
            <p>{live ? 'This removes it from HQ and from your Airtable Sites table. The website itself and its GitHub repo stay as they are.' : 'This removes the record from this preview session.'}</p>
            {live && !!doomed.territories && <p>Its {doomed.territories} {doomed.territories === 1 ? 'territory stays' : 'territories stay'} in Airtable but will no longer be linked to a website.</p>}
            {err && <div className="err">{err}</div>}
            <button className="btn" disabled={busy} onClick={remove}>{busy ? 'Deleting…' : 'Delete website'}</button>
            <button className="btn ghost" onClick={() => setDoomed(null)}>Keep it</button>
          </div>
        )}
      </Modal>
    </div>
  )
}
