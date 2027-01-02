import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, FileText, Laptop, Plus, Smartphone } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { Badge, Modal, PageHead } from '../components/ui'
import { WebsiteDriveProvider, useWebsiteDrive } from '../components/WebsiteDrive'
import WebsiteSitePreview from '../components/WebsiteSitePreview'
import WebsiteCityPanel, { CityStatus, WriteEverything } from '../components/WebsiteCityPanel'
import { ArticlesPanel, NameIdeas, SeoPanel } from '../components/WebsiteSeoPanel'
import { RequestEmail } from '../components/WebsiteRequests'
import WebsiteLaunchPanel, { PlanCities, PlanPages } from '../components/WebsiteLaunchPanel'
import { useData } from '../lib/data'
import { inboxFor } from '../lib/inbox'
import { deleteBuilderDraft, readBuilderDraft, readBuilderDrafts, writeBuilderDraft } from '../lib/builderStorage'
import { loadCities, nearby } from '../lib/cities'
import { addTowns, isHeldBack, launchCity, LOCATION_TARGET, MAX_LOCATIONS, newCity, proofGaps, removeCity, removePage } from '../lib/cityPages'
import { hqRequest, known, openFromHq, remember, saveToHq, unpack } from '../lib/draftSync'
import { MAX_SERVICES, planFor, withIds } from '../lib/nichePlans'
import { local } from '../lib/store'
import { brandFields, cloneDraft, generatedPages, generatedSiteFiles, newDraft, pagePhone, palettes, renderGeneratedPage, slugify, suggestedTemplate, templatePhoto, templates, testAttribution } from '../lib/siteGenerator'
import { webAddress } from '../lib/url'
import './websiteBuilder.css'

const storageKey = 'hq-website-builder-v1'
const sections = [['launch', 'Launch'], ['write', 'Write pages'], ['brand', 'Brand facts'], ['homepage', 'Homepage'], ['style', 'Site style'], ['details', 'Business details'], ['services', 'Services'], ['locations', 'Locations'], ['articles', 'Guides'], ['extra', 'Other pages'], ['pageContent', 'Page content'], ['faq', 'FAQs'], ['seo', 'SEO check'], ['proof', 'Photos & proof'], ['tracking', 'Calls & quotes']]
const templateCategories = ['All', 'Business', 'Layouts', 'Landing', 'Custom']
const MAX_EXTRA = 30
const blankCity = { city: '', state: '', areas: '', notes: '', servicePages: false }
const blank = { name: '', nicheId: '', city: '', state: '', keyword: '', domain: '', phone: '' }
const sampleNumber = '(803) 555-0142'
const demo = import.meta.env.MODE === 'preview'

function restoreDraft(niches) {
  try {
    const saved = JSON.parse(local.get(storageKey) || 'null')
    if (saved?.id && Array.isArray(saved.services)) return saved
  } catch {
    // A damaged local draft can start from the pilot again.
  }
  if (!demo) return null
  const niche = niches.find((item) => item.name.toLowerCase() === 'water heater')
  return newDraft({
    ...blank, name: 'Columbia Water Heater Co.', city: 'Columbia', state: 'SC', keyword: 'water heater repair',
    nicheId: niche?.id || '', phone: sampleNumber, domain: 'columbia-water-heater.example',
  }, 'water-heater', 'columbia-water-heater-pilot')
}

function Field({ label, value, onChange, multiline = false, ...props }) {
  const Control = multiline ? 'textarea' : 'input'
  return <label>{label}<Control value={value} onChange={(event) => onChange(event.target.value)} {...props} /></label>
}

function PhotoField({ label, value, onChange, assetKey }) {
  const [error, setError] = useState('')
  const drive = useWebsiteDrive()
  const load = (event) => {
    const file = event.target.files[0]
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 400_000) {
      setError('Choose a PNG, JPEG, or WebP image under 400 KB.')
      return
    }
    setError('')
    const reader = new FileReader()
    reader.onload = () => { onChange(reader.result); drive?.unlink(assetKey) }
    reader.onerror = () => setError('Could not read this photo.')
    reader.readAsDataURL(file)
  }
  return <div className="builder-upload">
    <label>{label}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={load} /></label>
    <div className="row builder-upload-actions">
      <button type="button" className="btn ghost" aria-label={`Choose ${label.toLowerCase()} from Drive`} disabled={!drive?.enabled} onClick={() => drive.choose(assetKey, label, onChange)}>Choose from Drive</button>
      {value && <button type="button" className="btn ghost" onClick={() => { onChange(''); drive?.unlink(assetKey) }}>Remove image</button>}
    </div>
    {drive?.assets[assetKey] && <span className="muted">{drive.assets[assetKey].name}</span>}
    {error && <span role="alert" className="muted">{error}</span>}
  </div>
}

// Extra sections or questions on a page: a list of two-field blocks.
function Blocks({ label, items = [], fields, onChange, max }) {
  const [first, second] = fields
  const set = (at, key, value) => onChange(items.map((item, index) => index === at ? { ...item, [key]: value } : item))
  return <fieldset className="builder-service"><legend>{label}</legend>
    {items.map((item, at) => <div className="builder-block" key={at}>
      <Field label={`${first[1]} ${at + 1}`} value={item[first[0]] || ''} onChange={(value) => set(at, first[0], value)} maxLength={240} />
      <Field label={`${second[1]} ${at + 1}`} value={item[second[0]] || ''} onChange={(value) => set(at, second[0], value)} multiline rows={3} maxLength={1500} />
      <button type="button" className="builder-remove-location" onClick={() => onChange(items.filter((_, index) => index !== at))}>Remove</button>
    </div>)}
    {items.length < max && <button type="button" className="btn ghost" onClick={() => onChange([...items, { [first[0]]: '', [second[0]]: '' }])}>Add one</button>}
  </fieldset>
}
const sectionFields = [['heading', 'Section heading'], ['text', 'Section text']]
const questionFields = [['question', 'Question'], ['answer', 'Answer']]

