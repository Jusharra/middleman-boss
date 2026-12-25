// Finding and buying numbers in CallFire.
import { call, get, pages, place, send } from './callfire.js'
import { pretty } from '../../src/lib/voice.js'

const SHOWN = 100
const WAITS = [500, 1000, 1500, 2000]
const FAILED = ['ERRORED', 'PAYMENT_ERROR', 'VOID', 'REJECTED', 'WAIT_FOR_PAYMENT']

// Turns the page's filters into a CallFire search, or { problem }.
export function searchFor({ type, area = '', zip = '', city = '', state = '', digits = '', match = 'contains' }) {
  if (area && !/^\d{3}$/.test(area)) return { problem: 'An area code is 3 digits' }
  if (zip && !/^\d{5}$/.test(zip)) return { problem: 'A ZIP is 5 digits' }
  if (state && !/^[A-Za-z]{2}$/.test(state)) return { problem: 'Use the 2-letter state, like CA' }
  if (city && !/^[A-Za-z .'-]{2,40}$/.test(city)) return { problem: 'That city name does not look right' }
  if (digits && !/^\d{1,7}$/.test(digits)) return { problem: 'Enter up to 7 digits to look for' }
  if (type === 'tollfree') {
    if (area && !area.startsWith('8')) return { problem: 'Toll-free numbers start with 8, like 855 or 877' }
    return { path: '/numbers/tollfree', query: { limit: SHOWN, pattern: area ? `${area.slice(0, 2)}*` : '8**' } }
  }
  if (!area && !zip && !city && !state) return { problem: 'Enter an area code, ZIP, city or state' }
  // CallFire can only narrow by the start of a number. The page's other matches are picked from what it returns.
  const prefix = area && `1${area}${match === 'starts' ? digits.slice(0, 3) : ''}`
  return { path: '/numbers/local', query: { limit: SHOWN, ...(prefix && { prefix }), ...(zip && { zipcode: zip }), ...(city && { city }), ...(state && { state: state.toUpperCase() }) } }
}

export async function search(filters) {
  const { problem, path, query } = searchFor(filters)
  if (problem) return { problem }
  const { items = [] } = await (await call(path, query)).json()
  const { area, digits, match } = filters
  const fits = (n) => {
    const local = n.slice(-7)
    if (area && n.slice(-10, -7) !== area) return false
    if (!digits) return true
    return match === 'starts' ? local.startsWith(digits) : match === 'ends' ? local.endsWith(digits) : local.includes(digits)
  }
  return {
    looked: items.length,
    numbers: items.filter((n) => fits(String(n.number))).map((n) => ({
      number: pretty(n.number), city: place({ city: n.region?.city }), state: n.region?.state || '', zip: n.region?.zipcode || '', tollFree: filters.type === 'tollfree',
    })),
  }
}

// What the account has left, and what its latest numbers cost. CallFire has no way to ask a price before ordering.
export async function wallet() {
  const [plan, orders] = await Promise.allSettled([get('/me/billing/plan-usage'), get('/orders', { limit: 100 })])
  const past = (orders.value?.items || []).sort((a, b) => (b.created || 0) - (a.created || 0))
  const cost = (kind) => past.find((o) => o[kind]?.unitCost > 0 && o[kind]?.fulfilled?.length)?.[kind].unitCost ?? null
  return { credits: plan.value?.totalRemainingCredits ?? null, local: cost('localNumbers'), tollfree: cost('tollFreeNumbers') }
}

// The whole list, not one number: a single lookup answers with an error for numbers the account does not have.
const owned = async (number) => (await pages('/numbers/leases')).items.some((l) => l.number === number)

// Buys exactly one number, once. Returns { problem } only when CallFire is known not to have sold it.
export async function buy(number, wait = (ms) => new Promise((r) => setTimeout(r, ms))) {
  if (await owned(number)) return { problem: 'You already have that number. It is on your Active Numbers page' }
  const { id } = await send('POST', '/orders/numbers', { numbers: [number] })
  let order = {}
  for (const ms of WAITS) {
    await wait(ms)
    order = await get(`/orders/${id}`).catch(() => order)
    const got = [order.localNumbers, order.tollFreeNumbers].some((k) => k?.fulfilled?.some((n) => String(n).endsWith(number.slice(-10))))
    if (got) return { bought: true, number: pretty(number), cost: order.totalCost ?? null }
    if (order.status === 'FINISHED') return { problem: 'Someone else got that number first. Pick another one' }
    if (FAILED.includes(order.status)) {
      const money = ['PAYMENT_ERROR', 'WAIT_FOR_PAYMENT'].includes(order.status)
      return { problem: `CallFire did not finish the order (${order.status.toLowerCase().replaceAll('_', ' ')})${money ? '. Add credit or check your card in CallFire' : ''}` }
    }
  }
  return { bought: false, number: pretty(number), order: String(id || '') }
}
