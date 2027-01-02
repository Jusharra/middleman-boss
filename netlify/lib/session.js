// Signed login cookie. No database: the cookie itself proves who signed in.
import { createHmac, timingSafeEqual } from 'node:crypto'
import { seal, unseal } from './secret.js'

const NAME = '__Host-hq_session'
const DAYS = 30
export const GOOGLE_STATE = '__Host-hq_google'

export const configured = () =>
  Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET && process.env.ADMIN_GITHUB_USERS && process.env.SESSION_SECRET?.length >= 32)

// ADMIN_GITHUB_USERS is a comma-separated list of GitHub user ids or usernames.
export const isAllowed = ({ id, login }) => {
  const list = (process.env.ADMIN_GITHUB_USERS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
  return list.includes(String(id)) || list.includes(String(login).toLowerCase())
}

const sign = (body) => createHmac('sha256', process.env.SESSION_SECRET).update(body).digest('base64url')

export const cookie = (name, value, maxAge) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`

export const readCookie = (req, name) =>
  (req.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(name + '='))?.slice(name.length + 1)

export const sessionCookie = ({ id, login }) => {
  const body = Buffer.from(JSON.stringify({ id, login, exp: Date.now() + DAYS * 864e5 })).toString('base64url')
  return cookie(NAME, `${body}.${sign(body)}`, DAYS * 86400)
}

// Permission to publish website edits to GitHub. It is encrypted, tied to one account, and lives only in that person's browser.
const PUBLISH = '__Host-hq_publish'
const PUBLISH_DAYS = 7
const owner = (id) => `github publish ${id}`

export const publishCookie = (token, { id }) => cookie(PUBLISH, seal(JSON.stringify({ token, exp: Date.now() + PUBLISH_DAYS * 864e5 }), owner(id)), PUBLISH_DAYS * 86400)
export const clearPublish = () => cookie(PUBLISH, '', 0)

export const publishToken = (req) => {
  const user = getUser(req)
  const saved = user && unseal(readCookie(req, PUBLISH) || '', owner(user.id))
  if (!saved) return ''
  const { token, exp } = JSON.parse(saved)
  return exp > Date.now() ? token : ''
}

export const clearSession = () => cookie(NAME, '', 0)

// Returns { id, login } for a valid, unexpired, still-allowed session, otherwise null.
export const getUser = (req) => {
  if (!configured()) return null
  const [body, mac] = (readCookie(req, NAME) || '').split('.')
  if (!body || !mac) return null
  const want = Buffer.from(sign(body))
  const got = Buffer.from(mac)
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null
  const { id, login, exp } = JSON.parse(Buffer.from(body, 'base64url').toString())
  if (!(exp > Date.now()) || !isAllowed({ id, login })) return null
  return { id, login }
}
