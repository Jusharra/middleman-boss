// Temporary: checks which mail servers this site can reach. No sign-in details are used. Removed right after the check.
import { connect } from 'node:tls'
export const config = { path: '/api/reach-3ada7285cee5513c' }
const SERVERS = [['imap.gmail.com', 993], ['imap.mail.yahoo.com', 993], ['imap.hostinger.com', 993], ['smtp.gmail.com', 465], ['smtp.mail.yahoo.com', 465], ['smtp.hostinger.com', 465]]
const hello = ([host, port]) => new Promise((done) => {
  const at = Date.now()
  const end = (said) => { s.destroy(); done({ host, port, said: String(said).slice(0, 60), ms: Date.now() - at }) }
  const s = connect({ host, port, servername: host }, () => {})
  s.setTimeout(6000, () => end('timed out'))
  s.once('data', end)
  s.once('error', (e) => end('error ' + e.code))
})
export default async () => {
  const mail = await Promise.all(SERVERS.map(hello))
  let ai = 'no key'
  if (process.env.ANTHROPIC_API_KEY && process.env.ANTHROPIC_BASE_URL) {
    const r = await fetch(process.env.ANTHROPIC_BASE_URL + '/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 10, messages: [{ role: 'user', content: 'Say ok' }] }) })
    ai = r.status + ' ' + (await r.text()).slice(0, 200)
  }
  return Response.json({ mail, ai, node: process.version })
}
