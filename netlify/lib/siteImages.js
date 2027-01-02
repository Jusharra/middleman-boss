// Finds which file a photo on a live page comes from, and swaps it for a new one.
import { createHash } from 'node:crypto'

const PHOTO = /\.(png|jpe?g|webp)$/i
export const isPhoto = (file) => PHOTO.test(file) && !/(?:^|\/)(?:node_modules|dist|build|\.[^/]+)\//.test(file)
export const mimeOf = (file) => ({ png: 'image/png', webp: 'image/webp' })[PHOTO.exec(file)?.[1].toLowerCase()] || 'image/jpeg'
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const linkPattern = (link) => new RegExp(`(?<=["'(\`\\s,=])${escape(link)}(?=["')\`\\s,?])`, 'g')

// Gives back { file } when the photo is a file of the site, or { link } when the site only names its address.
export function findPhoto(src, base, { files, images }) {
  if (!src || /^data:/i.test(src)) return null
  let url
  try { url = new URL(src, base) } catch { return null }
  // Next.js and Netlify resize photos on the way, with the real address in ?url=
  const inner = /^\/(?:_next\/image|\.netlify\/images)/.test(url.pathname) && url.searchParams.get('url')
  if (inner) return findPhoto(inner, base, { files, images })
  if (url.origin === new URL(base).origin && PHOTO.test(url.pathname)) {
    let path
    try { path = decodeURIComponent(url.pathname).slice(1) } catch { return null }
    const exact = images.find((file) => [path, `public/${path}`, `static/${path}`].includes(file))
    if (exact) return { file: exact }
    // A build step can add letters to the name: hero.jpg goes online as hero-B2x9Kq1z.jpg.
    const built = /^(.+?)[-.][\w-]{8,}\.(png|jpe?g|webp)$/i.exec(path.split('/').at(-1))
    const same = built ? images.filter((file) => file.split('/').at(-1).toLowerCase() === `${built[1]}.${built[2]}`.toLowerCase()) : []
    if (same.length === 1) return { file: same[0] }
  }
  const written = [src, url.href, url.pathname].find((link) => link.length > 4 && Object.values(files).some((text) => text.match(linkPattern(link)) || text.match(linkPattern(link.replace(/&/g, '&amp;')))))
  return written ? { link: written } : null
}

// photos: [{ file | link, data: 'data:image/…' }]. New files come back as { base64 }.
export function replacePhotos(files, images, photos) {
  const changed = {}
  const code = Object.keys(files).some((file) => /\.(?:jsx|tsx|vue|svelte|astro)$/i.test(file) || /^(?:src|app|pages)\//.test(file))
  const folder = [...images, ...Object.keys(files)].some((file) => file.startsWith('public/')) || code ? 'public/' : ''
  for (const { file, link, data } of photos) {
    const [, mime, base64] = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(data || '') || []
    if (!base64) throw new Error('Choose the new photo again.')
    if (file) {
      if (!images.includes(file)) throw new Error('A photo on this site moved since you opened it. Reload the editor.')
      if (mimeOf(file) !== mime) throw new Error('Choose the new photo again.')
      changed[file] = { base64 }
      continue
    }
    const path = `images/hq-${createHash('sha256').update(base64).digest('hex').slice(0, 16)}.${{ 'image/png': 'png', 'image/webp': 'webp' }[mime] || 'jpg'}`
    let found = 0
    for (const [name, text] of Object.entries({ ...files, ...changed })) {
      if (typeof text !== 'string') continue
      const next = [link, link.replace(/&/g, '&amp;')].reduce((out, option) => out.replace(linkPattern(option), () => { found++; return `/${path}` }), text)
      if (next !== text) changed[name] = next
    }
    if (!found) throw new Error('A photo on this site moved since you opened it. Reload the editor.')
    changed[folder + path] = { base64 }
  }
  return changed
}
