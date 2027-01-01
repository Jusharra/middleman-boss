import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, FileText, Laptop, Plus, Smartphone } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, Modal, PageHead } from '../components/ui'
import { WebsiteDriveProvider, useWebsiteDrive } from '../components/WebsiteDrive'
import WebsiteSitePreview from '../components/WebsiteSitePreview'
import WebsiteCityPanel, { CityStatus } from '../components/WebsiteCityPanel'
import { useData } from '../lib/data'
import { readBuilderDraft, readBuilderDrafts, writeBuilderDraft } from '../lib/builderStorage'
import { isHeldBack, newCity, removeCity } from '../lib/cityPages'
import { local } from '../lib/store'
import { cloneDraft, generatedPages, generatedSiteFiles, newDraft, pagePhone, palettes, renderGeneratedPage, slugify, suggestedTemplate, templatePhoto, templates, testAttribution } from '../lib/siteGenerator'
import { webAddress } from '../lib/url'
import './websiteBuilder.css'

const storageKey = 'hq-website-builder-v1'
const sections = [['homepage', 'Homepage'], ['style', 'Site style'], ['details', 'Business details'], ['services', 'Services'], ['locations', 'Locations'], ['pageContent', 'Page content'], ['faq', 'FAQs'], ['proof', 'Photos & proof'], ['tracking', 'Calls & quotes']]
const templateCategories = ['All', 'Business', 'Layouts', 'Landing', 'Custom']
const PAGE_TARGET = 20
const blankCity = { city: '', state: '', areas: '', notes: '' }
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

