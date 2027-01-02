// Before and after jobs, and customer reviews. New websites and live ones use the same blocks, so they look and save alike.
import { brandFacts, brandFields } from './siteGenerator.js'
export const MAX_PROJECTS = 12
export const MAX_REVIEWS = 12
const clean = (value, max = 800) => String(value ?? '').trim().slice(0, max)

// Every special letter is written as a code, so the same text is safe in HTML, in JSX and inside a quoted string.
const safe = (text) => clean(text, 2000).replace(/[&<>"'`{}$\\]/g, (letter) => `&#${letter.charCodeAt(0)};`).replace(/\s*\n\s*/g, ' ')
const web = (value) => /^https:\/\/[^\s"'<>`\\]+$/.test(value || '') ? value : ''
const isGoogle = (value) => { try { return /^(?:g\.page|maps\.app\.goo\.gl|(?:www\.|maps\.|search\.)?google\.com)$/i.test(new URL(web(value)).hostname) } catch { return false } }
const same = (a, b) => clean(a).toLowerCase().replace(/[^a-z\d]/g, '') === clean(b).toLowerCase().replace(/[^a-z\d]/g, '')

// A job shows once it has both photos. One photo alone proves nothing.
export const isShown = (project) => Boolean(project.before && project.after)
export const workOn = (projects, page) => (projects || []).filter((item) => isShown(item) && (item.pages || []).includes(page))
export const realReviews = (reviews) => (reviews || []).filter((item) => clean(item.text) && clean(item.name))

export const PROOF_STYLE = [
  '[data-hq-proof]{max-width:1120px;margin:0 auto;padding:40px 20px;box-sizing:border-box;text-align:left}[data-hq-proof] *{box-sizing:border-box}[data-hq-proof] h2{margin:0 0 18px}.wrap [data-hq-proof]{max-width:none;padding-inline:0}',
  '.hq-grid{display:grid;gap:22px;grid-template-columns:repeat(auto-fit,minmax(min(100%,430px),1fr))}.hq-grid>:only-child{max-width:760px}.hq-job,.hq-review{margin:0;border:1px solid #8884;border-radius:12px;overflow:hidden;background:#8881}',
  '.hq-pair{display:grid;grid-template-columns:1fr 1fr;gap:4px}.hq-side{display:block;position:relative;overflow:hidden}.hq-pair .hq-side{aspect-ratio:1/1}[data-hq-proof] .hq-side>img{display:block;width:100%;height:100%;max-width:none;max-height:none;margin:0;border-radius:0;object-fit:cover}',
  '.hq-tag{position:absolute;top:10px;left:10px;padding:4px 10px;border-radius:6px;background:#111d;color:#fff;font-size:12px;font-weight:700;line-height:1.4;letter-spacing:.06em;text-transform:uppercase}.hq-tag.after{background:#1467d2}.hq-slide .hq-tag.after{left:auto;right:10px}',
  '.hq-mark{position:absolute;right:8px;bottom:8px;max-width:45%;padding:4px 8px;border-radius:6px;background:#fffd;color:#1b1b1b;font-size:12px;font-weight:700;line-height:1.2}.hq-slide .before .hq-mark{right:auto;left:8px}[data-hq-proof] .hq-mark img{display:block;width:auto;max-width:100%;height:30px;margin:0;border-radius:0;object-fit:contain}',
  '.hq-slide{--at:50%;position:relative;aspect-ratio:4/3;overflow:hidden;touch-action:pan-y}.hq-slide .hq-side{position:absolute;inset:0}.hq-slide .hq-side.before{clip-path:inset(0 calc(100% - var(--at)) 0 0)}.hq-bar{position:absolute;top:0;bottom:0;left:var(--at);width:4px;margin-left:-2px;background:#fff;box-shadow:0 0 6px #0008}',
  '.hq-bar::after{content:"\\2194";position:absolute;top:50%;left:50%;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:#fff;color:#1b1b1b;font:700 22px/44px system-ui,sans-serif;text-align:center;box-shadow:0 1px 8px #0007}[data-hq-proof] .hq-slide input{position:absolute;inset:0;width:100%;height:100%;min-height:0;margin:0;padding:0;border:0;opacity:0;cursor:ew-resize;touch-action:pan-y}.hq-slide:focus-within .hq-bar::after,.hq-flip:focus-within{outline:3px solid #1467d2}',
  '[data-hq-proof] .hq-flip{display:block;position:relative;margin:0;padding:0;aspect-ratio:4/3;perspective:1400px;cursor:pointer}[data-hq-proof] .hq-flip input{position:absolute;width:1px;height:1px;min-height:0;margin:0;opacity:0}.hq-card{display:block;position:absolute;inset:0;transition:transform .6s;transform-style:preserve-3d}.hq-card .hq-side{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden}.hq-card .hq-side.after,.hq-flip input:checked~.hq-card{transform:rotateY(180deg)}',
  '.hq-hint{position:absolute;left:10px;bottom:10px;padding:6px 12px;border-radius:20px;background:#111d;color:#fff;font-size:13px;font-weight:700;line-height:1.3;pointer-events:none}@media(prefers-reduced-motion:reduce){.hq-card{transition:none}}',
  '.hq-job figcaption,.hq-review{padding:16px}.hq-review{display:flex;flex-direction:column;gap:10px}.hq-job h3{margin:0 0 6px;font-size:18px}.hq-job p{margin:4px 0;font-size:14px}.hq-review blockquote{margin:0;padding:0;border:0;font-size:15px;line-height:1.6}.hq-review figcaption{margin-top:auto;font-size:13px}',
  '.hq-links{display:flex;flex-wrap:wrap;gap:8px 22px;list-style:none;margin:0 0 22px;padding:0}[data-hq-proof=about] ul{margin:0;padding:0;list-style:none}[data-hq-proof=about] li{padding:8px 0}',
  '.hq-stars{color:#e39a06;letter-spacing:2px;font-size:17px}.hq-place{margin:0 0 16px;font-size:15px}.hq-all{margin:16px 0 0;font-size:14px}[data-hq-proof] a{color:inherit;text-decoration:underline}@media(max-width:480px){.hq-tag{font-size:10px;padding:3px 7px}}',
].join('')

const stars = (count) => { const full = Math.min(5, Math.max(0, Math.round(Number(count) || 0))); return full ? `<span class="hq-stars" role="img" aria-label="${full} out of 5 stars">${'&#9733;'.repeat(full)}${'&#9734;'.repeat(5 - full)}</span>` : '' }

// Three ways to show a job. Each website gets its own one for the home page, so the sites don't all look the same.
export const LOOKS = { slider: 'Slider, drag to compare', flip: 'Flip card, tap to turn', pair: 'Side by side' }
export const autoLook = (site, home) => home ? Object.keys(LOOKS)[[...String(site || '')].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7) % 3] : 'pair'

// `brand` is the website's name and `logo` its picture. Both photos carry it, so a copied photo still says whose job it was.
export function workBlock(projects, { brand, site = '', home = false, logo = '', photo = (src) => src, edit = '', title = 'Before and after', className = '' }) {
  const mark = `<span class="hq-mark">${logo ? `<img src="${logo}" alt="${safe(brand)}">` : safe(brand)}</span>`
  const side = (item, key, label) => `<span class="hq-side ${key}"><img data-p="${key}" src="${photo(item[key])}" alt="${label}: ${safe(item[`${key}Text`] || item.title || 'the job')}" loading="lazy" draggable="false"><span class="hq-tag ${key}">${label}</span>${mark}</span>`
  const line = (item, key, label) => clean(item[key]) ? `<p>${label && `<b>${label}:</b> `}<span data-p="${key}">${safe(item[key])}</span></p>` : ''
  const show = (item, look) => {
    const before = side(item, 'before', 'Before')
    const after = side(item, 'after', 'After')
    const what = safe(item.title || 'this job')
    if (look === 'flip') return `<label class="hq-flip"><input type="checkbox" aria-label="Show the after photo of ${what}"><span class="hq-card">${before}${after}</span><span class="hq-hint" aria-hidden="true">Tap to flip</span></label>`
    if (look === 'slider') return `<div class="hq-slide">${after}${before}<span class="hq-bar" aria-hidden="true"></span><input type="range" min="0" max="100" value="50" aria-label="Compare before and after of ${what}" oninput="this.parentNode.style.setProperty('--at',this.value+'%')"></div>`
    return `<div class="hq-pair">${before}${after}</div>`
  }
  return `<section data-hq-proof="work" data-site="${safe(site)}"${className && ` class="${className}"`}>${edit}<h2>${safe(title)}</h2><div class="hq-grid">${projects.map((item) => {
    const look = LOOKS[item.look] ? item.look : autoLook(site, home)
    return `<figure class="hq-job" data-job="${safe(item.id)}" data-look="${LOOKS[item.look] ? item.look : ''}">${show(item, look)}<figcaption>${clean(item.title) ? `<h3 data-p="title">${safe(item.title)}</h3>` : ''}${line(item, 'text', '')}${line(item, 'beforeText', 'Before')}${line(item, 'afterText', 'After')}${line(item, 'by', 'Work by')}</figcaption></figure>`
  }).join('')}</div></section>`
}

export function reviewBlock(reviews, place, { brand, edit = '', className = '' }) {
  const list = realReviews(reviews)
  const url = isGoogle(place?.url) ? safe(place.url) : ''
  const rated = place?.title && Number(place.rating) ? place : null
  const whose = (name) => name && !same(name, brand) ? ` for ${safe(name)}` : ''
  if (!list.length && !url) return ''
  const saved = place?.title || url ? { title: clean(place.title, 200), rating: Number(place.rating) || 0, count: Number(place.count) || 0, at: clean(place.at, 40), url: url && place.url } : {}
  return `<section data-hq-proof="reviews"${className && ` class="${className}"`}>${edit}<h2>What customers say</h2>`
    + (rated ? `<p class="hq-place">${stars(rated.rating)} <b>${Number(rated.rating).toFixed(1)}</b> from ${Number(rated.count) || 0} Google reviews${whose(rated.title)}${rated.at ? `, checked ${safe(rated.at)}` : ''}</p>` : '')
    + `<div class="hq-grid">${list.map((item) => `<figure class="hq-review" data-review="${safe(item.id)}" data-stars="${Number(item.stars) || 0}" data-of="${safe(item.of)}">${stars(item.stars)}<blockquote data-p="text">${safe(item.text)}</blockquote><figcaption><b data-p="name">${safe(item.name)}</b>${clean(item.date) ? `, <span data-p="date">${safe(item.date)}</span>` : ''}${web(item.link) ? `<br><a data-p="link" href="${safe(item.link)}" rel="noopener noreferrer">Google review${whose(item.of)}</a>` : whose(item.of) ? `<br>Review${whose(item.of)}` : ''}</figcaption></figure>`).join('')}</div>`
    + `<p class="hq-all" data-place="${safe(JSON.stringify(saved))}">${list.some((item) => web(item.link)) ? 'We chose these reviews to show here. ' : ''}${url ? `<a href="${url}" rel="noopener noreferrer">Read all reviews on Google</a>` : ''}</p></section>`
}

// Brand facts, only what the owner typed.
export function factsBlock(facts, { brand, edit = '', className = 'section' }) {
  const lines = brandFacts(facts)
  return lines.length ? `<section data-hq-proof="about" data-facts="${safe(JSON.stringify(Object.fromEntries(brandFields.map(([key]) => [key, clean(facts[key], 600)]).filter(([, text]) => text))))}"${className && ` class="${className}"`}>${edit}<h2>About ${safe(brand)}</h2><ul class="facts">${lines.map(([label, text]) => `<li><strong>${label}</strong> ${safe(text)}</li>`).join('')}</ul></section>` : ''
}

// Links to the pages HQ added, so visitors and Google find them from the home page.
const LISTS = { service: 'More services', location: 'Cities we serve', article: 'Good to know', extra: 'More information' }
export const pagesBlock = (pages) => pages.length ? `<section data-hq-proof="pages">${Object.entries(LISTS).map(([kind, title]) => { const mine = pages.filter((page) => page.kind === kind); return mine.length ? `<h2>${title}</h2><ul class="hq-links">${mine.map((page) => `<li><a href="${safe(page.path)}">${safe(page.label)}</a></li>`).join('')}</ul>` : '' }).join('')}</section>` : ''

// Older drafts kept one review and one home page job in fields of their own.
export function draftProof(draft) {
  const old = draft.testimonial || {}
  const job = draft.project || {}
  const reviews = draft.reviews || (clean(old.quote) && clean(old.credit) ? [{ id: 'first', name: old.credit, text: old.quote }] : [])
  const place = draft.reviewPlace || (old.source ? { title: '', url: /^https?:/.test(old.source) ? old.source.replace(/^http:/, 'https:') : `https://${old.source}` } : null)
  const projects = draft.projects || (job.before || job.after ? [{ id: 'first', title: job.title, before: job.before, after: job.after, beforeText: '', afterText: '', text: job.caption || '', by: '', pages: ['home'] }] : [])
  return { reviews, place, projects }
}

// The job typed into one page's own content shows first, then the jobs ticked for that page.
export const pageWork = (draft, page) => {
  const own = page.group ? draft.pageContent?.[page.id]?.project : null
  return [...(own && isShown(own) ? [{ beforeText: '', afterText: '', by: '', ...own, text: own.caption, id: `own-${page.id}`.replace(/[^\w-]/g, '-') }] : []), ...workOn(draftProof(draft).projects, page.id)]
}

// What the browser sent for a live website, checked before it goes into the site's files.
export function readProof(value) {
  const bad = () => { throw new Error('HQ could not read the reviews and jobs. Reload the editor.') }
  if (!value || !Array.isArray(value.reviews) || !Array.isArray(value.projects) || value.reviews.length > MAX_REVIEWS || value.projects.length > MAX_PROJECTS) bad()
  const src = (text) => /^hq-photo:[a-f0-9]{64}$|^\/[\w./-]{1,300}$/.test(text || '') && !text.startsWith('//') ? text : ''
  const id = (text) => /^[\w-]{1,80}$/.test(text || '') ? text : bad()
  return {
    facts: Object.fromEntries(brandFields.map(([key]) => [key, clean(value.facts?.[key], 600)]).filter(([, text]) => text)),
    place: value.place ? { title: clean(value.place.title, 200), rating: Number(value.place.rating) || 0, count: Number(value.place.count) || 0, at: clean(value.place.at, 40), url: isGoogle(value.place.url) ? value.place.url : '' } : null,
    reviews: value.reviews.map((item) => ({ id: id(item?.id), name: clean(item.name, 120), text: clean(item.text, 1500), stars: Number(item.stars) || 0, date: clean(item.date, 60), link: web(item.link), of: clean(item.of, 200) })),
    projects: value.projects.map((item) => ({ id: id(item?.id), title: clean(item.title, 240), look: LOOKS[item.look] ? item.look : '', text: clean(item.text), before: src(item.before), after: src(item.after), beforeText: clean(item.beforeText), afterText: clean(item.afterText), by: clean(item.by, 120), pages: Array.isArray(item.pages) ? item.pages.filter((path) => typeof path === 'string' && path.length < 300).slice(0, 60) : [] })),
  }
}
export const proofProblem = (proof) => proof.projects.some((item) => !isShown(item)) ? 'Each job needs both a before and an after photo.'
  : proof.projects.some((item) => isShown(item) && !item.pages.length) ? 'Choose a page for each before and after job.'
  : proof.reviews.some((item) => !clean(item.name) || !clean(item.text)) ? 'Each review needs the customer’s name and their words.' : ''
