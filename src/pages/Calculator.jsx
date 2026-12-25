import { useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { leadValue, newService } from '../lib/leadValue'
import { local } from '../lib/store'
import { money, PageHead } from '../components/ui'

const KEY = 'lead-value'
const MAX = 10
const blank = () => ({ leads: '', commission: '', base: 'sale', services: Array.from({ length: 4 }, newService) })
const example = {
  leads: '10', commission: '10', base: 'sale',
  services: [{ name: 'Water heater repair', value: '900', share: '60', margin: '40', close: '50' }, { name: 'Sewer cleanup', value: '2500', share: '40', margin: '45', close: '30' }],
}
const saved = () => {
  try {
    const s = JSON.parse(local.get(KEY))
    return Array.isArray(s?.services) && s.services.length ? { ...blank(), ...s, services: s.services.map((x) => ({ ...newService(), ...x })) } : blank()
  } catch {
    return blank()
  }
}
const one = (n) => n.toLocaleString([], { maximumFractionDigits: 1 })
const cash = (n) => (n < 0 ? `-${money(-n)}` : money(n))

function Num({ label, unit, value, onChange, placeholder }) {
  return (
    <span className="unit">
      {unit === '$' && <i>$</i>}
      <input aria-label={label} inputMode="decimal" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, '').slice(0, 12))} />
      {unit === '%' && <i>%</i>}
    </span>
  )
}

export default function Calculator() {
  const [form, setForm] = useState(saved)
  const [shown, setShown] = useState(false)
  useEffect(() => { local.set(KEY, JSON.stringify(form)) }, [form])
  const set = (part) => setForm({ ...form, ...part })
  const service = (i, part) => set({ services: form.services.map((s, x) => (x === i ? { ...s, ...part } : s)) })
  const r = shown ? leadValue(form) : null

  return (
    <>
      <PageHead title="Lead Value Calculator" sub="See what your leads are worth to a partner, and what you earn on them" />
      <form className="card form calc reveal" onSubmit={(e) => { e.preventDefault(); setShown(true) }}>
        <div className="calctop">
          <label>Number of leads<Num label="Number of leads" placeholder="e.g. 10" value={form.leads} onChange={(leads) => set({ leads })} /></label>
          <label>Commission<Num label="Commission" unit="%" placeholder="1-100" value={form.commission} onChange={(commission) => set({ commission })} /></label>
          <label>Commission is taken from
            <select value={form.base} onChange={(e) => set({ base: e.target.value })}><option value="sale">The full job price</option><option value="profit">The partner's profit</option></select>
          </label>
        </div>
        <div className="services">
          <div className="service head"><span>Service</span><span>Average customer value</span><span>Leads percentage</span><span>Profit margin</span><span>Close percentage</span><span /></div>
          {form.services.map((s, i) => (
            <div className="service" key={i}>
              <input aria-label={`Service ${i + 1} name`} placeholder={`Service ${i + 1}`} maxLength="60" value={s.name} onChange={(e) => service(i, { name: e.target.value })} />
              {[['value', 'Average customer value', '$', 'e.g. 900'], ['share', 'Leads percentage', '%', '1-100'], ['margin', 'Profit margin', '%', '1-100'], ['close', 'Close percentage', '%', '1-100']].map(([k, label, unit, hint]) => (
                <div key={k} className="cell"><small aria-hidden="true">{label}</small><Num label={`Service ${i + 1}: ${label}`} unit={unit} placeholder={hint} value={s[k]} onChange={(v) => service(i, { [k]: v })} /></div>
              ))}
              <button type="button" className="iconbtn" aria-label={`Remove service ${i + 1}`} disabled={form.services.length < 2} onClick={() => set({ services: form.services.filter((_, x) => x !== i) })}><Trash2 size={16} /></button>
            </div>
          ))}
        </div>
        {form.services.length < MAX && <button type="button" className="btn ghost add" onClick={() => set({ services: [...form.services, newService()] })}><Plus size={16} /> Add service</button>}
        <p className="muted">Leads percentage is the share of your leads asking for that service. Close percentage is how many of those become paying jobs.</p>
        <div className="row">
          <button className="btn">Calculate</button>
          <button type="button" className="btn ghost" onClick={() => { setForm(blank()); setShown(false) }}>Clear</button>
          <button type="button" className="btn ghost" onClick={() => { setForm(example); setShown(true) }}>Show an example</button>
        </div>
      </form>

      {!!r?.problems.length && <div className="err" role="alert">{r.problems.map((p) => <div key={p}>{p}</div>)}</div>}
      {r?.total && (
        <section className="calcout" aria-live="polite">
          <div className="grid4">
            {[['Your commission', cash(r.total.fee), `from ${one(r.count)} leads`], ['You earn per lead', cash(r.perLead), 'on average'], ['Partner sales', cash(r.total.sales), `about ${one(r.total.jobs)} jobs`], ['Partner keeps', cash(r.total.left), `profit after your ${form.commission}%`]].map(([label, value, note]) => (
              <div key={label} className="card kpi"><small>{label}</small><b>{value}</b><span>{note}</span></div>
            ))}
          </div>
          {r.total.left < 0 && <div className="err">At this commission the partner loses money on these jobs. Lower the commission or take it from profit.</div>}
          {r.unused > 0 && <p className="muted">Your services cover {Math.round((100 - r.unused) * 100) / 100}% of the leads. The other {r.unused}% count as no job.</p>}
          <div className="card tablecard">
            <table>
              <thead><tr><th>Service</th><th>Leads</th><th>Jobs</th><th>Sales</th><th>Partner profit</th><th>Your commission</th><th>Partner keeps</th></tr></thead>
              <tbody>
                {[...r.rows, { ...r.total, name: 'Total', sum: true }].map((x, i) => (
                  <tr key={i} className={x.sum ? 'sum' : ''}><td>{x.name}</td><td>{one(x.leads)}</td><td>{one(x.jobs)}</td><td>{cash(x.sales)}</td><td>{cash(x.profit)}</td><td className="goldtxt">{cash(x.fee)}</td><td>{cash(x.left)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted">Before your commission, each lead is worth about {cash(r.worth)} in profit to the partner. These are estimates from the numbers you typed.</p>
        </section>
      )}
    </>
  )
}
