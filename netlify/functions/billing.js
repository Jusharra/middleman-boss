// The Billing page's door to Stripe. Refuses every request unless it carries a valid GitHub sign-in.
//   GET  /api/billing  -> is Stripe connected, after checking which invoices were paid
//   POST /api/billing  { action: connect | disconnect | send | remind | paid | cancel, ... }
// The Stripe key goes in once, is encrypted, and is never sent back.
import { getUser } from '../lib/session.js'
import { AirtableError, configured } from '../lib/airtable.js'
import { StripeError, changeInvoice, checkInvoices, readKey, saveKey, sendInvoice } from '../lib/billing.js'

export const config = { path: '/api/billing' }

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const isId = (v) => /^rec[A-Za-z0-9]{14}$/.test(v)
const change = (what) => ({ id }) => (isId(id) ? changeInvoice(id, what) : 'Unknown invoice')

const actions = {
  connect({ key }) {
    const clean = String(key ?? '').trim()
    if (/^pk_/.test(clean)) return 'That is the publishable key. HQ needs the secret one, which starts with rk_ or sk_'
    if (/^(rk|sk)_test_/.test(clean)) return 'That is a test key. Switch Stripe out of test mode and copy the live one'
    if (!/^(rk|sk)_live_\w{10,300}$/.test(clean)) return 'That does not look like a Stripe key. It starts with rk_ or sk_'
    return saveKey(clean)
  },
  disconnect: () => saveKey(''),
  send: (r) => sendInvoice(r),
  remind: change('remind'),
  paid: change('paid'),
  cancel: change('cancel'),
}

export default async (req) => {
  if (!getUser(req)) return json({ error: 'Sign in first' }, 401)
  if (!configured()) return json({ error: 'Airtable is not connected yet' }, 501)
  try {
    if (req.method === 'GET') {
      const key = await readKey()
      if (!key) return json({ connected: false })
      const out = { connected: true }
      return json(await checkInvoices().then((changed) => ({ ...out, changed }), (e) => {
        if (e instanceof StripeError) return { ...out, problem: e.message }
        throw e
      }))
    }
    if (req.method !== 'POST') return json({ error: 'Use GET or POST' }, 405)
    if (!req.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'Send JSON' }, 415)
    const body = await req.json().catch(() => null)
    if (!body || !Object.hasOwn(actions, body.action)) return json({ error: 'Unknown change' }, 400)
    const out = await actions[body.action](body)
    return typeof out === 'string' ? json({ error: out }, 400) : json({ ok: true, ...out })
  } catch (e) {
    if (e instanceof StripeError || e instanceof AirtableError) return json({ error: e.message }, 502)
    throw e
  }
}
