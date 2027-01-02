// Is a .com still free? Asks the registry that runs .com. It is free and needs no key.
//   GET /api/domain-check?domains=one.com,two.com
import { getUser } from '../lib/session.js'

export const config = { path: '/api/domain-check' }
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

// The registry answers 200 for a registered name and 404 for one it does not know.
export async function lookUp(domain, fetcher = fetch) {
  try {
    const answer = await fetcher(`https://rdap.verisign.com/com/v1/domain/${domain}`, { signal: AbortSignal.timeout(6000) })
    return answer.status === 404 ? 'open' : answer.ok ? 'taken' : 'unknown'
  } catch { return 'unknown' }
}

export default async (req) => {
  if (!getUser(req)) return json({ error: 'Sign in to HQ first.' }, 401)
  const domains = [...new Set((new URL(req.url).searchParams.get('domains') || '').toLowerCase().split(','))].filter((item) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.com$/.test(item)).slice(0, 6)
  if (!domains.length) return json({ error: 'Type a .com address to check.' }, 400)
  return json({ domains: Object.fromEntries(await Promise.all(domains.map(async (domain) => [domain, await lookUp(domain)]))) })
}
