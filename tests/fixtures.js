// A tiny stand-in for the Airtable base, in the format Airtable's web API returns.
const rec = (n) => 'rec' + String(n).padStart(14, '0')
const row = (id, fields, createdTime = '2026-12-20T18:00:00.000Z') => ({ id, createdTime, fields })

export const ids = { site: rec(1), niche: rec(2), city: rec(3), terr: rec(4), partner: rec(5), number: rec(6), lead: rec(7), job: rec(8), repeat: rec(9), deal: rec(10), listing: rec(11) }

export const base = () => ({
  Niches: [row(ids.niche, { Niche: 'Water Heater', Industry: 'Home Services', Category: 'Plumbing', Urgency: 'Urgent', Status: 'Active' }), row(rec(20), { Niche: 'Porta Potty', Industry: 'Events / Rentals', Category: 'Portable Toilets' })],
  Cities: [row(ids.city, { City: 'Fargo', State: 'ND' })],
  Sites: [row(ids.site, { 'Site Name': 'Appliance Heros', 'GitHub Repo': 'https://github.com/Jusharra/applianceheros', Status: 'Building' })],
  Territories: [row(ids.terr, { Territory: 'Water Heater - Fargo, ND', Niche: [ids.niche], City: [ids.city], Site: [ids.site], 'Current Partner': [ids.partner], Stage: 'Live - Free Trial', 'Free Calls Allowed': 1, 'Free Calls Used': 1 })],
  Partners: [row(ids.partner, { Company: 'North Plumbing', Stage: 'Free Trial' })],
  Agreements: [row(rec(30), { Partner: [ids.partner], Status: 'Active', 'Commission %': 0.15 })],
  Opportunities: [
    row(ids.lead, { Pipeline: 'Customer Leads', Stage: 'New Lead', 'Contact Name': 'Ann', Service: 'Repair', Value: 500, 'Source (Territory)': [ids.terr] }),
    row(ids.job, { Pipeline: 'Customer Leads', Stage: 'Paid', 'Contact Name': 'Bob', 'Contact Phone': '(701) 555-0100', Service: 'Replacement', 'Final Job Value': 2000, 'Commission %': 0.15, 'Job Status': 'Done', 'Commission Payment': 'Unpaid', 'Job Date': '2026-12-10', Partner: [ids.partner] }),
    row(ids.repeat, { Pipeline: 'Customer Leads', Stage: 'Job Done', 'Contact Name': 'Bob', 'Contact Phone': '701-555-0100', Service: 'Repair', 'Final Job Value': 1000, 'Commission %': 0.15, 'Job Status': 'Done', 'Commission Payment': 'Paid', 'Job Date': '2026-12-18', Partner: [ids.partner] }),
    row(ids.deal, { Pipeline: 'Partner Deals', Stage: 'Negotiating', Opportunity: 'North Plumbing deal' }),
  ],
  'Phone Numbers': [row(ids.number, { 'Tracking Number': '(701) 555-0199', Territory: [ids.terr], Partner: [ids.partner], Status: 'Assigned - Trial' })],
  Calls: [
    row(rec(40), { 'Call Time': '2026-12-19T17:00:00.000Z', Duration: 95, 'Caller Number': '(701) 555-0111', Answered: true, Outcome: 'Booked', Territory: [ids.terr], 'Tracking Number': [ids.number] }),
    row(rec(41), { 'Call Time': '2026-12-20T17:00:00.000Z', 'Caller Number': '(701) 555-0112', Territory: [ids.terr], 'Tracking Number': [ids.number] }),
  ],
  'Google Listings': [row(ids.listing, { 'Listing Name': 'Roadside Pros', 'Listing URL': 'https://maps.app.goo.gl/abc', 'Google Account': 'me@example.com', Verification: 'Verified' })],
  Emails: [row(rec(70), { Subject: 'Re: free calls', 'From Name': 'Pat', 'From Email': 'pat@north.example', Mailbox: 'me@example.com', Status: 'Needs Reply', 'Last Message At': '2026-12-20T16:00:00.000Z', Summary: 'Pat wants to know the price.', 'Suggested Reply': 'Hi Pat', Kind: 'partner', 'Thread ID': '<one@north.example>' })],
  Inboxes: [row(rec(71), { Mailbox: 'me@example.com', On: true, Provider: 'Gmail', Service: 'Roadside Assistance', Password: 'v1.locked', Show: 'site,partner,business', 'Last Checked': '2026-12-20T17:00:00.000Z' })],
  Activities: [row(rec(50), { Activity: 'Call Ann back', Type: 'Task' })],
  'Revenue Ledger': [row(rec(60), { Date: '2026-12-05', Amount: 150, Status: 'Paid' }), row(rec(61), { Date: '2026-12-06', Amount: 300, Status: 'Owed' }), row(rec(62), { Period: '2026-11', Amount: 75, Status: 'Paid' })],
})

