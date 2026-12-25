// Small Airtable client. Airtable allows 5 requests a second per base, so requests start at least 220 ms apart.
const GAP = 220
let next = 0

const pace = async () => {
  const now = Date.now()
  const at = Math.max(now, next)
  next = at + GAP
  if (at > now) await new Promise((r) => setTimeout(r, at - now))
}

export class AirtableError extends Error {
  constructor(status) {
    super(
      status === 401 || status === 403 || status === 404
        ? 'Airtable refused the token. Check that it can read and write records in the Middleman Mafia HQ base'
        : status === 429
          ? 'Airtable is busy. Wait 30 seconds and try again'
          : 'Airtable did not accept that request',
    )
    this.status = status
  }
}

const call = async (table, { method = 'GET', query, body } = {}) => {
  await pace()
  const url = new URL(`https://api.airtable.com/v0/${process.env.AIRTABLE_BASE_ID}/${encodeURIComponent(table)}`)
  for (const [k, v] of query || []) url.searchParams.append(k, v)
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${process.env.AIRTABLE_TOKEN}`, ...(body && { 'Content-Type': 'application/json' }) },
    ...(body && { body: JSON.stringify(body) }),
  })
  if (!res.ok) throw new AirtableError(res.status)
  return res.json()
}

export const configured = () => Boolean(process.env.AIRTABLE_TOKEN && process.env.AIRTABLE_BASE_ID)

export async function list(table, { sort, max = Infinity } = {}) {
  const records = []
  let offset
  do {
    const query = [['pageSize', '100']]
    if (sort) query.push(['sort[0][field]', sort], ['sort[0][direction]', 'desc'])
    if (offset) query.push(['offset', offset])
    const page = await call(table, { query })
    records.push(...page.records)
    offset = page.offset
  } while (offset && records.length < max)
  return records.slice(0, max)
}

// With typecast, Airtable makes a new menu choice when a label is new.
export const update = (table, id, fields, typecast = false) => call(table, { method: 'PATCH', body: { records: [{ id, fields }], ...(typecast && { typecast }) } })

export const remove = (table, id) => call(table, { method: 'DELETE', query: [['records[]', id]] })

const tens = (all) => Array.from({ length: Math.ceil(all.length / 10) }, (_, i) => all.slice(i * 10, i * 10 + 10))

export async function updateAll(table, ids, fields) {
  for (const group of tens(ids)) await call(table, { method: 'PATCH', body: { records: group.map((id) => ({ id, fields })) } })
}

export async function removeAll(table, ids) {
  for (const group of tens(ids)) await call(table, { method: 'DELETE', query: group.map((id) => ['records[]', id]) })
}

export async function create(table, rows, typecast = false) {
  let made = 0
  const ids = []
  try {
    for (; made < rows.length; made += 10) {
      const page = await call(table, { method: 'POST', body: { records: rows.slice(made, made + 10).map((fields) => ({ fields })), ...(typecast && { typecast }) } })
      ids.push(...page.records.map((r) => r.id))
    }
    return ids
  } catch (e) {
    e.made = made
    throw e
  }
}
