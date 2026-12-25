// Small read-only CallFire client, plus the mapping from CallFire's shapes to the ones the pages use.
const API = 'https://api.callfire.com/v2'
const PAGE = 100
const DAY = 86_400_000

export const configured = () => Boolean(process.env.CALLFIRE_LOGIN && process.env.CALLFIRE_PASSWORD)

const credentials = () => [process.env.CALLFIRE_LOGIN, process.env.CALLFIRE_PASSWORD].map((v) => (v || '').trim())

// Explains a refusal in CallFire's own words. The log line carries the shape of the saved login, never the login itself.
async function refusal(path, res) {
  const [login, password] = credentials()
  const body = await res.text().catch(() => '')
  let said = ''
  try {
    said = JSON.parse(body).message || ''
  } catch {
    said = /<html/i.test(body) ? 'a web page instead of an API reply' : body
  }
  for (const secret of [login, password]) said = said.replaceAll(secret, '…')
  said = said.replace(/\s+/g, ' ').trim().slice(0, 200)

  const looks = (v) => `${v.length} characters, ${/^[a-f0-9]+$/i.test(v) ? 'plain code' : v.includes('@') ? 'email' : /^[a-z0-9]+$/i.test(v) ? 'letters and digits' : 'has symbols or spaces'}`
  console.warn(`CallFire refused ${path}: ${res.status}, said "${said}", from ${res.headers.get('server') || 'unknown'}. Login: ${looks(login)}. Password: ${looks(password)}. Same value: ${login === password}`)

  const why = res.status === 403 ? 'It says this login is not allowed to do that' : 'It says the login is not valid'
  return `CallFire refused the request (code ${res.status}). ${why}${said ? `: "${said.replace(/\.$/, '')}"` : ''}`
}

export async function call(path, query = {}, timeout = 8000) {
  const res = await fetch(`${API}${path}?${new URLSearchParams(query)}`, {
    headers: {
      Authorization: `Basic ${Buffer.from(credentials().join(':')).toString('base64')}`,
      Accept: path.endsWith('.mp3') ? 'audio/mpeg' : 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': 'middleman-hq/1.0',
    },
    signal: AbortSignal.timeout(timeout),
  }).catch(() => null)
  if (!res) throw new Error('CallFire did not answer. Try again in a minute')
  if (res.status === 401 || res.status === 403) throw new Error(await refusal(path, res))
  if (!res.ok) throw new Error(`CallFire did not accept that request (${path.split('/').slice(1, 3).join(' ')}, code ${res.status})`)
  return res
}

const get = async (path, query) => (await call(path, query)).json()

export async function pages(path, query = {}, max = 1000) {
  const first = await get(path, { ...query, limit: PAGE, offset: 0 })
  const items = first.items || []
  const total = Math.min(first.totalCount || items.length, max)
  const offsets = []
  for (let at = PAGE; at < total; at += PAGE) offsets.push(at)
  while (offsets.length) {
    const some = await Promise.all(offsets.splice(0, 3).map((offset) => get(path, { ...query, limit: PAGE, offset })))
    items.push(...some.flatMap((p) => p.items || []))
  }
  return { items, total: first.totalCount || items.length }
}

export const pretty = (n) => {
  const d = String(n || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '')
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : String(n || '')
}

export const place = (region) => {
  const city = (region?.city || '').toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())
  return [city, region?.state].filter(Boolean).join(' ')
}

const toNumber = (lease, config) => {
  const t = config?.callTrackingConfig
  return {
    number: pretty(lease.number),
    city: place(lease.region),
    labels: lease.labels || [],
    status: lease.status || '',
    renews: lease.leaseEnd ? new Date(lease.leaseEnd).toISOString() : '',
    type: config?.configType || '',
    forwardTo: (t?.transferNumbers || []).map(pretty),
    whisper: Boolean(t?.whisperSoundId),
    greeting: Boolean(t?.introSoundId),
    screen: Boolean(t?.screen),
    recorded: Boolean(t?.recorded),
    voicemail: Boolean(t?.voicemail),
  }
}

const toCall = (c) => {
  const records = c.records || []
  const result = c.finalCallResult || records.at(-1)?.result || ''
  const recording = records.flatMap((r) => r.recordings || []).find((r) => r.state !== 'ERROR')
  const started = records[0]?.originateTime || records[0]?.answerTime || c.created || c.modified
  return {
    id: `cf${c.id}`,
    date: new Date(started || 0).toISOString(),
    caller: pretty(c.fromNumber) || 'Unknown caller',
    tracking: pretty(c.toNumber),
    status: ['LA', 'XFER', 'XFER_LEG'].includes(result) ? 'Answered' : 'Missed',
    result,
    duration: records.reduce((s, r) => s + (r.duration || 0), 0),
    recording: recording ? `/api/callfire?recording=${recording.id}` : '',
  }
}

// Each part fails on its own, so a problem with the call log does not hide the numbers.
export async function account(now = Date.now(), days = 180) {
  const [leases, configs, calls] = await Promise.allSettled([
    pages('/numbers/leases'),
    pages('/numbers/leases/configs'),
    pages('/calls', { inbound: true, intervalBegin: now - days * DAY }),
  ])
  const items = (r) => (r.status === 'fulfilled' ? r.value.items : [])
  const byNumber = Object.fromEntries(items(configs).map((c) => [c.number, c]))
  return {
    connected: leases.status === 'fulfilled',
    error: [...new Set([leases, configs, calls].filter((r) => r.status === 'rejected').map((r) => r.reason.message))].join('. '),
    numbers: items(leases).map((l) => toNumber(l, byNumber[l.number])),
    calls: items(calls).map(toCall).sort((a, b) => b.date.localeCompare(a.date)),
    callTotal: calls.value?.total || 0,
    days,
  }
}
