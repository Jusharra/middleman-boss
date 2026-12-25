// A tiny stand-in for the Airtable base, in the format Airtable's web API returns.
const rec = (n) => 'rec' + String(n).padStart(14, '0')
const row = (id, fields, createdTime = '2026-12-20T18:00:00.000Z') => ({ id, createdTime, fields })

export const ids = { site: rec(1), niche: rec(2), city: rec(3), terr: rec(4), partner: rec(5), number: rec(6), lead: rec(7), job: rec(8), repeat: rec(9), deal: rec(10) }

export const base = () => ({
  Niches: [row(ids.niche, { Niche: 'Water Heater', Category: 'Plumbing', Urgency: 'Urgent', Status: 'Active' }), row(rec(20), { Niche: 'Porta Potty' })],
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
    const sent = JSON.parse(body)
    writes.push({ method, table, records: sent.records })
    for (const r of sent.records) {
      if (method === 'PATCH') Object.assign(tables[table].find((x) => x.id === r.id).fields, r.fields)
      else tables[table].push(row(rec(1000 + writes.length * 10 + tables[table].length), r.fields))
    }
    return Response.json({ records: [] })
  }
  return { handler, writes, tables }
}
