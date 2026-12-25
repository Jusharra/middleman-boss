// Runs by itself every 4 hours on the live site. It has no web address. Each keyword is checked once a week.
import { configured } from '../lib/airtable.js'
import { checkDue } from '../lib/rankings.js'
import { SerpError } from '../lib/serp.js'

export const config = { schedule: '20 */4 * * *' }

export default async () => {
  if (!configured() || !process.env.SESSION_SECRET) return
  try {
    const checked = await checkDue()
    if (checked) console.log(`Checked ${checked} keyword rankings`)
  } catch (e) {
    if (!(e instanceof SerpError)) throw e
    console.log(`Rankings not checked: ${e.message}`)
  }
}
