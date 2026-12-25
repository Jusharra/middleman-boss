// CallFire connection point. Not wired yet.
// Credentials go in Netlify environment variables (CALLFIRE_LOGIN, CALLFIRE_PASSWORD), never in the browser or in chat.
// Endpoints still need to be confirmed against CallFire's v2 docs before enabling.
import { getUser } from '../lib/session.js'

export default async (req) => {
  if (!getUser(req)) return Response.json({ error: 'Not signed in' }, { status: 401 })
  if (!process.env.CALLFIRE_LOGIN || !process.env.CALLFIRE_PASSWORD) {
    return Response.json({ error: 'CallFire is not connected yet' }, { status: 501 })
  }
  return Response.json({ error: 'CallFire actions are not built yet' }, { status: 501 })
}