function PageOptions({ pages }) {
  return <>
    {pages.filter((item) => !item.group).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
    <optgroup label="Locations">{pages.filter((item) => item.group === 'location').map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>
    <optgroup label="Services">{pages.filter((item) => item.group === 'service').map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>
    {pages.some((item) => item.group === 'article') && <optgroup label="Guides">{pages.filter((item) => item.group === 'article').map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>}
    {pages.some((item) => item.group === 'extra') && <optgroup label="Other pages">{pages.filter((item) => item.group === 'extra').map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>}
    {pages.some((item) => item.group === 'city-service') && <optgroup label="City services">{pages.filter((item) => item.group === 'city-service').map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>}
  </>
}

export default function WebsiteBuilder() {
  const { niches, inboxes } = useData()
  const [params, setParams] = useSearchParams()
  const picked = niches.find((item) => item.id === params.get('niche'))
  const [draft, setDraft] = useState(() => restoreDraft(niches))
  const [setup, setSetup] = useState(() => !draft || !!picked)
  const [brief, setBrief] = useState(() => picked ? { ...blank, nicheId: picked.id, keyword: params.get('keyword') || picked.name, city: params.get('city') || '', state: params.get('state') || '' } : blank)
  // Towns chosen in Campaigns for this launch city.
  const [chosen] = useState(() => params.get('towns') === null ? null : { city: params.get('city'), state: params.get('state'), towns: params.get('towns').split('|').filter(Boolean) })
  const [newPage, setNewPage] = useState({ title: '', text: '' })
  const [starting, setStarting] = useState(false)
  const [step, setStep] = useState(1)
  const [category, setCategory] = useState('All')
  const [templatePreview, setTemplatePreview] = useState(null)
  const [section, setSection] = useState('launch')
  const [pageId, setPageId] = useState('home')
  const [phonePageId, setPhonePageId] = useState('home')
  const [device, setDevice] = useState('desktop')
  const [events, setEvents] = useState([])
  const [error, setError] = useState('')
  const [showFiles, setShowFiles] = useState(false)
  const [draftList, setDraftList] = useState(null)
  const [cloneBrief, setCloneBrief] = useState(null)
  const [doomedDraft, setDoomedDraft] = useState('')
  const [draftError, setDraftError] = useState('')
  const [savingClone, setSavingClone] = useState(false)
  const [restoring, setRestoring] = useState(true)
  const [storageError, setStorageError] = useState('')
  const [newLocation, setNewLocation] = useState(blankCity)
  const [locationError, setLocationError] = useState('')
  const [hqState, setHqState] = useState(demo ? 'demo' : 'saved')
  const [hqError, setHqError] = useState('')
  const [hqDrafts, setHqDrafts] = useState([])
  const saving = useRef(Promise.resolve())
  const latest = useRef(null)
  latest.current = draft
  const frame = useRef(null)
  const pages = useMemo(() => draft ? generatedPages(draft) : [], [draft])
  const page = pages.find((item) => item.id === pageId) ?? pages[0]
  const phonePage = pages.find((item) => item.id === phonePageId) ?? pages[0]
  const preview = useMemo(() => draft && page ? renderGeneratedPage(draft, page, { preview: true, pages }) : '', [draft, page, pages])
  const locations = pages.filter((item) => item.group === 'location')
  const pageContent = draft?.pageContent?.[page?.id] || {}
  const openCity = draft?.locations?.find((item) => item.id === (page?.locationId || page?.id))
  const heldCities = draft?.locations?.filter((item) => isHeldBack(draft, item)) || []
  const selectedService = page?.service || draft?.services[0]

  useEffect(() => {
    let cancelled = false
    readBuilderDraft().then((saved) => {
      if (!cancelled && saved?.id && Array.isArray(saved.services)) {
        setDraft(unpack(saved))
        if (!picked) setSetup(false)
      }
    }).catch(() => {}).finally(() => { if (!cancelled) setRestoring(false) })
    return () => { cancelled = true }
  }, [])

  // One save at a time, always of the newest copy.
  const saveHq = useCallback(() => {
    const next = saving.current.catch(() => {}).then(async () => {
      const copy = latest.current
      setHqState('saving')
      try {
        const version = await saveToHq(copy)
        const same = latest.current === copy
        remember(copy.id, { dirty: !same })
        if (latest.current.id === copy.id) writeBuilderDraft(latest.current).catch(() => {})
        setHqState(same ? 'saved' : 'waiting')
        setHqError('')
        return version
      } catch (failure) {
        setHqState(failure.conflict ? 'conflict' : 'failed')
        setHqError(failure.message)
        throw failure
      }
    })
    saving.current = next
    return next
  }, [])

  // A draft opened here may have been changed on another computer since.
  const draftId = draft?.id
  const checked = useRef('')
  useEffect(() => {
    if (demo || restoring || !draftId || checked.current === draftId) return
    checked.current = draftId
    openFromHq(draftId).then(({ draft: newest, version }) => {
      const mine = known(draftId)
      if (latest.current?.id !== draftId || version === mine.version) return
      if (mine.dirty) { setHqState('conflict'); setHqError('This draft was changed on another computer or tab.') }
      else { remember(draftId, { version, dirty: false }); setDraft(newest) }
    }).catch(() => {})
  }, [draftId, restoring])

  const firstCopy = useRef(null)
  useEffect(() => {
    if (demo || !draft || restoring || hqState === 'conflict') return
    // Opening a saved draft is not a change.
    if (firstCopy.current !== draft.id) { firstCopy.current = draft.id; if (known(draft.id).version && !known(draft.id).dirty) return }
    remember(draft.id, { dirty: true })
    setHqState('waiting')
    const timer = setTimeout(() => { saveHq().catch(() => {}) }, 4000)
    return () => clearTimeout(timer)
  }, [draft, restoring, saveHq]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!draft || restoring) return
    writeBuilderDraft(draft).then(() => setStorageError('')).catch(() => {
      const value = JSON.stringify(draft)
      local.set(storageKey, value)
      setStorageError(local.get(storageKey) === value ? '' : 'Browser storage is full or unavailable. Keep this tab open to retain your edits.')
    })
  }, [draft, restoring])

  useEffect(() => {
    if (setup || !draft || !page) return
    const receive = (event) => {
      if (event.source !== frame.current?.contentWindow || event.data?.builder !== draft.id) return
      const { kind, value } = event.data
      if (kind === 'edit' && sections.some(([key]) => key === value)) setSection(value)
      if (kind === 'page' && pages.some((item) => item.id === value)) setPageId(value)
      const attributed = testAttribution(draft, page.id, kind)
      if (attributed) setEvents((old) => [{ ...attributed, receivedAt: new Date().toLocaleTimeString() }, ...old].slice(0, 20))
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [draft, page, pages, setup])

  const set = (key) => (value) => setDraft((old) => ({ ...old, [key]: value }))
  const nested = (group, key) => (value) => setDraft((old) => ({ ...old, [group]: { ...old[group], [key]: value } }))
  const setBriefField = (key) => (value) => setBrief((old) => ({ ...old, [key]: value }))
  const editService = (id, key, value) => setDraft((old) => ({
    ...old, services: old.services.map((service) => service.id === id ? { ...service, [key]: value } : service),
  }))
  const editPage = (key) => (value) => setDraft((old) => {
    const current = old.pageContent?.[page.id] || {}
    return { ...old, pageContent: { ...old.pageContent, [page.id]: { ...current, [key]: value } } }
  })
  const editPageFaq = (key) => (value) => setDraft((old) => {
    const current = old.pageContent?.[page.id] || {}
    return { ...old, pageContent: { ...old.pageContent, [page.id]: { ...current, faq: { ...current.faq, [key]: value } } } }
  })
  const editPageProject = (key) => (value) => setDraft((old) => {
    const current = old.pageContent?.[page.id] || {}
    return { ...old, pageContent: { ...old.pageContent, [page.id]: { ...current, project: { ...current.project, [key]: value } } } }
  })

  async function resolveConflict(keep) {
    try {
      const { draft: newest, version } = await openFromHq(draft.id).catch((failure) => {
        if (keep && failure.status === 404) return { version: '' }
        throw failure
      })
      remember(draft.id, { version, dirty: keep })
      setHqState('waiting')
      if (keep) await saveHq()
      else { setDraft(newest); setHqState('saved') }
      setHqError('')
    } catch (failure) { setHqState('conflict'); setHqError(failure.message) }
  }

  function go(next, nextPage) {
    setSection(next)
    if (nextPage) setPageId(nextPage)
  }

  function addLocation(event) {
    event.preventDefault()
    const city = newLocation.city.trim()
    const state = newLocation.state.trim().toUpperCase()
    if (!slugify(city) || !/^[A-Z]{2}$/.test(state)) {
      setLocationError('Enter a city and two-letter state.')
      return
    }
    if (locations.some((location) => slugify(`${location.city}-${location.state}`) === slugify(`${city}-${state}`))) {
      setLocationError('This location already has a page.')
      return
    }
    const id = `location-${crypto.randomUUID()}`
    setDraft((old) => ({ ...old, locations: [...(old.locations || []), newCity({ ...newLocation, city, state }, id)] }))
    setPageId(id)
    setNewLocation(blankCity)
    setLocationError('')
  }

  function begin() {
    setBrief(blank)
    setError('')
    setStep(1)
    setCategory('All')
    setSetup(true)
  }

  function continueSetup(event) {
    event.preventDefault()
    const cleaned = Object.fromEntries(Object.entries(brief).map(([key, value]) => [key, value.trim()]))
    if (!cleaned.name || !slugify(cleaned.city) || !/^[a-z]{2}$/i.test(cleaned.state) || !cleaned.keyword) {
      setError('Enter a site name, city, two-letter state, and primary keyword.')
      return
    }
    if (cleaned.domain && !webAddress(cleaned.domain)) {
      setError('Enter a valid domain or leave it blank.')
      return
    }
    setBrief({ ...cleaned, state: cleaned.state.toUpperCase(), domain: webAddress(cleaned.domain) })
    setError('')
    setStep(2)
  }

  // The towns picked in Campaigns, or else the biggest ones around the launch city. Without a match the site starts with one city.
  async function townsFor({ city, state }) {
    if (chosen && chosen.city === city && chosen.state === state) return chosen.towns.map((name) => ({ city: name, state }))
    return loadCities().then((all) => nearby(all, { city, state }, LOCATION_TARGET - 1), () => [])
  }

  async function selectTemplate(template) {
    if (starting) return
    setStarting(true)
    const plan = planFor(brief.keyword) || planFor(niches.find((item) => item.id === brief.nicheId)?.name)
    const fresh = newDraft(brief, template.id, globalThis.crypto.randomUUID(), plan && withIds(plan))
    const towns = await townsFor(fresh)
    setDraft(addTowns(fresh, towns))
    setStarting(false)
    // What people search for, from the campaign, so the writer can answer it.
    if (!demo && /^rec/.test(brief.nicheId)) hqRequest(`/api/campaign-research?niche=${brief.nicheId}`).then(({ research }) => {
      const searches = [...new Set([...Object.values(research.checks).flatMap((item) => [...item.questions, ...item.related]), ...research.ideas])].slice(0, 30)
      if (searches.length) setDraft((old) => old.id === fresh.id ? { ...old, searches } : old)
    }, () => {})
    setParams({}, { replace: true })
    if (!demo) setHqState('saved')
    setHqError('')
    setEvents([])
    setPageId('home')
    setPhonePageId('home')
    setSection('launch')
    setSetup(false)
    setTemplatePreview(null)
  }

  function openDraft(next) {
    setDraft(next)
    if (!demo) setHqState('saved')
    setHqError('')
    setEvents([])
    setPageId('home')
    setPhonePageId('home')
    setSection('launch')
    setSetup(false)
    setDraftList(null)
  }

  async function openSaved(item) {
    setDraftError('')
    if (!item.inHq) return openDraft(unpack(item.draft))
    // Unsaved work in this browser wins; the check after opening warns if HQ has something newer.
    if (item.draft?.hq?.dirty) { checked.current = ''; return openDraft(unpack(item.draft)) }
    try {
      const { draft: saved, version } = await openFromHq(item.id)
      remember(item.id, { version, dirty: false })
      checked.current = item.id
      openDraft(saved)
    } catch (failure) { setDraftError(failure.message) }
  }

  async function removeDraft(item) {
    setDraftError('')
    try {
      if (item.inHq) await hqRequest('/api/site-drafts', { action: 'delete', id: item.id })
      await deleteBuilderDraft(item.id)
      remember(item.id, { version: '', dirty: false })
      setDoomedDraft('')
      setHqDrafts((old) => old.filter((row) => row.id !== item.id))
      setDraftList((old) => old.filter((row) => row.id !== item.id))
    } catch (failure) { setDraftError(failure.message) }
  }

  async function showDrafts() {
    setDraftError('')
    if (!demo) hqRequest('/api/site-drafts').then((data) => setHqDrafts(data.drafts), (failure) => setDraftError(failure.message))
    try {
      if (draft) await writeBuilderDraft(draft)
      setDraftList(await readBuilderDrafts())
    } catch { setDraftError('HQ could not open drafts in this browser.') }
  }

  async function saveClone(event) {
    event.preventDefault()
    const next = { name: cloneBrief.name.trim(), city: cloneBrief.city.trim(), state: cloneBrief.state.trim().toUpperCase() }
    if (!next.name || !slugify(next.city) || !/^[A-Z]{2}$/.test(next.state)) {
      setDraftError('Enter a website name, city, and two-letter state.')
      return
    }
    setSavingClone(true)
    setDraftError('')
    try {
      await writeBuilderDraft(draft)
      const fresh = cloneDraft(draft, next, crypto.randomUUID())
      const copy = addTowns(fresh, await loadCities().then((all) => nearby(all, fresh, LOCATION_TARGET - 1), () => []))
      await writeBuilderDraft(copy)
      openDraft(copy)
      setCloneBrief(null)
    } catch { setDraftError('HQ could not save the clone in this browser.') }
    finally { setSavingClone(false) }
  }

  const templateSource = templates.find((template) => template.id === draft?.templateId)
  const recommended = suggestedTemplate(brief.keyword)
  const gallery = [recommended, ...templates.filter((template) => !template.matches)]
    .filter((template) => template && (category === 'All' || template.categories.includes(category)))
  const selections = [...niches].sort((a, b) => [a.industry, a.category, a.name].join(' ').localeCompare([b.industry, b.category, b.name].join(' ')))
  const niche = niches.find((item) => item.id === draft?.nicheId)
  const editable = { maxLength: 240 }
  const ownInbox = (draft && inboxFor({ name: draft.name, niches: [niche] }, inboxes)?.mailbox) || ''
  const savedDrafts = [
    ...hqDrafts.map((row) => ({ ...row, inHq: true, draft: (draftList || []).find((item) => item.id === row.id) })),
    ...(draftList || []).filter((item) => !hqDrafts.some((row) => row.id === item.id)).map((item) => ({ id: item.id, name: item.name, place: `${item.city}, ${item.state}`, niche: item.keyword, status: demo ? 'Draft' : 'Only in this browser', draft: item })),
  ]
  const files = draft && showFiles ? generatedSiteFiles(draft) : {}

  if (restoring) return <p className="muted">Opening your website draft…</p>

  return (
    <div className="builder">
      <Link className="website-back" to="/websites"><ArrowLeft size={16} /> Websites</Link>
      <PageHead title="Website Builder" sub="Plan, write and publish a site for a niche and a city.">
        {!setup && draft && <Badge tone={{ saved: 'green', failed: 'red', conflict: 'red' }[hqState] || 'gold'}>{{ saved: 'Saved in HQ', saving: 'Saving…', waiting: 'Saving soon', failed: 'Not saved in HQ', conflict: 'Changed elsewhere', demo: 'Demo draft' }[hqState]}</Badge>}
        <button className="btn ghost" onClick={showDrafts}>Saved drafts</button>
        {setup && draft && <button className="btn ghost" onClick={() => setSetup(false)}>Resume current draft</button>}
        {!setup && <button className="btn ghost builder-icon-button" onClick={begin}><Plus size={15} /> New draft</button>}
      </PageHead>
      <WebsiteDriveProvider draft={draft} setDraft={setDraft}>
      {setup && <>
        <ol className="builder-steps"><li aria-current={step === 1 ? 'step' : undefined}>1. Site details</li><li aria-current={step === 2 ? 'step' : undefined}>2. Template</li><li>3. Edit & preview</li></ol>
        {step === 1 ? (
          <form className="card form builder-setup" onSubmit={continueSetup}>
            <h3>Name your website</h3>
            <Field label="Website name" value={brief.name} onChange={setBriefField('name')} maxLength={90} required placeholder="Dayton Concrete" />
            <label>Campaigns niche<select value={brief.nicheId} onChange={(event) => {
              const selected = niches.find((item) => item.id === event.target.value)
              setBrief((old) => ({ ...old, nicheId: event.target.value, keyword: selected?.name ?? old.keyword }))
            }}>
              <option value="">Choose a saved niche or enter a keyword below</option>
              {selections.map((item) => <option key={item.id} value={item.id}>{[item.industry, item.category, item.name].filter(Boolean).join(' / ')}</option>)}
            </select></label>
            <div className="builder-pair"><Field label="Launch city" value={brief.city} onChange={setBriefField('city')} maxLength={80} required /><Field label="State" value={brief.state} onChange={setBriefField('state')} maxLength={2} placeholder="OH" required /></div>
            <Field label="Primary service keyword" value={brief.keyword} onChange={setBriefField('keyword')} maxLength={120} required placeholder="Concrete repair" />
            <NameIdeas brief={brief} onPick={({ name, domain }) => setBrief((old) => ({ ...old, name, domain }))} />
            <Field label="Domain (optional)" value={brief.domain} onChange={setBriefField('domain')} maxLength={250} placeholder="daytonconcrete.com" />
            {error && <p className="err" role="alert">{error}</p>}
            <button className="btn builder-icon-button">Continue <ArrowRight size={15} /></button>
          </form>
        ) : <>
          <div className="builder-gallery-heading"><h2>How would you like to start?</h2><button className="btn ghost" onClick={() => setStep(1)}>Back to site details</button></div>
          <div className="chips builder-categories" aria-label="Template categories">
            {templateCategories.map((item) => <button className={`chip${category === item ? ' on' : ''}`} aria-pressed={category === item} key={item} onClick={() => setCategory(item)}>{item}</button>)}
          </div>
          <div className="builder-gallery">
            {gallery.map((template) => {
              const photo = templatePhoto(template, brief.keyword)
              return <article className="card builder-template" key={template.id}>
              <div className={`builder-template-art ${template.id}`} style={{ '--thumb-hero': palettes[template.palette].hero, '--thumb-tint': palettes[template.palette].tint, '--thumb-accent': palettes[template.palette].accent }}>
                {photo ? <img src={photo} alt="" /> : template.id === 'blank' ? <Plus size={38} /> : <><span>{brief.city}, {brief.state}</span><b>{template.name.split(' · ').at(-1)}</b><i /></>}
              </div>
              <h3>{template.name}</h3><p className="muted">{template.label}</p>
              <div className="row">
                <button className="btn" disabled={starting} onClick={() => selectTemplate(template)}>{template.id === 'blank' ? 'Start from scratch' : 'Choose this template'}</button>
                {template.id !== 'blank' && <button className="btn ghost" onClick={() => setTemplatePreview(newDraft({ ...brief, phone: sampleNumber }, template.id, 'template-preview', planFor(brief.keyword) && withIds(planFor(brief.keyword))))}>Preview template</button>}
              </div>
              </article>
            })}
          </div>
        </>}
      </>}
      {!setup && draft && <>
        {hqState === 'conflict' && <div className="card builder-notice" role="alert"><p>{hqError} Choose which copy to keep.</p><div className="row"><button className="btn" onClick={() => resolveConflict(false)}>Open the newest copy</button><button className="btn ghost" onClick={() => resolveConflict(true)}>Keep the copy on this screen</button></div></div>}
        {hqState === 'failed' && <div className="card builder-notice" role="alert"><p>{hqError} This browser still has your work.</p><button className="btn ghost" onClick={() => saveHq().catch(() => {})}>Save again</button></div>}
        {storageError && <p className="err" role="status">{storageError}</p>}
        {draftError && !cloneBrief && <p className="err" role="alert">{draftError}</p>}
        <div className="builder-toolbar card">
          <div><h3>{draft.name}</h3><p className="muted">{draft.services.length} service pages · {locations.length} location {locations.length === 1 ? 'page' : 'pages'} · {pages.length} pages in all</p><p className="muted">{niche?.name || draft.keyword} · {draft.city}, {draft.state}</p></div>
          <label className="builder-page-select"><FileText size={15} /><select aria-label="Preview page" value={page.id} onChange={(event) => setPageId(event.target.value)}><PageOptions pages={pages} /></select></label>
          <div className="toggle builder-devices" aria-label="Preview device">
            <button aria-pressed={device === 'desktop'} className={device === 'desktop' ? 'on' : ''} onClick={() => setDevice('desktop')}><Laptop size={16} /> Desktop</button>
            <button aria-pressed={device === 'mobile'} className={device === 'mobile' ? 'on' : ''} onClick={() => setDevice('mobile')}><Smartphone size={16} /> Mobile</button>
          </div>
          <button className="btn ghost" onClick={() => setShowFiles(true)}>Site files</button>
          <button className="btn ghost" onClick={() => { setDraftError(''); setCloneBrief({ name: '', city: draft.city, state: draft.state }) }}>Clone draft</button>
          <WebsiteSitePreview key={draft.id} draft={draft} />
        </div>
        <div className="builder-workspace">
          <aside className="card builder-fields"><nav aria-label="Edit site sections">
            {sections.map(([id, label]) => <button key={id} aria-pressed={section === id} className={section === id ? 'active' : ''} onClick={() => setSection(id)}>{label}</button>)}
          </nav><div className="form builder-form">
            {section === 'launch' && <WebsiteLaunchPanel key={draft.id} draft={draft} setDraft={setDraft} niche={niche} go={go} saveNow={saveHq} conflict={hqState === 'conflict'} />}
            {section === 'write' && <WriteEverything key={draft.id} draft={draft} setDraft={setDraft} onOpenCity={(id) => go('locations', id)} />}
            {section === 'write' && <WebsiteCityPanel key={`${draft.id}:launch`} draft={draft} setDraft={setDraft} location={launchCity(draft)} onOpenPage={(id, next) => go(next, id)} />}
            {section === 'brand' && <>
              <p className="muted">Only type what is true. The site shows these facts, and the AI writer uses them.</p>
              {brandFields.map(([key, label, hint]) => <Field key={key} label={label} value={draft.brand?.[key] || ''} onChange={(value) => setDraft((old) => ({ ...old, brand: { ...old.brand, [key]: value } }))} multiline={key === 'different' || key === 'opinion'} maxLength={key === 'different' || key === 'opinion' ? 600 : 240} placeholder={hint} />)}
            </>}
            {section === 'homepage' && <>
              <Field label="Headline" value={draft.headline} onChange={set('headline')} {...editable} />
              <Field label="Intro" value={draft.intro} onChange={set('intro')} multiline rows={3} maxLength={1200} />
              <Field label="Local coverage" value={draft.coverage} onChange={set('coverage')} multiline rows={2} maxLength={1000} />
              <Blocks label="Homepage sections" items={draft.pageContent?.home?.sections} fields={sectionFields} max={5} onChange={(sections) => setDraft((old) => ({ ...old, pageContent: { ...old.pageContent, home: { ...old.pageContent?.home, sections } } }))} />
              <Field label="Domain you plan to use" value={draft.domain} onChange={set('domain')} maxLength={250} />
              <p className="muted">A new site goes live on a free netlify.app address. To use your own domain, connect it in Netlify, save it in the website's Site details, then publish again.</p>
            </>}
            {section === 'style' && <>
              <label>Template layout<select value={draft.templateId} onChange={(event) => {
                const template = templates.find((item) => item.id === event.target.value)
                setDraft((old) => ({ ...old, templateId: template.id, palette: template.palette }))
              }}>{templates.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label>Color palette<select value={draft.palette || templateSource?.palette} onChange={(event) => set('palette')(event.target.value)}>
                {Object.entries(palettes).map(([id, palette]) => <option key={id} value={id}>{palette.name}</option>)}
              </select></label>
              <p className="muted">Layout and color changes preserve your draft content.</p>
            </>}
            {section === 'details' && <>
              <Field label="Brand name" value={draft.name} onChange={set('name')} maxLength={90} />
              <PhotoField label="Brand logo" assetKey="logo" value={draft.logo || ''} onChange={set('logo')} />
              <h4>NAP: name, address, phone</h4>
              <p className="muted">Your brand name above, this address, phone and email show together in the footer of every page and on Contact. Write them the same way as on your Google listing.</p>
              <Field label="Business address" value={draft.businessAddress || ''} onChange={(text) => setDraft((old) => ({ ...old, businessAddress: text, showAddress: old.businessAddress?.trim() ? old.showAddress : Boolean(text.trim()) }))} multiline rows={3} maxLength={240} placeholder="Street, suite, city, state and ZIP" />
              <label className="check"><input type="checkbox" checked={!!draft.showAddress} onChange={(event) => set('showAddress')(event.target.checked)} /> Show address on Contact and in the footer</label>
              {draft.businessAddress?.trim() && !draft.showAddress && <p className="muted">Hidden now. Customers can't see this address.</p>}
              <Field label="Email customers can see (optional)" type="email" value={draft.publicEmail || ''} onChange={set('publicEmail')} maxLength={200} placeholder="Leave empty to show no email" />
              {ownInbox && !draft.publicEmail?.trim() && <button type="button" className="btn ghost" onClick={() => set('publicEmail')(ownInbox)}>Show {ownInbox}</button>}
              <Field label="Default tracking number" value={draft.phone} onChange={set('phone')} maxLength={24} placeholder={sampleNumber} />
              <RequestEmail key={draft.id} label="Where this site sends its requests" value={draft.requestEmail === ownInbox ? '' : draft.requestEmail || ''} match={ownInbox} onChange={(email) => set('requestEmail')(email || ownInbox)} />
              <p className="muted">This is where quote requests land. It stays private. The email customers can see is the one above.</p>
              <button className="btn ghost" onClick={() => setPageId('contact')}>Preview Contact page</button>
            </>}
            {section === 'services' && <>
              <PlanPages draft={draft} setDraft={setDraft} niche={niche} />
              {draft.services.length < MAX_SERVICES && <button className="btn ghost" onClick={() => {
                const id = globalThis.crypto.randomUUID()
                setDraft((old) => ({ ...old, services: [...old.services, { id, title: 'New service', text: '' }] }))
                setPageId(id)
              }}>Add service page</button>}
              {selectedService && <>
                <label>Service<select value={selectedService.id} onChange={(event) => setPageId(event.target.value)}>
                  {draft.services.map((service) => <option key={service.id} value={service.id}>{service.title}</option>)}
                </select></label>
                <fieldset className="builder-service">
                  <Field label="Service name" value={selectedService.title} onChange={(value) => editService(selectedService.id, 'title', value)} maxLength={90} />
                  <Field label="Service description" value={selectedService.text} onChange={(value) => editService(selectedService.id, 'text', value)} multiline rows={3} maxLength={1200} />
                  <button className="btn ghost" onClick={() => { setPageId(selectedService.id); setSection('pageContent') }}>Edit this service page</button>
                  {draft.services.length > 1 && <button className="btn ghost" onClick={() => {
                    setDraft((old) => removePage(old, selectedService.id))
                    if (pageId === selectedService.id) setPageId('home')
                  }}>Remove service</button>}
                </fieldset>
              </>}
            </>}
            {section === 'seo' && <SeoPanel key={draft.id} draft={draft} setDraft={setDraft} page={page} pages={pages} go={go} />}
            {section === 'articles' && <ArticlesPanel key={draft.id} draft={draft} setDraft={setDraft} go={go} current={page.id} />}
            {section === 'extra' && <>
              <p className="muted">Any page that is not a service or a city, such as Financing, Pricing or About us.</p>
              <ul className="builder-location-list">{pages.filter((item) => item.group === 'extra').map((item) => <li key={item.id}>
                <button className="btn ghost" aria-pressed={item.id === page.id} onClick={() => go('pageContent', item.id)}>{item.label}</button>
                <button className="builder-remove-location" aria-label={`Remove ${item.label}`} onClick={() => { if (pageId === item.id) setPageId('home'); setDraft((old) => removePage(old, item.id)) }}>Remove</button>
              </li>)}</ul>
              {(draft.extraPages?.length || 0) < MAX_EXTRA && <form className="form" onSubmit={(event) => {
                event.preventDefault()
                const title = newPage.title.trim()
                if (!slugify(title)) return
                const id = `page-${crypto.randomUUID()}`
                setDraft((old) => ({ ...old, extraPages: [...(old.extraPages || []), { id, title, text: newPage.text.trim() }] }))
                setNewPage({ title: '', text: '' })
                setPageId(id)
              }}>
                <div className="chips">{[['About us', 'Who we are, how we started and how we work'], ['Pricing', 'What changes the price of a job, and how to get an exact one'], ['Free estimates', 'What happens when a customer asks for an estimate'], ['Financing', 'Ways to pay over time'], ['Our work', 'Jobs we finished, with photos']].filter(([title]) => !draft.extraPages?.some((item) => item.title === title)).map(([title, text]) => <button type="button" className="chip" key={title} onClick={() => setNewPage({ title, text })}>{title}</button>)}</div>
                <h4>Add a page</h4>
                <Field label="Page name" value={newPage.title} onChange={(title) => setNewPage((old) => ({ ...old, title }))} maxLength={90} required placeholder="Financing" />
                <Field label="What it is about" value={newPage.text} onChange={(text) => setNewPage((old) => ({ ...old, text }))} multiline rows={2} maxLength={1200} placeholder="The AI writer uses this" />
                <button className="btn">Add page</button>
              </form>}
            </>}
            {section === 'locations' && <>
              <PlanCities draft={draft} setDraft={setDraft} />
              <ul className="builder-location-list">{locations.map((location) => <li key={location.id}>
                <button className="btn ghost" aria-pressed={location.id === (openCity?.id || page.id)} onClick={() => setPageId(location.id)}>{location.label}</button>
                <CityStatus draft={draft} location={location} />
                {location.id === 'city' ? <span className="muted">Launch city</span> : <button className="builder-remove-location" aria-label={`Remove ${location.label}`} onClick={() => {
                  if (openCity?.id === location.id) setPageId('city')
                  setDraft((old) => removeCity(old, location.id))
                }}>Remove</button>}
              </li>)}</ul>
              {openCity
                ? <WebsiteCityPanel key={`${draft.id}:${openCity.id}`} draft={draft} setDraft={setDraft} location={openCity} onOpenPage={(id, next) => go(next, id)} />
                : page.id === 'city' && <button className="btn ghost" onClick={() => setSection('pageContent')}>Edit the {draft.city} page</button>}
              {locations.length < MAX_LOCATIONS && <form className="form" onSubmit={addLocation}>
                <h4>Add a city</h4>
                <div className="builder-pair">
                  <Field label="City" value={newLocation.city} onChange={(city) => setNewLocation((old) => ({ ...old, city }))} maxLength={80} required />
                  <Field label="State" value={newLocation.state} onChange={(state) => setNewLocation((old) => ({ ...old, state }))} maxLength={2} required />
                </div>
                <Field label="Areas you serve there (optional)" value={newLocation.areas} onChange={(areas) => setNewLocation((old) => ({ ...old, areas }))} maxLength={600} placeholder="Neighborhoods and nearby towns" />
                <Field label="What you know about this city (optional)" value={newLocation.notes} onChange={(notes) => setNewLocation((old) => ({ ...old, notes }))} multiline rows={2} maxLength={2000} placeholder="Older homes, hard water, which highways you cover" />
                <label className="check"><input type="checkbox" checked={newLocation.servicePages} onChange={(event) => { const { checked: servicePages } = event.target; setNewLocation((old) => ({ ...old, servicePages })) }} /> Also make a page for each service there</label>
                <p className="muted">{newLocation.servicePages ? `Adds ${draft.services.length + 1} pages to write and check.` : 'Adds one page for this city. It links to all your service pages.'}</p>
                {locationError && <p className="err" role="alert">{locationError}</p>}
                <button className="btn ghost">Add city</button>
              </form>}
            </>}
            {section === 'pageContent' && <>
              <label>Page to edit<select value={page.group ? page.id : ''} onChange={(event) => setPageId(event.target.value)}>
                <option value="" disabled>Select a page</option>
                {pages.filter((item) => item.group).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select></label>
              {openCity && <button className="btn ghost" onClick={() => setSection('locations')}>Back to {openCity.city}</button>}
              {page.group && <>
                <Field label="Page headline" value={pageContent.headline || ''} onChange={editPage('headline')} {...editable} />
                <Field label="Page introduction" value={pageContent.intro || ''} onChange={editPage('intro')} multiline rows={2} maxLength={1200} />
                <Field label="Local coverage" value={pageContent.coverage || ''} onChange={editPage('coverage')} multiline rows={2} maxLength={1000} />
                <Field label="Page FAQ question" value={pageContent.faq?.question || ''} onChange={editPageFaq('question')} {...editable} placeholder="Uses the site FAQ when empty" />
                <Field label="Page FAQ answer" value={pageContent.faq?.answer || ''} onChange={editPageFaq('answer')} multiline rows={2} maxLength={1200} />
                <Blocks label="Page sections" items={pageContent.sections} fields={sectionFields} max={8} onChange={editPage('sections')} />
                <Blocks label="More questions" items={pageContent.faqs} fields={questionFields} max={6} onChange={editPage('faqs')} />
                <fieldset className="builder-service"><legend>Stats</legend><p className="muted">A real number for this page only, with its source.</p>
                <Field label="Local stat or fact" value={pageContent.stat || ''} onChange={editPage('stat')} multiline rows={2} maxLength={500} />
                <Field label="Stat source and date" value={pageContent.statSource || ''} onChange={editPage('statSource')} maxLength={500} />
                </fieldset>
                <fieldset className="builder-service"><legend>Case study</legend><p className="muted">A real job: the problem, what was done and how it ended.</p>
                <Field label="Case study title" value={pageContent.caseTitle || ''} onChange={editPage('caseTitle')} {...editable} />
                <Field label="Case study" value={pageContent.caseText || ''} onChange={editPage('caseText')} multiline rows={3} maxLength={1800} />
                </fieldset>
                <PhotoField key={`${page.id}-photo`} assetKey={`${page.id}-photo`} label="Page photo" value={pageContent.photo || ''} onChange={editPage('photo')} />
                <fieldset className="builder-service"><legend>Project</legend><p className="muted">A finished job with before and after photos.</p>
                <Field label="Project title" value={pageContent.project?.title || ''} onChange={editPageProject('title')} {...editable} />
                <Field label="Project caption" value={pageContent.project?.caption || ''} onChange={editPageProject('caption')} multiline rows={2} maxLength={800} />
                <PhotoField key={`${page.id}-before`} assetKey={`${page.id}-before`} label="Project before photo" value={pageContent.project?.before || ''} onChange={editPageProject('before')} />
                <PhotoField key={`${page.id}-after`} assetKey={`${page.id}-after`} label="Project after photo" value={pageContent.project?.after || ''} onChange={editPageProject('after')} />
                </fieldset>
              </>}
            </>}
            {section === 'faq' && <>
              <Field label="Question" value={draft.faq.question} onChange={nested('faq', 'question')} {...editable} />
              <Field label="Answer" value={draft.faq.answer} onChange={nested('faq', 'answer')} multiline rows={4} maxLength={1200} />
            </>}
            {section === 'proof' && <>
              <PhotoField label="Approved homepage photo" assetKey="homepage-photo" value={draft.photo} onChange={set('photo')} />
              {!draft.photo && templateSource && templatePhoto(templateSource, draft.keyword) && <p className="muted">This draft is using the template photo. Add an approved photo for your site here.</p>}
              <fieldset className="builder-service"><legend>Company photos</legend><p className="muted">Real photos of your crew, truck, tools and work. They show on the home, contact and other pages.</p>
              {(draft.gallery || []).map((item, index) => <div className="builder-block" key={item.id}>
                <PhotoField assetKey={`gallery-${item.id}`} label={`Company photo ${index + 1}`} value={item.photo} onChange={(photo) => setDraft((old) => ({ ...old, gallery: old.gallery.map((one) => one.id === item.id ? { ...one, photo } : one) }))} />
                <Field label={`What photo ${index + 1} shows`} value={item.caption} onChange={(caption) => setDraft((old) => ({ ...old, gallery: old.gallery.map((one) => one.id === item.id ? { ...one, caption } : one) }))} maxLength={160} placeholder="Our truck on a job in Dayton" />
                <button type="button" className="builder-remove-location" onClick={() => setDraft((old) => ({ ...old, gallery: old.gallery.filter((one) => one.id !== item.id) }))}>Remove</button>
              </div>)}
              {(draft.gallery?.length || 0) < 8 && <button type="button" className="btn ghost" onClick={() => setDraft((old) => ({ ...old, gallery: [...(old.gallery || []), { id: crypto.randomUUID(), photo: '', caption: '' }] }))}>Add a company photo</button>}
              </fieldset>
              <Field label="Approved review or testimonial" value={draft.testimonial.quote} onChange={nested('testimonial', 'quote')} multiline rows={2} maxLength={800} />
              <Field label="Reviewer credit" value={draft.testimonial.credit} onChange={nested('testimonial', 'credit')} {...editable} />
              <Field label="Google reviews link" value={draft.testimonial.source || ''} onChange={nested('testimonial', 'source')} type="url" maxLength={500} placeholder="https://g.page/…" />
              <Field label="Project title" value={draft.project.title} onChange={nested('project', 'title')} {...editable} />
              <Field label="Project caption" value={draft.project.caption} onChange={nested('project', 'caption')} multiline rows={2} maxLength={800} />
              <PhotoField label="Before photo" assetKey="homepage-before" value={draft.project.before} onChange={nested('project', 'before')} />
              <PhotoField label="After photo" assetKey="homepage-after" value={draft.project.after} onChange={nested('project', 'after')} />
              <section className="builder-service builder-city" aria-label="What each page still needs"><h4>Each page's own proof</h4>
                <p className="muted">A stat with its source, a case study and a project make a page one of a kind. Use real ones only. HQ stops a publish when two pages share one.</p>
                <ul className="builder-city-pages">{proofGaps(draft).map(({ page: item, missing }) => <li key={item.id}>
                  <button type="button" onClick={() => go('pageContent', item.id)}>{item.label}</button>
                  <span className="muted">{missing.length ? `Needs ${missing.join(', ')}` : 'Complete'}</span>
                </li>)}</ul>
              </section>
            </>}
            {section === 'tracking' && <>
              <Field label="Default tracking number" value={draft.phone} onChange={set('phone')} maxLength={24} placeholder={sampleNumber} />
              <label>Page<select value={phonePage.id} onChange={(event) => setPhonePageId(event.target.value)}>
                <PageOptions pages={pages} />
              </select></label>
              <Field label="Tracking number for this page" value={draft.pagePhones?.[phonePage.id] || ''} onChange={(value) => {
                setDraft((old) => ({ ...old, pagePhones: { ...old.pagePhones, [phonePage.id]: value } }))
              }} maxLength={24} placeholder="Use site default" />
              <p className="muted">Number used on this page: {pagePhone(draft, phonePage.id) || 'None set'}</p>
              <button className="btn ghost" onClick={() => setPageId(phonePage.id)}>Preview this page</button>
              <Field label="Call button text" value={draft.callText} onChange={set('callText')} maxLength={40} />
              <RequestEmail key={draft.id} label="Where this site sends its requests" value={draft.requestEmail === ownInbox ? '' : draft.requestEmail || ''} match={ownInbox} onChange={(email) => set('requestEmail')(email || ownInbox)} />
              <p className="muted">{ownInbox || draft.requestEmail ? 'This email is private. It never shows on the website. Publish again after you change it.' : 'You have no Outreach inbox for this service yet. Requests still go to Clients.'}</p>
              <Field label="Quote form title" value={draft.quoteText} onChange={set('quoteText')} maxLength={60} />
              <p className="muted">Click the call button in the preview to simulate an inbound call. The quote form uses sample details.</p>
            </>}
          </div></aside>
          <section className="builder-canvas" aria-label="Generated website">
            <div className="builder-browser-bar"><span /><span /><span /><code>{page.path}</code></div>
            <div className={`builder-frame-wrap ${device}`}><iframe ref={frame} title="Generated site preview" srcDoc={preview} sandbox="allow-scripts allow-forms" /></div>
          </section>
        </div>
        <section className="card builder-test">
          <h3>HQ test activity</h3>
          <p className="muted">{events.length ? 'Latest simulated calls and test quote submissions in this draft.' : 'Try the call button or quote form to check where a lead would land in HQ.'}</p>
          {events.length > 0 && <div className="tablecard"><table><thead><tr><th>Test event</th><th>Site</th><th>City</th><th>Page</th><th>Tracking number</th><th>Time</th></tr></thead><tbody>
            {events.map((event, index) => <tr key={`${event.receivedAt}-${index}`}><td><span className="builder-success"><Check size={14} />{event.kind === 'call' ? 'Simulated inbound call' : 'Test quote request'}</span></td><td>{draft.name}</td><td>{event.city}</td><td>{event.sourcePath}</td><td>{event.trackingNumber || '—'}</td><td>{event.receivedAt}</td></tr>)}
          </tbody></table></div>}
        </section>
      </>}
      <Modal open={!!templatePreview} onClose={() => setTemplatePreview(null)} title="Template preview" wide>
        {templatePreview && <div className="form">
          <iframe title="Template website preview" className="builder-template-frame" sandbox="" srcDoc={renderGeneratedPage(templatePreview, generatedPages(templatePreview)[0])} />
          <button className="btn builder-icon-button" onClick={() => selectTemplate(templates.find((item) => item.id === templatePreview.templateId))}>Choose this template</button>
        </div>}
      </Modal>
      <Modal open={showFiles} onClose={() => setShowFiles(false)} title="Generated site files" wide>
        <p className="muted">Static HTML for Netlify. {files['sitemap.xml'] ? 'The sitemap uses the draft domain.' : 'Set a draft domain to generate a sitemap.'}</p>
        {heldCities.length > 0 && <p className="muted">Left out until you approve them: {heldCities.map((item) => item.city).join(', ')}.</p>}
        <ul className="builder-files">{Object.keys(files).map((file) => <li key={file}><code>{file}</code></li>)}</ul>
        {files['sitemap.xml'] && <details><summary>View sitemap</summary><pre>{files['sitemap.xml']}</pre></details>}
      </Modal>
      <Modal open={draftList !== null} onClose={() => setDraftList(null)} title="Saved drafts">
        {savedDrafts.length ? <div className="form">{savedDrafts.map((item) => <div className="builder-draft-row" key={item.id}>
          <button className="btn ghost" onClick={() => openSaved(item)}>{item.name} · {item.place}</button>
          <Badge tone={item.status === 'Live' ? 'green' : 'gold'}>{item.status}</Badge>
          {item.status !== 'Live' && item.id !== draft?.id && (doomedDraft === item.id
            ? <span><button className="builder-jump" onClick={() => removeDraft(item)}>Delete for good</button> <button className="builder-jump" onClick={() => setDoomedDraft('')}>Keep</button></span>
            : <button className="builder-jump" onClick={() => setDoomedDraft(item.id)}>Delete</button>)}
        </div>)}</div> : <p className="muted">No drafts yet.</p>}
        {draftError && <p className="err" role="alert">{draftError}</p>}
      </Modal>
      <Modal open={!!cloneBrief} onClose={() => { if (!savingClone) setCloneBrief(null) }} title="Clone website draft">
        {cloneBrief && <form className="form" onSubmit={saveClone}>
          <p className="muted">Start a separate site with this design and service list. Add its local copy, photos, reviews, domain, and tracking number.</p>
          <Field label="New website name" value={cloneBrief.name} onChange={(name) => setCloneBrief((old) => ({ ...old, name }))} maxLength={90} required />
          <div className="builder-pair">
            <Field label="Launch city" value={cloneBrief.city} onChange={(city) => setCloneBrief((old) => ({ ...old, city }))} maxLength={80} required />
            <Field label="State" value={cloneBrief.state} onChange={(state) => setCloneBrief((old) => ({ ...old, state }))} maxLength={2} required />
          </div>
          {draftError && <p className="err" role="alert">{draftError}</p>}
          <button type="submit" className="btn" disabled={savingClone}>{savingClone ? 'Saving clone…' : 'Create clone'}</button>
        </form>}
      </Modal>
      </WebsiteDriveProvider>
    </div>
  )
}
