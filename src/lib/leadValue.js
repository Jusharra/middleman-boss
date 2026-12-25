// What a batch of leads is worth to a partner, and what the commission on it comes to.
const num = (v) => Number(String(v ?? '').replace(/[$,%\s]/g, ''))
const blank = (v) => !String(v ?? '').trim()

export const newService = () => ({ name: '', value: '', share: '', margin: '', close: '' })

// base is what the commission is taken from: 'sale' (the full job price) or 'profit'.
export function leadValue({ leads, commission, base, services }) {
  const problems = []
  const pct = (v, what) => {
    const n = num(v)
    if (blank(v) || !(n >= 0 && n <= 100)) problems.push(`${what} must be from 0 to 100.`)
    return n / 100
  }
  const count = num(leads)
  if (blank(leads) || !(count > 0)) problems.push('Enter the number of leads.')
  const cut = pct(commission, 'Commission')

  const used = services.map((s, i) => ({ ...s, name: s.name.trim() || `Service ${i + 1}` })).filter((s) => ![s.value, s.share, s.margin, s.close].every(blank))
  if (!used.length) problems.push('Fill in at least one service.')
  const rows = used.map((s) => {
    const value = num(s.value)
    if (blank(s.value) || !(value > 0)) problems.push(`${s.name}: enter the average customer value.`)
    const mine = count * pct(s.share, `${s.name}: leads percentage`)
    const jobs = mine * pct(s.close, `${s.name}: close percentage`)
    const sales = jobs * value
    const profit = sales * pct(s.margin, `${s.name}: profit margin`)
    const fee = (base === 'profit' ? profit : sales) * cut
    return { name: s.name, leads: mine, jobs, sales, profit, fee, left: profit - fee }
  })
  const share = used.reduce((t, s) => t + num(s.share), 0)
  if (share > 100.001) problems.push(`The leads percentages add up to ${Math.round(share * 100) / 100}%. Keep them at 100% or less.`)
  if (problems.length) return { problems }

  const total = rows.reduce((t, r) => Object.fromEntries(Object.keys(t).map((k) => [k, t[k] + r[k]])), { leads: 0, jobs: 0, sales: 0, profit: 0, fee: 0, left: 0 })
  return { problems, rows, total, count, perLead: total.fee / count, worth: total.profit / count, unused: Math.max(0, Math.round((100 - share) * 100) / 100) }
}
