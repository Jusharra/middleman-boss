import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Check, FileText, Globe, Laptop, Settings2, Smartphone } from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Badge, Modal, PageHead } from '../components/ui'
import WebsiteForm from '../components/WebsiteForm'
import SiteCityPanel from '../components/SiteCityPanel'
import { SiteRequest } from '../components/WebsiteRequests'
import SiteDetailsPanel, { SiteNap, SitePhones } from '../components/SiteDetailsPanel'
import LaunchTracker, { showSection } from '../components/LaunchTracker'
import { SiteColors, SitePhotos } from '../components/SiteLookPanel'
import { useAuth } from '../lib/auth'
import { useData } from '../lib/data'
import { cityPage, cityProblems, citySwaps, colorPairs, detailSwaps, editKey, editProblem, framePage, goodPhone, holesIn, inSection, napOf, napProblem, napSocial, pageName, prettyPhone, samePhone, servicePages, shown } from '../lib/siteEditor'
import { ProjectsPanel, ReviewsPanel } from '../components/ProofPanel'
import { WebsiteDriveProvider } from '../components/WebsiteDrive'
import { AddPages, BrandFacts, LiveSeo, NewPageFields, WritePages } from '../components/SitePagesPanel'
import { blankPlan, livePage, MAX_NEW, newPages, pageData, planState, planView, withoutLive } from '../lib/livePages'
import MenuSelect from '../components/MenuSelect'
import { autoTone, liveTree, MENU_STYLE, MENUS, renderMenu } from '../lib/menus'
import { factsBlock, PROOF_STYLE, proofProblem, reviewBlock, workBlock, workOn } from '../lib/proof'
import { sitePhases } from '../lib/launchTracker'
import { local } from '../lib/store'
import { socialList } from '../lib/social'
import './websiteBuilder.css'

// The same sections as the Website Builder, plus what only a live site has.
const sections = [['write', 'Write pages'], ['brand', 'Brand facts'], ['homepage', 'Homepage'], ['style', 'Site style'], ['details', 'Business details'], ['services', 'Services'], ['locations', 'Locations'], ['articles', 'Guides'], ['extra', 'Other pages'], ['content', 'Page content'], ['faq', 'FAQs'], ['proof', 'Photos & proof'], ['calls', 'Calls & quotes'], ['search', 'Title & description'], ['seo', 'SEO check'], ['changes', 'Changes']]
const withText = ['homepage', 'content', 'faq', 'proof', 'calls', 'search']
const hints = { search: 'The title and description Google can show for this page.', faq: 'Questions and answers on this page.', proof: 'Reviews and projects on this page.', calls: 'Buttons and form words on this page.' }
const none = { search: 'This page’s title and description are made by the site’s code, so they can’t be changed here.', faq: 'HQ found no questions on this page. Pick another page above.', proof: 'HQ found no reviews or projects on this page.', calls: 'HQ found no button or form words on this page that can be changed.' }
const empty = { edits: {}, city: null, phones: {}, words: [], colors: {}, photos: {}, nap: null, proof: null, drive: {}, plan: null, menu: '' }