function PageOptions({ pages }) {
  return <>
    {pages.filter((item) => !item.group).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
    <optgroup label="Locations">{pages.filter((item) => item.group === 'location').map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>
    <optgroup label="Services">{pages.filter((item) => item.group === 'service').map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>
    {pages.some((item) => item.group === 'city-service') && <optgroup label="City services">{pages.filter((item) => item.group === 'city-service').map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>}
  </>
}

export default function WebsiteBuilder() {
  const { niches } = useData()
  const [draft, setDraft] = useState(() => restoreDraft(niches))
  const [setup, setSetup] = useState(() => !draft)
  const [brief, setBrief] = useState(blank)
  const [step, setStep] = useState(1)
  const [category, setCategory] = useState('All')
  const [templatePreview, setTemplatePreview] = useState(null)
  const [section, setSection] = useState('homepage')
  const [pageId, setPageId] = useState('home')
  const [phonePageId, setPhonePageId] = useState('home')
  const [device, setDevice] = useState('desktop')
  const [events, setEvents] = useState([])
  const [error, setError] = useState('')
  const [showFiles, setShowFiles] = useState(false)
  const [draftList, setDraftList] = useState(null)
  const [cloneBrief, setCloneBrief] = useState(null)
  const [draftError, setDraftError] = useState('')
  const [savingClone, setSavingClone] = useState(false)
  const [restoring, setRestoring] = useState(true)
  const [storageError, setStorageError] = useState('')
  const [newLocation, setNewLocation] = useState(blankCity)
  const [locationError, setLocationError] = useState('')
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
        setDraft(saved)
        setSetup(false)
      }
    }).catch(() => {}).finally(() => { if (!cancelled) setRestoring(false) })
    return () => { cancelled = true }
  }, [])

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

  function selectTemplate(template) {
    setDraft(newDraft(brief, template.id, globalThis.crypto.randomUUID()))
    setEvents([])
    setPageId('home')
    setPhonePageId('home')
    setSection('homepage')
    setSetup(false)
    setTemplatePreview(null)
  }

  function openDraft(next) {
    setDraft(next)
    setEvents([])
    setPageId('home')
    setPhonePageId('home')
    setSection('homepage')
    setSetup(false)
    setDraftList(null)
  }

  async function showDrafts() {
    setDraftError('')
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
      const copy = cloneDraft(draft, next, crypto.randomUUID())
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
  const files = draft && showFiles ? generatedSiteFiles(draft) : {}

  if (restoring) return <p className="muted">Opening your website draft…</p>

  return (
    <div className="builder">
      <Link className="website-back" to="/websites"><ArrowLeft size={16} /> Websites</Link>
      <PageHead title="Website Builder" sub="Create and preview a niche site in HQ.">
        <Badge tone="gold">Local draft</Badge>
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
                <button className="btn" onClick={() => selectTemplate(template)}>{template.id === 'blank' ? 'Start from scratch' : 'Choose this template'}</button>
                {template.id !== 'blank' && <button className="btn ghost" onClick={() => setTemplatePreview(newDraft({ ...brief, phone: sampleNumber }, template.id, 'template-preview'))}>Preview template</button>}
              </div>
              </article>
            })}
          </div>
        </>}
      </>}
      {!setup && draft && <>
        {storageError && <p className="err" role="status">{storageError}</p>}
        {draftError && !cloneBrief && <p className="err" role="alert">{draftError}</p>}
        <div className="builder-toolbar card">
          <div><h3>{draft.name}</h3><p className="muted">{draft.services.length} service pages · {locations.length} location pages</p><p className="muted">{niche?.name || draft.keyword} · {draft.city}, {draft.state}</p></div>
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
            {section === 'homepage' && <>
              <Field label="Headline" value={draft.headline} onChange={set('headline')} {...editable} />
              <Field label="Intro" value={draft.intro} onChange={set('intro')} multiline rows={3} maxLength={1200} />
              <Field label="Local coverage" value={draft.coverage} onChange={set('coverage')} multiline rows={2} maxLength={1000} />
              <Field label="Domain" value={draft.domain} onChange={set('domain')} maxLength={250} />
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
              <Field label="Business address" value={draft.businessAddress || ''} onChange={set('businessAddress')} multiline rows={3} maxLength={240} placeholder="Street, suite, city, state and ZIP" />
              <label className="check"><input type="checkbox" checked={!!draft.showAddress} onChange={(event) => set('showAddress')(event.target.checked)} /> Show address on Contact and in the footer</label>
              <p className="muted">The address is saved in this draft. Turn on public display only for an address you want customers to see.</p>
              <Field label="Default tracking number" value={draft.phone} onChange={set('phone')} maxLength={24} placeholder={sampleNumber} />
              <button className="btn ghost" onClick={() => setPageId('contact')}>Preview Contact page</button>
            </>}
            {section === 'services' && <>
              {draft.services.length < PAGE_TARGET && <button className="btn ghost" onClick={() => {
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
                    setDraft((old) => ({ ...old, services: old.services.filter((item) => item.id !== selectedService.id) }))
                    if (pageId === selectedService.id) setPageId('home')
                  }}>Remove service</button>}
                </fieldset>
              </>}
            </>}
            {section === 'locations' && <>
              <ul className="builder-location-list">{locations.map((location) => <li key={location.id}>
                <button className="btn ghost" aria-pressed={location.id === (openCity?.id || page.id)} onClick={() => setPageId(location.id)}>{location.label}</button>
                <CityStatus draft={draft} location={location} />
                {location.id === 'city' ? <span className="muted">Launch city</span> : <button className="builder-remove-location" aria-label={`Remove ${location.label}`} onClick={() => {
                  if (openCity?.id === location.id) setPageId('city')
                  setDraft((old) => removeCity(old, location.id))
                }}>Remove</button>}
              </li>)}</ul>
              {openCity
                ? <WebsiteCityPanel key={`${draft.id}:${openCity.id}`} draft={draft} setDraft={setDraft} location={openCity} onOpenPage={(id) => { setPageId(id); setSection('pageContent') }} />
                : page.id === 'city' && <button className="btn ghost" onClick={() => setSection('pageContent')}>Edit the {draft.city} page</button>}
              {locations.length < PAGE_TARGET && <form className="form" onSubmit={addLocation}>
                <h4>Add a city</h4>
                <div className="builder-pair">
                  <Field label="City" value={newLocation.city} onChange={(city) => setNewLocation((old) => ({ ...old, city }))} maxLength={80} required />
                  <Field label="State" value={newLocation.state} onChange={(state) => setNewLocation((old) => ({ ...old, state }))} maxLength={2} required />
                </div>
                <Field label="Areas you serve there (optional)" value={newLocation.areas} onChange={(areas) => setNewLocation((old) => ({ ...old, areas }))} maxLength={600} placeholder="Neighborhoods and nearby towns" />
                <Field label="What you know about this city (optional)" value={newLocation.notes} onChange={(notes) => setNewLocation((old) => ({ ...old, notes }))} multiline rows={2} maxLength={2000} placeholder="Older homes, hard water, which highways you cover" />
                <p className="muted">Adds a city page and {draft.services.length} service {draft.services.length === 1 ? 'page' : 'pages'}.</p>
                {locationError && <p className="err" role="alert">{locationError}</p>}
                <button className="btn ghost">Add city</button>
              </form>}
            </>}
            {section === 'pageContent' && <>
              <label>Page to edit<select value={page.group ? page.id : ''} onChange={(event) => setPageId(event.target.value)}>
                <option value="" disabled>Select a service or location</option>
                {pages.filter((item) => item.group).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select></label>
              {openCity && <button className="btn ghost" onClick={() => setSection('locations')}>Back to {openCity.city}</button>}
              {page.group && <>
                <Field label="Page headline" value={pageContent.headline || ''} onChange={editPage('headline')} {...editable} />
                <Field label="Page introduction" value={pageContent.intro || ''} onChange={editPage('intro')} multiline rows={2} maxLength={1200} />
                <Field label="Local coverage" value={pageContent.coverage || ''} onChange={editPage('coverage')} multiline rows={2} maxLength={1000} />
                <Field label="Page FAQ question" value={pageContent.faq?.question || ''} onChange={editPageFaq('question')} {...editable} placeholder="Uses the site FAQ when empty" />
                <Field label="Page FAQ answer" value={pageContent.faq?.answer || ''} onChange={editPageFaq('answer')} multiline rows={2} maxLength={1200} />
                <Field label="Local stat or fact" value={pageContent.stat || ''} onChange={editPage('stat')} multiline rows={2} maxLength={500} />
                <Field label="Stat source and date" value={pageContent.statSource || ''} onChange={editPage('statSource')} maxLength={500} />
                <Field label="Case study title" value={pageContent.caseTitle || ''} onChange={editPage('caseTitle')} {...editable} />
                <Field label="Case study" value={pageContent.caseText || ''} onChange={editPage('caseText')} multiline rows={3} maxLength={1800} />
                <PhotoField key={`${page.id}-photo`} assetKey={`${page.id}-photo`} label="Page photo" value={pageContent.photo || ''} onChange={editPage('photo')} />
                <Field label="Project title" value={pageContent.project?.title || ''} onChange={editPageProject('title')} {...editable} />
                <Field label="Project caption" value={pageContent.project?.caption || ''} onChange={editPageProject('caption')} multiline rows={2} maxLength={800} />
                <PhotoField key={`${page.id}-before`} assetKey={`${page.id}-before`} label="Project before photo" value={pageContent.project?.before || ''} onChange={editPageProject('before')} />
                <PhotoField key={`${page.id}-after`} assetKey={`${page.id}-after`} label="Project after photo" value={pageContent.project?.after || ''} onChange={editPageProject('after')} />
              </>}
            </>}
            {section === 'faq' && <>
              <Field label="Question" value={draft.faq.question} onChange={nested('faq', 'question')} {...editable} />
              <Field label="Answer" value={draft.faq.answer} onChange={nested('faq', 'answer')} multiline rows={4} maxLength={1200} />
            </>}
            {section === 'proof' && <>
              <PhotoField label="Approved homepage photo" assetKey="homepage-photo" value={draft.photo} onChange={set('photo')} />
              {!draft.photo && templateSource && templatePhoto(templateSource, draft.keyword) && <p className="muted">This draft is using the template photo. Add an approved photo for your site here.</p>}
              <Field label="Approved review or testimonial" value={draft.testimonial.quote} onChange={nested('testimonial', 'quote')} multiline rows={2} maxLength={800} />
              <Field label="Reviewer credit" value={draft.testimonial.credit} onChange={nested('testimonial', 'credit')} {...editable} />
              <Field label="Google reviews link" value={draft.testimonial.source || ''} onChange={nested('testimonial', 'source')} type="url" maxLength={500} placeholder="https://g.page/…" />
              <Field label="Project title" value={draft.project.title} onChange={nested('project', 'title')} {...editable} />
              <Field label="Project caption" value={draft.project.caption} onChange={nested('project', 'caption')} multiline rows={2} maxLength={800} />
              <PhotoField label="Before photo" assetKey="homepage-before" value={draft.project.before} onChange={nested('project', 'before')} />
              <PhotoField label="After photo" assetKey="homepage-after" value={draft.project.after} onChange={nested('project', 'after')} />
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
        {draftList?.length ? <div className="form">{draftList.map((item) => <button key={item.id} className="btn ghost" onClick={() => openDraft(item)}>{item.name} · {item.city}, {item.state}</button>)}</div> : <p className="muted">No drafts saved in this browser.</p>}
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
