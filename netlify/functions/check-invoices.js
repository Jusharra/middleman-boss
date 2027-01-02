// Runs by itself every hour on the live site, so paid invoices are marked paid even when HQ is closed. It has no web address.
import { configured } from '../lib/airtable.js'
import { checkInvoices } from '../lib/billing.js'

export const config = { schedule: '20 * * * *' }

export default async () => {
  if (!configured()) return
  const changed = await checkInvoices()
  if (changed) console.log(`Updated ${changed} invoices from Stripe`)
}
