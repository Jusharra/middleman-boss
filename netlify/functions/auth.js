// Sign in with GitHub. GitHub checks the password and two-factor code; this only accepts ADMIN_GITHUB_USERS.
//   GET  /api/auth/login     -> sends you to GitHub
//   GET  /api/auth/callback  -> GitHub sends you back here
//   GET  /api/auth/me        -> who is signed in
//   POST /api/auth/logout
import { randomBytes } from 'node:crypto'
import { clearSession, configured, cookie, getUser, isAllowed, readCookie, sessionCookie } from '../lib/session.js'

export const config = { path: '/api/auth/:action' }

const STATE = '__Host-hq_state'

const redirect = (to, cookies = []) => {
  const headers = new Headers({ Location: to, 'Cache-Control': 'no-store' })
  cookies.forEach((c) => headers.append('Set-Cookie', c))
  return new Response(null, { status: 302, headers })
}

const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } })

async function githubUser(code, redirectUri) {
  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: process.env.GITHUB_CLIENT_ID, client_secret: process.env.GITHUB_CLIENT_SECRET, code, redirect_uri: redirectUri }),
  })
  const { access_token: token } = await res.json()
  if (!token) return null
  // The token is used once to read the username, then dropped. It is never stored.
  const me = await fetch('https://api.github.com/user', {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'hq-admin' },
  })
  return me.ok ? me.json() : null
}

export default async (req) => {
  const url = new URL(req.url)
  const action = url.pathname.split('/').pop()
  if (!configured()) return json({ error: 'GitHub login is not set up' }, 501)

  if (action === 'me') {
    const user = getUser(req)
    return user ? json({ user }) : json({ error: 'Not signed in' }, 401)
  }

  if (action === 'logout') {
    if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)
    return json({ ok: true }, 200, { 'Set-Cookie': clearSession() })
  }

  const callback = `${url.origin}/api/auth/callback`

  if (action === 'login') {
    const state = randomBytes(24).toString('hex')
    const to = new URL('https://github.com/login/oauth/authorize')
    to.search = new URLSearchParams({ client_id: process.env.GITHUB_CLIENT_ID, redirect_uri: callback, state, allow_signup: 'false' })
    return redirect(to.href, [cookie(STATE, state, 600)])
  }

  if (action === 'callback') {
    const drop = cookie(STATE, '', 0)
    const state = url.searchParams.get('state')
    const code = url.searchParams.get('code')
    if (!code || !state || state !== readCookie(req, STATE)) return redirect('/?login=failed', [drop])
    const user = await githubUser(code, callback).catch(() => null)
    if (!user?.id) return redirect('/?login=failed', [drop])
    if (!isAllowed(user)) return redirect('/?login=denied', [drop])
    return redirect('/', [drop, sessionCookie(user)])
  }

  return json({ error: 'Not found' }, 404)
}
