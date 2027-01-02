// Invoices: one Revenue Ledger row in Airtable for each Stripe invoice. The row is saved before the email goes out,
// so nothing can be billed twice even if a later step fails.
import { create, list, remove, update, updateAll } from './airtable.js'
import { seal, unseal } from './secret.js'
import { day } from './shape.js'
import { StripeError, stripe, testKey } from './stripe.js'
import { ENTRY, MAX_LINES, MODELS, addDays, cents } from '../../src/lib/billing.js'

const NAME = 'Stripe'
const row = async () => (await list('Connections')).find((r) => r.fields.Name === NAME)
export const readKey = async () => unseal((await row())?.fields.Key, NAME)

export async function saveKey(key) {
  if (key) await testKey(key)
  const there = await row()
  const Key = key ? seal(key, NAME) : ''
  if (there) await update('Connections', there.id, { Key })
  else if (key) await create('Connections', [{ Name: NAME, Key }])
}

const itemsOf = (r) => (r.fields.Items || '').split('\n').filter(Boolean)
const open = (r) => r.fields['Stripe Invoice'] && !['Paid', 'Cancelled'].includes(r.fields.Status)
const text = (v, max) => String(v ?? '').trim().slice(0, max)

async function customerFor(key, partner, email, ref) {
  const body = { name: partner.fields.Company, email }
  const known = partner.fields['Stripe Customer']
  if (known) {
    try {
      return (await stripe(key, `/customers/${known}`, { body })).id
    } catch (e) {
      // Another Stripe account, or test and live: that customer isn't there, so make a new one.
      if (e.code !== 'resource_missing') throw e
    }
  }
  const { id } = await stripe(key, '/customers', { body: { ...body, metadata: { hq_partner: partner.id } }, once: `${ref}-customer` })
  await update('Partners', partner.id, { 'Stripe Customer': id })
  return id
}

const facts = (i) => ({ 'Invoice Number': i.number || '', ...(i.hosted_invoice_url && { 'Pay Link': i.hosted_invoice_url }) })

