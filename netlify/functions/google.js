// Google sends you back here after you sign in to connect a Gmail inbox.
//   GET /api/google/callback
import { list, update } from '../lib/airtable.js'
import { finish } from '../lib/google.js'
import { lockGoogle, loginOf } from '../lib/inboxes.js'
import { MailError, testLogin } from '../lib/mail.js'
import { GOOGLE_STATE, cookie, getUser, readCookie } from '../lib/session.js'

export const config = { path: '/api/google/callback' }

const back = (to) => new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': 'no-store', 'Set-Cookie': cookie(GOOGLE_STATE, '', 0) } })

export default async (req) => {
  if (!getUser(req)) return back('/')
  const url = new URL(req.url)
  const [state, id] = (readCookie(req, GOOGLE_STATE) || '').split('.')
  if (!state || state !== url.searchParams.get('state')) return back('/outreach')
  const inbox = (await list('Inboxes')).find((r) => r.id === id)
  if (!inbox) return back('/outreach')
  try {
    const code = url.searchParams.get('code')
    if (!code) throw new MailError('The Google sign-in was cancelled. Edit this inbox to try again')
    const login = loginOf(inbox)
    login.google = await finish(login.google, code, url.origin + config.path)
    await testLogin(login)
    await update('Inboxes', id, { Password: lockGoogle(login.google, login.mailbox), On: true, Problem: '' })
    return back(`/outreach?connected=${id}`)
  } catch (e) {
    if (!(e instanceof MailError)) throw e
    await update('Inboxes', id, { Problem: e.message })
    return back('/outreach')
  }
}
