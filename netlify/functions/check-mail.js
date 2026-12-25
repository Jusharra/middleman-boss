// Runs by itself every 15 minutes on the live site. It has no web address.
import { configured } from '../lib/airtable.js'
import { checkAll } from '../lib/inboxes.js'

export const config = { schedule: '*/15 * * * *' }

export default async () => {
  if (!configured() || !process.env.SESSION_SECRET) return
  const saved = await checkAll()
  if (saved) console.log(`Saved ${saved} business emails`)
}
