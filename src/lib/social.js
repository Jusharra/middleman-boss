// The social pages a website can link to. Yelp is a listing, but it belongs in the same row of links.
export const SOCIALS = [
  { key: 'facebook', name: 'Facebook', hosts: ['facebook.com', 'fb.com'], example: 'facebook.com/yourbusiness', make: 'https://www.facebook.com/pages/create' },
  { key: 'instagram', name: 'Instagram', hosts: ['instagram.com'], example: 'instagram.com/yourbusiness', make: 'https://www.instagram.com/accounts/emailsignup/' },
  { key: 'x', name: 'X', hosts: ['x.com', 'twitter.com'], example: 'x.com/yourbusiness', make: 'https://x.com/i/flow/signup' },
  { key: 'linkedin', name: 'LinkedIn', hosts: ['linkedin.com'], example: 'linkedin.com/company/yourbusiness', make: 'https://www.linkedin.com/company/setup/new/' },
  { key: 'yelp', name: 'Yelp', hosts: ['yelp.com'], example: 'yelp.com/biz/yourbusiness', make: 'https://biz.yelp.com/' },
]
const KEYS = Object.fromEntries(SOCIALS.map((item) => [item.key, item]))
// Share buttons, sign-in pages and the like are on these websites too, but they are not the business's own page.
const OTHER = /^\/(?:$|sharer?\b|share\b|intent\b|dialog\b|plugins\b|login|signup|i\/|home\b|hashtag\b|search\b|explore\b|accounts\b|p\/|reel\/|sharing\b|sharearticle|feed\b|tr\b|policies\b|legal\b|privacy|terms|writeareview)/i

// A full link to one page on that network, or '' when it is something else.
export function socialLink(key, typed) {
  const text = String(typed ?? '').trim()
  if (!text || text.length > 300 || /[\s"'`<>{}\\$]/.test(text)) return ''
  let url
  try { url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`) } catch { return '' }
  const host = url.hostname.toLowerCase().replace(/^(?:www|m|mobile|business|[a-z]{2})\./, '')
  if (!KEYS[key]?.hosts.includes(host) || url.username || url.port || OTHER.test(url.pathname)) return ''
  // Everything after "?" is tracking, except on Facebook pages without a name.
  const id = key === 'facebook' && /^\/profile\.php$/i.test(url.pathname) ? url.searchParams.get('id') : ''
  if (/\.php$/i.test(url.pathname) && !/^\d+$/.test(id || '')) return ''
  return `https://${url.hostname.toLowerCase()}${url.pathname.replace(/\/+$/, '')}${id ? `?id=${id}` : ''}`
}
export const socialKey = (link) => SOCIALS.find(({ key }) => socialLink(key, link))?.key || ''
export const socialList = (links) => SOCIALS.flatMap(({ key, name }) => { const url = socialLink(key, links?.[key]); return url ? [{ key, name, url }] : [] })
export function socialProblem(links) {
  const wrong = SOCIALS.find(({ key }) => String(links?.[key] ?? '').trim() && !socialLink(key, links[key]))
  return wrong ? `Paste the link to your own ${wrong.name} page, like ${wrong.example}.` : ''
}