// Answers like api.airtable.com and remembers every write.
export function fakeAirtable(tables = base()) {
  const writes = []
  const handler = async (input, { method = 'GET', body } = {}) => {
    const url = new URL(input)
    const table = decodeURIComponent(url.pathname.split('/').pop())
    if (method === 'GET') return Response.json({ records: tables[table] })
    if (method === 'DELETE') {
      const gone = url.searchParams.getAll('records[]')
      writes.push({ method, table, id: gone[0], ...(gone.length > 1 && { ids: gone }) })
      tables[table] = tables[table].filter((r) => !gone.includes(r.id))
      return Response.json({ records: gone.map((id) => ({ id, deleted: true })) })
    }
    const sent = JSON.parse(body)
    writes.push({ method, table, records: sent.records })
    const done = sent.records.map((r) => {
      if (method === 'PATCH') return Object.assign(tables[table].find((x) => x.id === r.id).fields, r.fields) && r
      const made = row(rec(1000 + writes.length * 10 + tables[table].length), r.fields)
      tables[table].push(made)
      return made
    })
    return Response.json({ records: done })
  }
  return { handler, writes, tables }
}

// Answers like api.callfire.com/v2, following its published API description.
export function fakeCallfire() {
  const sent = []
  const leases = [
    { number: '15595550110', status: 'ACTIVE', region: { city: 'FRESNO', state: 'CA' } },
    { number: '17015550199', status: 'ACTIVE', region: { city: 'FARGO', state: 'ND' } },
  ]
  const calls = Array.from({ length: 250 }, (_, i) => ({
    id: 1000 + i,
    fromNumber: '15595550123',
    toNumber: leases[i % 2].number,
    inbound: true,
    created: Date.UTC(2026, 11, 20) - i * 3_600_000,
    finalCallResult: i % 2 ? 'NO_ANS' : 'XFER',
    records: i % 2 ? [] : [{ originateTime: Date.UTC(2026, 11, 20) - i * 3_600_000, duration: 65, result: 'XFER', recordings: [{ id: 77, state: 'READY' }] }],
  }))
  const lists = {
    '/v2/numbers/leases': leases,
    '/v2/numbers/leases/configs': [{ number: '15595550110', configType: 'TRACKING', callTrackingConfig: { transferNumbers: ['15595550199'], whisperSoundId: 9, recorded: true } }, { number: '17015550199' }],
    '/v2/calls': calls,
    '/v2/numbers/local': [{ number: '19125550141', region: { city: 'SAVANNAH', state: 'GA', zipcode: '31401' } }, { number: '19125557020', region: { city: 'SAVANNAH', state: 'GA', zipcode: '31405' } }],
    '/v2/numbers/tollfree': [{ number: '18775550142' }, { number: '18705550142' }],
    '/v2/orders': [{ id: 1, created: 1, localNumbers: { unitCost: 10, fulfilled: ['15595550110'] } }],
  }
  const configs = lists['/v2/numbers/leases/configs']
  const library = (lists['/v2/campaigns/sounds'] = [{ id: 9, name: 'Lead whisper', status: 'ACTIVE', lengthInSeconds: 3 }])
  const orders = lists['/v2/orders']
  let next = null
  const hooks = (lists['/v2/webhooks'] = [])
  const addSound = (name) => {
    library.push({ id: 100 + library.length, name, status: 'ACTIVE' })
    return Response.json(library.at(-1))
  }
  const handler = async (input, options) => {
    const url = new URL(input)
    const method = options.method || 'GET'
    const body = typeof options.body === 'string' ? JSON.parse(options.body) : options.body
    sent.push({ url, method, body, auth: options.headers.Authorization })
    if (url.pathname === '/v2/campaigns/sounds/tts') return addSound(body.message)
    if (url.pathname === '/v2/campaigns/sounds/files') return addSound(body.get('name'))
    if (/^\/v2\/campaigns\/sounds\/\d+\.mp3$/.test(url.pathname)) return new Response('mp3')
    if (url.pathname === '/v2/webhooks' && method === 'POST') return Response.json({ id: hooks.push({ id: hooks.length + 1, ...body }) }, { status: 201 })
    if (method === 'DELETE') return new Response(hooks.splice(hooks.findIndex((h) => url.pathname.endsWith(`/${h.id}`)), 1) && null)
    if (url.pathname === '/v2/me/billing/plan-usage') return Response.json({ totalRemainingCredits: 42 })
    if (url.pathname === '/v2/orders/numbers') {
      const [number] = body.numbers
      orders.push({ id: orders.length + 1, created: orders.length + 1, status: 'FINISHED', totalCost: 10, localNumbers: { unitCost: 10, fulfilled: [number] }, ...next })
      if (!next) {
        leases.push({ number, status: 'ACTIVE', region: { city: 'SAVANNAH', state: 'GA' } })
        configs.push({ number })
      }
      return Response.json({ id: orders.length }, { status: 201 })
    }
    if (/^\/v2\/orders\/\d+$/.test(url.pathname)) return Response.json(orders[url.pathname.split('/').pop() - 1])
    const [, kind, number] = url.pathname.match(/^\/v2\/numbers\/leases\/(configs\/)?(\d{11})$/) || []
    if (number) {
      const from = kind ? configs : leases
      const at = from.findIndex((x) => x.number === number)
      if (at < 0) return Response.json({ message: 'No such number' }, { status: 404 })
      if (method === 'GET') return Response.json(from[at])
      from[at] = kind ? body : { ...from[at], ...body }
      return new Response(null)
    }
    if (url.pathname === '/v2/calls/recordings/77.mp3') return new Response('mp3')
    const all = lists[url.pathname]
    if (!all) return Response.json({}, { status: 404 })
    const at = Number(url.searchParams.get('offset') || 0)
    return Response.json({ items: all.slice(at, at + Number(url.searchParams.get('limit'))), totalCount: all.length })
  }
  return { handler, sent, configs, leases, hooks, failNext: (order) => { next = order } }
}
