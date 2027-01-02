import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../lib/data'
import { before, change, contactsOf, daysIn, lastDays, leadTotals } from '../lib/leadTotals'
import { Count, Info } from './ui'

const PERIODS = [7, 30, 90, 180]

// Customers from your websites, above the potential partners on the Leads page.
export default function LeadTotals() {
  const data = useData()
  const { calls, clients, emails, phone, live } = data
  const [period, setPeriod] = useState('30')
  const [own, setOwn] = useState(lastDays(30))
  const [site, setSite] = useState('')
  const range = period === 'own' ? own : lastDays(Number(period))
  const { from, to } = range
  const ready = Boolean(from && to && from <= to)

  const sites = useMemo(() => [...new Set(contactsOf({ calls, clients, emails }).map((c) => c.site).filter(Boolean))].sort(), [calls, clients, emails])
  const [now, then] = useMemo(() => {
    const all = { calls, clients, emails }
    return ready ? [leadTotals(all, { from, to, site }), leadTotals(all, { ...before({ from, to }), site })] : []
  }, [calls, clients, emails, from, to, site, ready])

  // CallFire only gives HQ its newest calls, so an older period can't be compared fairly.
  const oldest = live ? lastDays(phone.days || 180).from : ''
  const cut = live && phone.callTotal > (phone.calls?.length || 0)
  const compare = ready && !cut && before(range).from >= oldest
  const n = ready ? daysIn(range) : 0
  const note = !ready ? 'Pick a start date that comes before the end date.'
    : live && phone.loading ? 'Calls are still loading from CallFire.'
      : live && !phone.numbers ? `Calls from CallFire are missing right now${phone.error ? `: ${phone.error}` : ''}.`
        : from < oldest ? `CallFire calls go back ${phone.days || 180} days, so older ones may be missing.`
          : cut ? 'CallFire has more calls than HQ can read, so some are missing.' : ''

  const Card = ({ name, tip, value, old, to: link, ...show }) => {
    const moved = compare && change(value, old)
    return (
      <div className="card kpi">
        <small>{link ? <Link to={link}>{name}</Link> : name}<Info text={tip} /></small>
        <b><Count value={value} {...show} /></b>
        {moved && <span><span className={moved.tone}>{moved.text}</span> {value && !old ? 'in' : 'vs'} the {n === 1 ? 'day' : `${n} days`} before</span>}
      </div>
    )
  }

  return (
    <section className="leadtotals" aria-label="Customer leads from your websites">
      <div className="rowline">
        <div><h3>Customers from your websites</h3><small>People who called or sent a form</small></div>
        <div className="filters">
          <select aria-label="Website for the totals" value={site} onChange={(e) => setSite(e.target.value)}><option value="">All websites</option>{sites.map((s) => <option key={s}>{s}</option>)}</select>
          <select aria-label="Dates for the totals" value={period} onChange={(e) => { if (e.target.value === 'own') setOwn(range); setPeriod(e.target.value) }}>
            {PERIODS.map((d) => <option key={d} value={d}>Last {d} days</option>)}
            <option value="own">Pick dates</option>
          </select>
          {period === 'own' && <>
            <input type="date" aria-label="From" value={from} max={to} onChange={(e) => setOwn({ ...own, from: e.target.value })} />
            <input type="date" aria-label="To" value={to} min={from} onChange={(e) => setOwn({ ...own, to: e.target.value })} />
          </>}
        </div>
      </div>
      {note && <p className="muted" role="status">{note}</p>}
      {now && <div className="grid5">
        {Card({ name: 'Total leads', tip: 'Calls plus forms. The same person counts once, where they got in touch first.', value: now.total, old: then.total })}
        {Card({ name: 'Call leads', tip: 'People who called one of your numbers, answered or missed.', value: now.call, old: then.call, to: '/calls' })}
        {Card({ name: 'Form leads', tip: 'People who sent a form on one of your websites.', value: now.form, old: then.form, to: '/clients' })}
        {Card({ name: 'Conversion rate', tip: 'The share of these leads that became a booked or finished job.', value: now.rate, old: then.rate, suffix: '%', decimals: 1 })}
        {Card({ name: 'Lead value', tip: 'What the booked and finished jobs from these leads are worth in total.', value: now.value, old: then.value, prefix: '$' })}
      </div>}
      <h3>Potential partners</h3>
    </section>
  )
}