async function ask(url, body) {
  const response = await fetch(url, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw Object.assign(new Error(data?.error || 'HQ did not answer. Try again in a minute.'), { reconnect: data?.reconnect })
  return data
}

function readWork(key) {
  try {
    const saved = JSON.parse(local.get(key) || 'null')
    return saved?.edits ? { ...empty, ...saved } : empty
  } catch { return empty }
}

export default function SiteEditor() {
  const { siteId } = useParams()
  // Each website keeps its own unpublished changes.
  return <Editor key={siteId} siteId={siteId} />
}

function Editor({ siteId }) {
  const storageKey = `hq-site-editor:${siteId}`
  const { websites, niches } = useData()
  const { demoMode } = useAuth()
  const [params, setParams] = useSearchParams()
  const website = websites.find((item) => item.id === siteId)
  const [work, setWork] = useState(() => readWork(storageKey))
  const [path, setPath] = useState(() => params.get('page') || '/')
  const [turn, setTurn] = useState(0)
  const [page, setPage] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(() => ({ connected: 'GitHub is connected. You can publish now.', failed: 'GitHub was not connected. Use the same GitHub account you signed in to HQ with.' })[params.get('github')] || '')
  const [section, setSection] = useState(() => params.get('github') ? 'changes' : sections.some(([id]) => id === params.get('section')) ? params.get('section') : path === '/' ? 'homepage' : 'content')
  const [picked, setPicked] = useState('')
  const [device, setDevice] = useState('desktop')
  const [asCity, setAsCity] = useState(false)
  const [confirm, setConfirm] = useState('')
  const navigate = useNavigate()
  // Without an address and a repo there is no page to open, so start with the details.
  const [details, setDetails] = useState(() => !!website && !(website.url && (website.repo || website.hosted)))
  const [busy, setBusy] = useState(false)
  const frame = useRef(null)
  const [frameReady, setFrameReady] = useState(0)
  const jump = useRef(false)
  const [words, setWords] = useState('')
  const { edits, city, phones, words: swaps, colors, photos, nap, proof, drive, plan, menu } = work
  // The new photos themselves are kept by HQ. This tab only holds copies to show.
  const [shots, setShots] = useState({})
  const [pickedPhoto, setPickedPhoto] = useState('')

  // What the launch tracker needs besides the open page: the home page, and where form requests go.
  const [home, setHome] = useState(null)
  const [forms, setForms] = useState(null)

  useEffect(() => { local.set(storageKey, JSON.stringify(work)) }, [storageKey, work])
  useEffect(() => { if (params.get('github')) setParams({}, { replace: true }) }, [params, setParams])

  useEffect(() => {
    const kept = readWork(storageKey)
    const jobs = (kept.proof?.projects || []).flatMap((item) => [item.before, item.after]).filter((src) => src.startsWith('hq-photo:')).map((ref) => [ref, { ref }])
    for (const [id, { ref }] of [...Object.entries(kept.photos), ...jobs]) ask(`/api/site-drafts?photo=${encodeURIComponent(ref)}`).then(({ data }) => setShots((old) => ({ [id]: data, ...old })), () => {})
  }, [storageKey])

  useEffect(() => {
    if (!website || demoMode) return
    let current = true
    setLoading(true)
    setError('')
    ask(`/api/site-editor?${new URLSearchParams({ site: siteId, path })}`)
      .then((data) => { if (current) { setPage(data); setPicked(''); if (path === '/') setHome(data) } })
      .catch((failure) => { if (current) setError(failure.message) })
      .finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [siteId, path, turn, demoMode, !website])

  // New pages, not live yet. `fresh` is the one that is open.
  const [fresh, setFresh] = useState('')
  const [shell, setShell] = useState(null)
  const niche = niches.find((item) => item.siteId === siteId)
  const site = page?.proof.site || siteId
  const liveServices = useMemo(() => page ? servicePages(page.pages, page.cities).filter((at) => at.split('/').filter(Boolean).length < 4).slice(0, 60).map((at) => ({ path: at, title: pageName(at.replace(/^\/services?\//i, '/')).replace(/^./, (letter) => letter.toUpperCase()) })) : [], [page?.pages, page?.cities])
  const factsNow = proof?.facts || page?.proof.facts || {}
  const basePlan = (old) => ({ ...(old || blankPlan(siteId, { keyword: niche?.name || '', city: page?.cities?.model?.state ? page.cities.model.name : '', state: page?.cities?.model?.state || '' })) })
  const wide = (old) => ({ ...planView(basePlan(old.plan), { name: website?.name || '', services: liveServices }), brand: old.proof?.facts || page?.proof.facts || {} })
  const view = page ? wide(work) : null
  const setView = (update) => setWork((old) => ({ ...old, plan: withoutLive(typeof update === 'function' ? update(wide(old)) : update) }))
  const made = useMemo(() => view ? newPages(view, page.pages) : [], [plan, page, factsNow]) // eslint-disable-line react-hooks/exhaustive-deps
  const open = made.find((item) => item.id === fresh)
  const planned = view ? planState(view, made) : { empty: [], waiting: [], ready: [] }
  const sending = planned.ready.slice(0, MAX_NEW)
  // '' keeps the menu as it is, 'site' goes back to the website's own.
  const front = page?.path === '/' ? page : home
  const tree = useMemo(() => front ? liveTree(front.html, front.pages, { service: liveServices.map((item) => item.path), cities: front.cities?.mode === 'pages' ? [] : (front.cities?.cities || []).flatMap((item) => front.pages.filter((at) => item.slug && at.split('/').includes(item.slug))), made: sending, nameOf: pageName }) : null, [front, liveServices, plan]) // eslint-disable-line react-hooks/exhaustive-deps
  const menuKind = menu && menu !== 'site' ? menu : menu ? '' : page?.menu?.style || ''
  const menuTone = page?.menu?.tone || autoTone(siteId)
  // New pages go in the menu too, where HQ makes the menu.
  const menuGoes = Boolean(menu || (sending.length && page?.menu?.style)) && Boolean(tree)
  const menuHtml = useMemo(() => tree && menuKind && (menu || !page?.menu?.own) ? `<style>${MENU_STYLE}[data-hq-old]{display:none!important}</style>${renderMenu({ style: menuKind, tone: menuTone }, tree)}` : null, [tree, menu, menuKind, menuTone, page?.menu])
  const needShell = Boolean(open) && !shell
  useEffect(() => {
    if (!needShell) return
    let current = true
    ask('/api/site-editor', { action: 'shell', site: siteId }).then((data) => { if (current) setShell(data.shell) }, (failure) => { if (current) setError(failure.message) })
    return () => { current = false }
  }, [needShell, siteId])

  const opened = !!page
  useEffect(() => {
    if (!opened || demoMode) return
    let current = true
    if (!home) ask(`/api/site-editor?${new URLSearchParams({ site: siteId, path: '/' })}`).then((data) => { if (current) setHome((old) => old || data) }, () => {})
    ask('/api/site-forms').then(({ sites }) => { if (current) setForms((old) => old || sites?.find((item) => item.id === siteId && (item.on || item.forms > 0)) || null) }, () => {})
    return () => { current = false }
  }, [siteId, demoMode, opened])

  const freshHtml = useMemo(() => open && shell ? livePage(shell, { ...pageData(view, open, sending), intro: view.pageContent?.[open.id]?.intro?.trim() || 'This page is empty. Write it under Write pages, or type it in Page content.' }) : '', [open, shell, plan]) // eslint-disable-line react-hooks/exhaustive-deps
  const html = useMemo(() => !page ? '' : fresh ? freshHtml && framePage(freshHtml.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '').replace(/<head>/i, `<head><base href="${page.url}">`)) : framePage(page.html), [page, fresh, freshHtml])
  const byPages = page?.cities?.mode === 'pages'
  const onModelPage = !!page?.cities && (byPages ? page.cities.pages.includes(page.file) : page.path.split('/').includes(page.cities.model.slug))
  const showCity = asCity && !!city && onModelPage

  useEffect(() => {
    const receive = (event) => {
      if (event.source !== frame.current?.contentWindow || !event.data?.siteEditor) return
      if (event.data.kind === 'ready') setFrameReady((count) => count + 1)
      if (event.data.kind === 'pick') {
        setPicked(event.data.id)
        setNotice('')
        setSection((old) => withText.includes(old) && old !== 'search' ? old : 'content')
      }
      if (event.data.kind === 'photo') {
        setPickedPhoto(event.data.id)
        setNotice('')
        setSection('proof')
      }
      // Words the site fills in by itself, such as a number or a city, are changed for the whole site.
      if (event.data.kind === 'locked' && event.data.text) {
        setNotice('')
        const phone = /\d{3}\D{0,3}\d{4}/.test(event.data.text)
        setWords(phone ? '' : event.data.text)
        setSection(phone ? 'calls' : 'details')
      }
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [])

  const facts = page && napOf(page, work, website.name)
  // A logo that the site's build gives a new name each time can't be used in a block. The name is used instead.
  const logo = useMemo(() => {
    const top = page?.images.find((image) => image.top && image.file)
    return top ? `/${top.file.replace(/^(?:public|static)\//, '')}`.replace(/^\/src\/.*/, '') : ''
  }, [page])
  const proofHtml = useMemo(() => {
    if (!page || !proof) return null
    const at = page.path.replace(/index\.html?$/i, '').replace(/\.html?$/i, '').replace(/\/$/, '') || '/'
    const jobs = workOn(proof.projects, at)
    const blocks = (jobs.length ? workBlock(jobs, { brand: facts.name, site, logo, home: at === '/', photo: (src) => shots[src] || src }) : '') + (at === '/' ? reviewBlock(proof.reviews, proof.place, { brand: facts.name }) + factsBlock(proof.facts || {}, { brand: facts.name, className: '' }) : '')
    return blocks && `<style>${PROOF_STYLE}</style>${blocks}`
  }, [page, proof, shots, facts?.name, site, logo])

  useEffect(() => {
    if (!page || !frameReady) return
    if (fresh) { frame.current?.contentWindow?.postMessage({ texts: {}, swaps: [], selected: '', colors: [], photos: {}, menu: menuHtml }, '*'); return }
    const texts = {}
    const copied = showCity ? Object.fromEntries(page.cities.fields.map((field) => [`${field.file || page.cities.file}:${field.start}`, field])) : {}
    for (const field of page.fields) {
      const fromCity = field.places.map(({ file, start }) => copied[`${file}:${start}`]).find(Boolean)
      if (fromCity && city.values[fromCity.id]) texts[field.id] = city.values[fromCity.id]
      else if (edits[editKey(field)]) texts[field.id] = shown(edits[editKey(field)].value, field)
    }
    const now = napOf(page, { nap, phones, words: swaps }, '')
    const all = [...(nap?.email && page.nap.email ? [[page.nap.email, nap.email]] : []), ...(showCity ? citySwaps(page.cities, city) : []), ...detailSwaps(page, { phones, words: swaps })]
    frame.current?.contentWindow?.postMessage({ texts, swaps: all, selected: picked, jump: jump.current, colors: colorPairs(colors), photos: shots, proof: proofHtml, menu: menuHtml, nap: nap && { ...now, social: napSocial(now, page), path: page.path, contact: page.nap.contact, newEmail: !page.nap.email, newPhone: !page.phones.length } }, '*')
    jump.current = false
  }, [page, frameReady, edits, city, phones, swaps, picked, showCity, colors, shots, nap, proofHtml, menuHtml, fresh])

  useEffect(() => {
    if (!picked || !page) return
    const field = page.fields.find((item) => item.id === picked)
    // Words outside this section open in Page content, where every text is.
    if (field && withText.includes(section) && !inSection(field, section)) setSection('content')
    else document.getElementById(`field-${picked}`)?.focus()
  }, [picked, section, page])
  useEffect(() => { if (pickedPhoto && section === 'proof') document.getElementById(`photo-${pickedPhoto}`)?.scrollIntoView({ block: 'nearest' }) }, [pickedPhoto, section])

  if (!website) return <div className="card"><p>Website not found.</p><Link className="link" to="/websites">Back to Websites</Link></div>

  const fields = page?.fields.filter((field) => inSection(field, section)) || []
  const changed = Object.entries(edits)
  const numbers = Object.entries(phones)
  const business = page && napOf(page, work, website.name)
  const napWrong = nap && business ? napProblem(business, page) : ''
  const proofWrong = proof ? proofProblem(proof) : ''
  const problems = [napWrong, proofWrong, ...swaps.filter((item) => !item.to.trim()), ...changed.map(([, edit]) => editProblem(edit)), ...numbers.filter(([, item]) => !goodPhone(item.to))].filter(Boolean)
  const paints = Object.entries(colors)
  const pictures = Object.entries(photos)
  const count = changed.length + numbers.length + swaps.length + paints.length + pictures.length + (nap ? 1 : 0) + (proof ? 1 : 0) + (menu ? 1 : 0) + sending.length
  const total = count + (city?.approved ? 1 : 0)
  const setPhone = (phone, to) => setWork((old) => {
    const { [phone.key]: gone, ...rest } = old.phones
    return { ...old, phones: to === null || samePhone(to) === phone.digits ? rest : { ...rest, [phone.key]: { from: phone.digits, city: phone.city, label: phone.label, shown: phone.shown, to } } }
  })
  const setColor = (from, to) => setWork((old) => { const { [from]: gone, ...rest } = old.colors; return { ...old, colors: to === from ? rest : { ...rest, [from]: to } } })
  const setPhoto = ({ id, file = '', link = '' }, next, data) => {
    setWork((old) => { const { [id]: gone, ...rest } = old.photos; return { ...old, photos: next ? { ...rest, [id]: { file, link, ...next } } : rest } })
    setShots((old) => { const { [id]: gone, ...rest } = old; return data ? { ...rest, [id]: data } : rest })
  }
  const proofNow = proof || (page && { reviews: page.proof.reviews, place: page.proof.place, projects: page.proof.projects, facts: page.proof.facts })
  const setProof = (key) => (update) => setWork((old) => {
    const now = old.proof || { reviews: page.proof.reviews, place: page.proof.place, projects: page.proof.projects, facts: page.proof.facts }
    return { ...old, proof: { ...now, [key]: update(now[key]) } }
  })
  const keepPhoto = async (data) => {
    const { ref } = await ask('/api/site-drafts', { action: 'photo', data })
    setShots((old) => ({ ...old, [ref]: data }))
    return ref
  }
  const places = page ? [...page.proof.spots.map((at) => ({ id: at, label: pageName(at) })), ...sending.map((item) => ({ id: item.path.replace(/\/$/, ''), label: `${item.label} (new)` }))] : []
  // Google Drive keeps one folder per website, as in the Website Builder.
  const folder = { id: siteId, name: website.name, driveAssets: drive }
  const setFolder = (update) => setWork((old) => ({ ...old, drive: update({ id: siteId, name: website.name, driveAssets: old.drive }).driveAssets }))
  // Typing the old words back is no change at all.
  const setNap = (part) => setWork((old) => {
    const next = { ...old.nap, ...part }
    for (const key of Object.keys(next)) if (next[key] === (key === 'name' ? website.name : page.nap[key])) delete next[key]
    return { ...old, nap: Object.keys(next).length ? next : null }
  })
  // Each section opens where its words are: Homepage on the home page, the rest on the page you have open.
  const openSection = (id) => { if (!['content', 'write', 'services', 'locations', 'articles', 'extra', 'seo'].includes(id)) setFresh(''); setPicked(''); setPickedPhoto(''); setSection(id); if (id === 'homepage') { setAsCity(false); setPath('/') } }
  const openFresh = (id) => { setFresh(id); setAsCity(false); setNotice('') }
  const openStep = ({ section: next, path: at }) => { openSection(next); if (at) { setAsCity(false); setPath(at) } showSection() }
  const { phases } = page ? sitePhases(page, { business, home, forms, changes: total, city, made, planned, facts: factsNow }) : {}
  const setSwaps = (list) => setWork((old) => ({ ...old, words: list }))
  const setCity = (update) => setWork((old) => ({ ...old, city: typeof update === 'function' ? update(old.city) : update }))
  const edit = (field, value) => setWork((old) => {
    const key = editKey(field)
    const { [key]: gone, ...rest } = old.edits
    return { ...old, edits: value === field.text ? rest : { ...rest, [key]: { places: field.places, was: field.text, value, page: page.path } } }
  })
  const undoEdit = (key) => setWork((old) => { const { [key]: gone, ...rest } = old.edits; return { ...old, edits: rest } })
  const connect = () => { window.location.assign(`/api/auth/publish?site=${siteId}`) }

  async function send(action) {
    setBusy(true)
    setError('')
    try {
      await ask('/api/site-editor', action === 'undo' ? { action, site: siteId } : {
        action, site: siteId, edits: changed.map(([, { places, was, value }]) => ({ places, was, value })),
        phones: numbers.map(([, item]) => ({ from: item.from, to: item.to, city: item.city })), words: swaps,
        colors: paints.map(([from, to]) => ({ from, to })), photos: pictures.map(([, { file, link, ref }]) => ({ file, link, ref })), nap: nap ? business : null,
        menu: menuGoes ? menuKind ? { style: menuKind, tone: menuTone, tree } : { style: '' } : null,
        made: sending.map((item) => pageData(view, item, sending)),
        // The home page links to new pages, so its blocks go along with them.
        proof: (proof || sending.length > 0) && { ...proofNow, brand: business.name, site, logo, sitePages: page.pages },
        city: city?.approved ? { name: city.name, state: city.state, phone: city.phone, areas: city.areas, values: city.values, confirmed: city.confirmed } : null,
      })
      if (action === 'publish') {
        const gone = new Set(sending.map((item) => item.id))
        setFresh('')
        setWork((old) => ({ ...empty, plan: old.plan && { ...old.plan, services: old.plan.services.filter((item) => !gone.has(item.id)), extraPages: old.plan.extraPages.filter((item) => !gone.has(item.id)), locations: old.plan.locations.filter((item) => !gone.has(item.id)) }, city: old.city?.approved ? null : old.city }))
        setAsCity(false)
        setShots({})
      }
      setNotice(action === 'undo' ? 'Undone. Your site is rebuilding, which usually takes a minute or two.' : 'Published. Your site is rebuilding, which usually takes a minute or two. Reload this page after that to keep editing.')
    } catch (failure) {
      setError(failure.message)
      if (failure.reconnect) setPage((old) => old && { ...old, connected: false })
    } finally {
      setBusy(false)
      setConfirm('')
    }
  }

  return (
    <div className="builder">
      <Link className="website-back" to={`/websites/${siteId}`}><ArrowLeft size={16} /> {website.name}</Link>
      <PageHead title={`Quick Edit · ${website.name}`} sub="Click any words on your site to change them. Nothing goes live until you publish.">
        <Badge tone={total ? 'gold' : 'gray'}>{total ? `${total} unpublished ${total === 1 ? 'change' : 'changes'}` : 'No changes'}</Badge>
        <button className="btn ghost builder-icon-button" onClick={() => setDetails(true)}><Settings2 size={15} /> Site details</button>
        {website.url && <a className="btn ghost builder-icon-button" href={website.url} target="_blank" rel="noreferrer"><Globe size={15} /> Live site</a>}
      </PageHead>
      {error && <p className="err" role="alert">{error} {!page && !loading && <button className="btn ghost" onClick={() => setTurn((count) => count + 1)}>Try again</button>}</p>}
      {notice && <p className="card builder-notice" role="status">{notice}</p>}
      {demoMode && <p className="card">Sign in to HQ to open your live website here.</p>}
      {!page && loading && <p className="muted">Opening {website.name}…</p>}
      {page && <>
        <LaunchTracker phases={phases} go={openStep} status={total ? `This website is live. ${total} ${total === 1 ? 'change is' : 'changes are'} waiting to be published.` : 'This website is live. Keep adding what is missing, one step at a time.'} />
        <WebsiteDriveProvider draft={folder} setDraft={setFolder}>
        <div className="builder-toolbar card">
          <div><h3>{open ? open.label : pageName(page.path)}</h3><p className="muted">{open ? 'New page, not live yet' : loading ? 'Opening page…' : `${page.fields.length} texts you can edit on this page`}</p></div>
          <label className="builder-page-select"><FileText size={15} /><select aria-label="Page to edit" value={open ? `new:${open.id}` : path} onChange={(event) => { const next = event.target.value; if (next.startsWith('new:')) { openFresh(next.slice(4)); if (!['seo', 'write'].includes(section)) setSection('content'); return } setFresh(''); setPath(next); if (section === 'homepage' && next !== '/') setSection('content') }}>
            {!page.pages.includes(path) && <option value={path}>{pageName(path)}</option>}
            {page.pages.map((item) => <option key={item} value={item}>{pageName(item)}</option>)}
            {made.length > 0 && <optgroup label="New, not live yet">{made.map((item) => <option key={item.id} value={`new:${item.id}`}>{item.label}</option>)}</optgroup>}
          </select></label>
          <div className="toggle builder-devices" aria-label="Preview device">
            <button aria-pressed={device === 'desktop'} className={device === 'desktop' ? 'on' : ''} onClick={() => setDevice('desktop')}><Laptop size={16} /> Desktop</button>
            <button aria-pressed={device === 'mobile'} className={device === 'mobile' ? 'on' : ''} onClick={() => setDevice('mobile')}><Smartphone size={16} /> Mobile</button>
          </div>
          <button className="btn" onClick={() => setSection('changes')}>Review changes</button>
        </div>
        <div className="builder-workspace">
          <aside className="card builder-fields"><nav aria-label="Edit website sections">
            {sections.map(([id, label]) => <button key={id} aria-pressed={section === id} className={section === id ? 'active' : ''} onClick={() => openSection(id)}>{label}{id === 'changes' && total ? ` (${total})` : ''}</button>)}
          </nav><div className="form builder-form">
            {section === 'write' && <WritePages view={view} setView={setView} pages={made} open={(id) => { openFresh(id); setSection('content') }} go={openSection} />}
            {section === 'brand' && <BrandFacts facts={factsNow} setFacts={(next) => setProof('facts')(() => next)} />}
            {section === 'articles' && <AddPages kind="article" {...{ view, setView, niche }} pages={made} open={openFresh} current={fresh} />}
            {section === 'extra' && <><p className="muted">Any page that is not a service or a city, such as Financing, Pricing or About us.</p><AddPages kind="extra" {...{ view, setView, niche }} pages={made} open={openFresh} current={fresh} /></>}
            {section === 'seo' && <LiveSeo key={open?.id || page.path} html={open ? freshHtml : page.html} path={open?.path || page.path} name={open ? open.label : pageName(page.path)} city={page.path === '/' || open ? view.city : ''}
              guess={open ? (['extra', 'article'].includes(open.group) ? open.extra.title : open.service?.title || view.keyword) : page.path === '/' ? view.keyword || page.fields.find((field) => field.kind === 'title')?.text.split(/[|–-]/)[0].trim() || '' : pageName(page.path.replace(/^\/services?\//i, '/')).split(' / ').at(-1)}
              go={(next) => openSection(open ? 'content' : next === 'content' && page.path === '/' ? 'homepage' : next)} />}
            {section === 'content' && open && <NewPageFields view={view} setView={setView} page={open} />}
            {section === 'style' && <>
              <MenuSelect value={menu === 'site' ? '' : menu || page.menu.style} automatic={page.menu.own ? 'As it is now' : 'The website’s own menu'} onChange={(next) => setWork((old) => ({ ...old, menu: next === page.menu.style ? '' : next || (page.menu.own || !page.menu.style ? '' : 'site') }))} />
              <SiteColors colors={page.colors} changes={colors} setColor={setColor} />
            </>}
            {section === 'services' && <>
              <p className="muted">Open a service to change its page.</p>
              <ul className="builder-location-list">{servicePages(page.pages, page.cities).slice(0, 80).map((item) => <li key={item}>
                <button className="btn ghost" aria-pressed={path === item} onClick={() => { setFresh(''); setAsCity(false); setPath(item); setSection('content') }}>{pageName(item.replace(/^\/services?\//i, '/'))}</button>
              </li>)}</ul>
              {!servicePages(page.pages, page.cities).length && <p className="muted">This site has no separate service pages. Its services are in the words on the Homepage.</p>}
              <AddPages kind="service" {...{ view, setView, niche }} pages={made} open={openFresh} current={fresh} />
            </>}
            {section === 'proof' && <>
              {places.length > 0 ? <>
                <ProjectsPanel projects={proofNow.projects} pages={places} site={site} setProjects={setProof('projects')} shown={shots} keepPhoto={keepPhoto} />
                <ReviewsPanel reviews={proofNow.reviews} place={proofNow.place} brand={business.name} setReviews={setProof('reviews')} setPlace={(next) => setProof('place')(() => next)} />
                {proofWrong && <p className="err" role="alert">{proofWrong}</p>}
              </> : <p className="muted">HQ could not find where this website’s pages end, so it can’t add reviews or jobs to it yet.</p>}
              <p className="muted">Photos on this page. A new photo replaces the old one everywhere the site uses it.</p>
              <SitePhotos images={page.images.filter((image) => !image.top)} photos={photos} shown={shots} setPhoto={setPhoto} picked={pickedPhoto} empty="HQ found no photo on this page that can be replaced." />
            </>}
            {section === 'calls' && <SitePhones page={page} phones={phones} setPhone={setPhone} />}
            {withText.includes(section) && !open && <>
              {hints[section] && <p className="muted">{hints[section]}</p>}
              {!fields.length && <p className="muted">{none[section] || 'This page has no text that can be changed here.'}</p>}
              {fields.map((field) => {
                const change = edits[editKey(field)]
                const value = change?.value ?? field.text
                const names = holesIn(field.text)
                return <div className="builder-text" key={field.id}>
                  <label htmlFor={`field-${field.id}`}>{{ title: 'Title', description: 'Description', heading: 'Heading' }[field.kind] || 'Text'}{change && <span className="builder-success"><Check size={12} /> Changed</span>}</label>
                  <textarea id={`field-${field.id}`} rows={Math.min(7, Math.ceil(value.length / 32) || 1)} value={value}
                    onFocus={() => { if (picked !== field.id) { jump.current = true; setPicked(field.id) } }} onChange={(event) => edit(field, event.target.value)} />
                  {picked === field.id && names.length > 0 && <small className="muted">Keep {names.join(' and ')}. On this page it shows “{field.fills.join('”, “')}”. This text is shared by every page that uses it.</small>}
                  {picked === field.id && field.places.length > 1 && <small className="muted">These words are used in {field.places.length} places. All of them change together.</small>}
                  {change && editProblem(change) && <small className="err">{editProblem(change)}</small>}
                </div>
              })}
            </>}
            {section === 'details' && <SiteNap website={website} page={page} value={business} problem={napWrong} setNap={setNap} phones={phones} setPhone={setPhone} words={swaps} setWords={setSwaps} />}
            {section === 'details' && <SiteRequest siteId={siteId} onSite={(site) => setForms(site.on || site.forms > 0 ? site : null)} />}
            {section === 'details' && <SiteDetailsPanel page={page} words={swaps} setWords={setSwaps} picked={words}
              check={(from, to) => ask('/api/site-editor', { action: 'count', site: siteId, from, to })} />}
            {section === 'details' && <section className="builder-service"><h4>Logo and menu pictures</h4>
              <SitePhotos images={page.images.filter((image) => image.top)} photos={photos} shown={shots} setPhoto={setPhoto} picked={pickedPhoto} empty="HQ found no logo picture at the top of this page. It may be plain words or a drawing in the code." />
              <button type="button" className="builder-jump" onClick={() => setSection('calls')}>Phone numbers are in Calls & quotes</button>
            </section>}
            {section === 'locations' && (page.cities
              ? <SiteCityPanel site={website.name} cities={page.cities} city={city} setCity={setCity} ask={(body) => ask('/api/site-editor', body)} openCity={showCity ? '' : page.cities.cities.find((item) => page.path.split('/').includes(item.slug))?.slug}
                onOpen={(slug) => { setAsCity(false); setPath(cityPage(page.pages, slug)) }}
                previewing={showCity} onPreview={() => {
                  setAsCity(true)
                  if (!onModelPage) setPath(byPages ? '/' : page.cities.preview || cityPage(page.pages, page.cities.model.slug))
                }} />
              : <><p className="muted">Each city gets its own page.</p><AddPages kind="location" {...{ view, setView, niche }} pages={made} open={openFresh} current={fresh} /></>)}
            {section === 'changes' && <>
              {!count && !city && <p className="muted">Nothing to publish yet. Click words on the page to change them.</p>}
              {changed.map(([key, item]) => <div className="builder-change" key={key}>
                <button className="link" onClick={() => { setAsCity(false); setPath(item.page) }}>{pageName(item.page)}</button>
                <p><del>{item.was}</del></p><p>{item.value}</p>
                {editProblem(item) && <small className="err">{editProblem(item)}</small>}
                <button className="btn ghost" aria-label={`Discard change to ${item.was.slice(0, 40)}`} onClick={() => undoEdit(key)}>Discard</button>
              </div>)}
              {numbers.map(([key, item]) => <div className="builder-change" key={key}>
                <strong>{item.label} phone</strong><p><del>{item.shown}</del></p><p>{prettyPhone(item.to)}</p>
                {!goodPhone(item.to) && <small className="err">Enter a 10-digit phone number.</small>}
                <button className="btn ghost" onClick={() => setPhone({ key }, null)}>Discard</button>
              </div>)}
              {swaps.map((item) => <div className="builder-change" key={item.from}>
                <strong>Everywhere, {item.count} {item.count === 1 ? 'place' : 'places'}</strong><p><del>{item.from}</del></p><p>{item.to}</p>
                <button className="btn ghost" onClick={() => setSwaps(swaps.filter((other) => other !== item))}>Discard</button>
              </div>)}
              {nap && <div className="builder-change">
                <strong>Name, address, phone, email and social pages</strong><p>{[business.name, business.address, business.phone, business.email, ...socialList(business).map((item) => item.url)].filter(Boolean).join(', ')}</p>
                {napWrong && <small className="err">{napWrong}</small>}
                <button className="btn ghost" onClick={() => setWork((old) => ({ ...old, nap: null }))}>Discard</button>
              </div>}
              {made.length > 0 && <div className="builder-change">
                <strong>New pages</strong>
                {sending.map((item) => <p key={item.id}>{item.label}</p>)}
                {planned.ready.length > MAX_NEW && <p className="muted">HQ publishes {MAX_NEW} pages at a time. Publish again for the rest.</p>}
                {made.length > planned.ready.length && <p className="muted">{made.length - planned.ready.length} more {made.length - planned.ready.length === 1 ? 'page waits' : 'pages wait'} until written and checked.</p>}
                <button className="btn ghost" onClick={() => openSection('write')}>Open Write pages</button>
              </div>}
              {menu && <div className="builder-change"><strong>Menu style</strong><p>{MENUS[menu] || 'The website’s own menu'}</p><button className="btn ghost" onClick={() => setWork((old) => ({ ...old, menu: '' }))}>Discard</button></div>}
              {proof && <div className="builder-change">
                <strong>Reviews, jobs and brand facts</strong><p>{proof.reviews.length} {proof.reviews.length === 1 ? 'review' : 'reviews'}, {proof.projects.length} {proof.projects.length === 1 ? 'job' : 'jobs'}, {Object.values(proof.facts || {}).filter((text) => text.trim()).length} facts</p>
                {proofWrong && <small className="err">{proofWrong}</small>}
                <button className="btn ghost" onClick={() => setWork((old) => ({ ...old, proof: null }))}>Discard</button>
              </div>}
              {paints.map(([from, to]) => <div className="builder-change" key={from}>
                <strong>Color</strong><p><span className="builder-swatch" style={{ background: from }} /> {from} to <span className="builder-swatch" style={{ background: to }} /> {to}</p>
                <button className="btn ghost" onClick={() => setColor(from, from)}>Discard</button>
              </div>)}
              {pictures.map(([id, item]) => <div className="builder-change" key={id}>
                <strong>New photo</strong><p>{item.name}</p>
                <button className="btn ghost" onClick={() => setPhoto({ id }, null)}>Discard</button>
              </div>)}
              {city && <div className="builder-change">
                <p><strong>{city.approved ? `New city: ${city.name}, ${city.state}` : `${city.name}, ${city.state} is not approved yet`}</strong></p>
                {!city.approved && <p className="muted">It stays out until you approve it in Locations{page.cities && cityProblems(page.cities, city).length ? `. Still to do: ${cityProblems(page.cities, city).join(', ')}` : ''}.</p>}
              </div>}
              {total > 0 && <p className="muted">Words in a shared layout change on every page that uses them.</p>}
              {page.connected
                ? <button className="btn" disabled={!total || problems.length > 0 || busy} onClick={() => setConfirm('publish')}>Publish to live site</button>
                : <>
                  <button className="btn" onClick={connect}>Connect GitHub to publish</button>
                  <p className="muted">GitHub will ask you to approve HQ. The permission covers your public repos, stays in this browser for 7 days, and ends when you sign out. Your changes here are kept.</p>
                </>}
              {page.connected && <button className="btn ghost" disabled={busy} onClick={() => setConfirm('undo')}>Undo last publish</button>}
            </>}
          </div></aside>
          <div className="builder-canvas">
            <div className="builder-browser-bar"><span /><span /><span /><code>{showCity ? `Preview of ${city.name}${byPages ? '' : `, using the ${page.cities.model.name} page`}` : `${page.url.replace(/^https?:\/\//, '')}${open ? open.path : page.path}`}</code>
              {showCity && <button className="btn ghost" onClick={() => setAsCity(false)}>Close preview</button>}</div>
            <div className={`builder-frame-wrap ${device}`}><iframe ref={frame} title={`${website.name} preview`} sandbox="allow-scripts" srcDoc={html} /></div>
          </div>
        </div>
        </WebsiteDriveProvider>
      </>}
      <Modal open={details} onClose={() => setDetails(false)} title={`Site details · ${website.name}`}>
        <WebsiteForm initial={{ ...website }} onSaved={() => { setDetails(false); setTurn((count) => count + 1) }} onDeleted={() => navigate('/websites')} />
      </Modal>
      <Modal open={!!confirm} onClose={() => !busy && setConfirm('')} title={confirm === 'undo' ? 'Undo the last publish?' : `Publish to ${website.name}?`}>
        <p>{confirm === 'undo'
          ? 'This puts the live site back to how it was before the last change you published from HQ.'
          : `${[count && `${count} ${count === 1 ? 'change' : 'changes'}`, city?.approved && `new pages for ${city.name}`].filter(Boolean).join(' and ')} will go on your live site.`}</p>
        <div className="row"><button className="btn" disabled={busy} onClick={() => send(confirm)}>{busy ? 'Working…' : confirm === 'undo' ? 'Undo it' : 'Publish now'}</button><button className="btn ghost" disabled={busy} onClick={() => setConfirm('')}>Cancel</button></div>
      </Modal>
    </div>
  )
}
