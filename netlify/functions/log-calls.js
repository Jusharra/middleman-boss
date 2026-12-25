// Runs by itself every 10 minutes on the live site. It has no web address.
import { configured as airtable } from '../lib/airtable.js'
import { configured as callfire } from '../lib/callfire.js'
import { logCalls } from '../lib/calllog.js'

export const config = { schedule: '*/10 * * * *' }

export default async () => {
  if (!airtable() || !callfire()) return
  const saved = await logCalls()
  if (saved) console.log(`Saved ${saved} calls to Airtable`)
}