export async function sendInvoice({ partnerId, email, lines, due, note, ref }) {
  const to = text(email, 200)
  const days = Number(due)
  if (!/^[^\s@,<>"]+@[^\s@,<>"]+\.[^\s@,<>"]+$/.test(to)) return 'Type the email to send it to'
  if (!/^[\w-]{16,64}$/.test(ref || '')) return 'Reload the page and try again'
  if (!Number.isInteger(days) || days < 0 || days > 30) return 'Pick when it is due'
  if (!Array.isArray(lines) || !lines.length) return 'Pick at least one thing to charge for'
  if (lines.length > MAX_LINES) return `Bill up to ${MAX_LINES} things at a time. Untick some and send the rest after`
  const clean = lines.map((l) => ({ key: text(l?.key, 60), what: [text(l?.what, 200), text(l?.note, 100)].filter(Boolean).join(', '), amount: Math.round(Number(l?.amount) * 100) }))
  if (clean.some((l) => !/^[\w-]+$/.test(l.key) || !l.what || !(l.amount > 0)) || new Set(clean.map((l) => l.key)).size !== clean.length) return 'Something on this invoice does not look right. Reload the page and try again'
  const total = clean.reduce((s, l) => s + l.amount, 0)
  if (total < 50) return 'Stripe needs an invoice of at least 50 cents'

  const key = await readKey()
  if (!key) return 'Connect Stripe first'
  const [partners, ledger, deals] = await Promise.all([list('Partners'), list('Revenue Ledger'), list('Agreements')])
  const partner = partners.find((p) => p.id === partnerId)
  if (!partner) return 'That partner is no longer on the list'
  const billed = new Set(ledger.filter((r) => r.fields.Status !== 'Cancelled').flatMap(itemsOf))
  if (clean.some((l) => billed.has(l.key))) return 'Part of this is already on an invoice. Reload the page to see it'
  const deal = deals.find((a) => a.fields.Partner?.includes(partnerId) && a.fields.Status === 'Active')
  const type = Object.keys(MODELS).find((k) => MODELS[k] === deal?.fields.Model)

  const customer = await customerFor(key, partner, to, ref)
  const made = await stripe(key, '/invoices', {
    once: `${ref}-invoice`,
    body: { customer, collection_method: 'send_invoice', days_until_due: days, auto_advance: false, pending_invoice_items_behavior: 'exclude', currency: 'usd', ...(text(note, 1000) && { description: text(note, 1000) }), metadata: { hq_partner: partnerId } },
  })
  const drop = () => stripe(key, `/invoices/${made.id}`, { method: 'DELETE' }).catch(() => {})
  let saved
  try {
    // Stripe takes 50 lines at a time.
    for (let i = 0; i < clean.length; i += 50) await stripe(key, `/invoices/${made.id}/add_lines`, { once: `${ref}-lines-${i}`, body: { lines: clean.slice(i, i + 50).map((l) => ({ description: l.what, amount: l.amount })) } })
    const today = day(new Date())
    ;[saved] = await create('Revenue Ledger', [{
      Date: today, Period: today.slice(0, 7), Type: ENTRY[type] || 'Other', Amount: cents(total / 100), Status: 'Owed', Partner: [partnerId], ...(deal && { Agreement: [deal.id] }),
      Due: addDays(today, days), 'Stripe Invoice': made.id, Items: clean.map((l) => l.key).join('\n'), Notes: `${clean.length} ${clean.length === 1 ? 'item' : 'items'} billed from HQ`,
    }])
  } catch (e) {
    await drop()
    throw e
  }

  let sent
  try {
    sent = await stripe(key, `/invoices/${made.id}/send`, { once: `${ref}-send` })
  } catch (e) {
    // Ask Stripe what really happened before undoing anything.
    const now = await stripe(key, `/invoices/${made.id}`, { method: 'GET' }).catch(() => null)
    if (now?.status === 'draft' && e.known) {
      await drop()
      await remove('Revenue Ledger', saved)
      throw e
    }
    if (now?.status !== 'open') return { warning: "Stripe didn't say if this invoice went out. It is on your list. Check it in Stripe before you send another" }
    await update('Revenue Ledger', saved, { ...facts(now), Status: 'Invoiced' })
    return { warning: 'The invoice is made, but the email may not have gone out. Use Send a reminder to email it again' }
  }
  // It is sent. If Airtable fails now, the next check fills in the rest, so the page must not invite sending it twice.
  try {
    await update('Revenue Ledger', saved, { ...facts(sent), Status: 'Invoiced' })
    await create('Activities', [{ Activity: `Invoice ${sent.number || ''} sent, $${(total / 100).toFixed(2)}`, Type: 'Email', Date: new Date().toISOString(), Partner: [partnerId], Done: true }])
  } catch {
    return { warning: 'The invoice was sent, but HQ could not finish updating its list. Do not send it again' }
  }
  return {}
}

async function settle(r, fields) {
  await update('Revenue Ledger', r.id, fields, true)
  // The jobs on a paid invoice count as paid on the partner's page too.
  const jobs = itemsOf(r).filter((k) => /^rec[A-Za-z0-9]{14}$/.test(k))
  if (fields.Status === 'Paid' && jobs.length) await updateAll('Opportunities', jobs, { 'Commission Payment': 'Paid' })
}

const paidDay = (i) => day(i.status_transitions?.paid_at ? new Date(i.status_transitions.paid_at * 1000) : new Date())

// Asks Stripe about every invoice that isn't settled yet.
export async function checkInvoices() {
  const key = await readKey()
  if (!key) return 0
  let changed = 0
  for (const r of (await list('Revenue Ledger')).filter(open)) {
    let i
    try {
      i = await stripe(key, `/invoices/${r.fields['Stripe Invoice']}`, { method: 'GET' })
    } catch (e) {
      if (e.code === 'resource_missing') continue
      throw e
    }
    const fields = i.status === 'paid' ? { ...facts(i), Status: 'Paid', 'Paid On': paidDay(i) } : i.status === 'void' ? { Status: 'Cancelled' } : i.status === 'open' && r.fields.Status !== 'Invoiced' ? { ...facts(i), Status: 'Invoiced' } : null
    if (!fields) continue
    await settle(r, fields)
    changed++
  }
  return changed
}

// what: remind | paid | cancel
export async function changeInvoice(id, what) {
  const r = (await list('Revenue Ledger')).find((x) => x.id === id)
  if (!r || !open(r)) return 'That invoice is already settled. Reload the page to see it'
  const key = await readKey()
  if (!key) return 'Connect Stripe first'
  const at = `/invoices/${r.fields['Stripe Invoice']}`
  let now
  try {
    now = await stripe(key, at, { method: 'GET' })
  } catch (e) {
    // Made in another Stripe account, or deleted there. It can still be taken off the list.
    if (e.code !== 'resource_missing') throw e
    return what === 'cancel' ? settle(r, { Status: 'Cancelled' }) : "This invoice isn't in the Stripe account that is connected now. You can only cancel it here"
  }
  if (now.status === 'paid') {
    await settle(r, { ...facts(now), Status: 'Paid', 'Paid On': paidDay(now) })
    return 'Good news: Stripe says it is already paid'
  }
  if (what === 'remind') {
    await stripe(key, `${at}/send`)
    return void (await update('Revenue Ledger', id, { ...facts(now), Status: 'Invoiced' }))
  }
  if (what === 'paid') {
    if (now.status === 'draft') return 'That invoice was never sent. Cancel it instead'
    await stripe(key, `${at}/pay`, { body: { paid_out_of_band: true } })
    return settle(r, { Status: 'Paid', 'Paid On': day(new Date()) })
  }
  if (now.status === 'draft') await stripe(key, at, { method: 'DELETE' })
  else if (now.status !== 'void') await stripe(key, `${at}/void`)
  await settle(r, { Status: 'Cancelled' })
}

export { StripeError }
