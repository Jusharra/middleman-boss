// Small Stripe client: makes, sends and looks up invoices. The key stays on the server and is never logged.
const VERSION = '2024-06-20'
const WAIT = 8000

// known: Stripe answered, so nothing happened. Without an answer the request may still have gone through.
export class StripeError extends Error {
  constructor(message, { status = 0, code = '' } = {}) {
    super(message)
    Object.assign(this, { status, code, known: status > 0 && status < 500 })
  }
}

// Stripe reads nested values as form fields, like lines[0][amount]=4500.
function flat(value, name = '', out = new URLSearchParams()) {
  if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) flat(v, name ? `${name}[${k}]` : k, out)
  else if (value !== undefined && value !== null) out.append(name, String(value))
  return out
}

const HELP = {
  401: 'Stripe refused the key. Make a new one in Stripe and connect it again',
  403: 'That key is missing a permission. It needs Write for Customers and for Invoices',
  429: 'Stripe is busy. Try again in a minute',
}

export async function stripe(key, path, { method = 'POST', body, once } = {}) {
  let res, out
  try {
    res = await fetch(`https://api.stripe.com/v1${path}`, {
      method, signal: AbortSignal.timeout(WAIT),
      headers: { Authorization: `Bearer ${key}`, 'Stripe-Version': VERSION, ...(once && { 'Idempotency-Key': once }), ...(body && { 'Content-Type': 'application/x-www-form-urlencoded' }) },
      ...(body && { body: flat(body).toString() }),
    })
    out = await res.json()
  } catch {
    throw new StripeError("Stripe didn't answer. Wait a minute, then try again")
  }
  if (res.ok) return out
  const { code, type, message } = out.error || {}
  console.error('stripe', method, path.replace(/_[A-Za-z0-9]+/g, '_x'), res.status, type || '', code || '')
  throw new StripeError(HELP[res.status] || (res.status < 500 && message ? `Stripe said: ${message.replace(/\.$/, '')}` : 'Stripe had a problem. Try again in a minute'), { status: res.status, code })
}

export async function testKey(key) {
  await stripe(key, '/customers?limit=1', { method: 'GET' })
  await stripe(key, '/invoices?limit=1', { method: 'GET' })
}
