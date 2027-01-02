import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { goodPhone } from '../lib/siteEditor'

// Phone numbers, and names or any other words that a website repeats in many places.
export function SitePhones({ page, phones, setPhone }) {
  if (!page.phones.length) return <p className="muted">HQ found no phone number on this site.</p>
  return <section className="builder-service">
    <h4>Phone numbers</h4>
    {page.phones.map((phone) => {
      const change = phones[phone.key]
      return <div className="builder-text" key={phone.key}>
        <label htmlFor={`phone-${phone.key}`}>{phone.label}{change && <span className="builder-success"><Check size={12} /> Changed</span>}</label>
        <input id={`phone-${phone.key}`} type="tel" maxLength={24} value={change?.to ?? phone.shown} onChange={(event) => setPhone(phone, event.target.value)} />
        {change && !goodPhone(change.to) && <small className="err">Enter a 10-digit phone number.</small>}
      </div>
    })}
    <p className="muted">Every call button and link with that number changes too.</p>
  </section>
}

export default function SiteDetailsPanel({ page, words, setWords, picked, check }) {
  const [form, setForm] = useState({ from: '', to: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (picked) { setForm({ from: picked, to: picked }); setError('') } }, [picked])
  const cities = page.cities?.cities.map((city) => city.name) || []
  const choices = [...new Set([...page.names.map((item) => item.name), ...cities])]

  async function add(event) {
    event.preventDefault()
    const from = form.from.trim()
    const to = form.to.trim()
    if (from === to) return setError('Type the new words first.')
    setBusy(true)
    setError('')
    try {
      const { count } = await check(from, to)
      if (!count) setError(`“${from}” is put together by the site from smaller parts, such as a city name and a state. Change just the name instead.`)
      else {
        setWords([...words.filter((item) => item.from !== from), { from, to, count }])
        setForm({ from: '', to: '' })
      }
    } catch (failure) { setError(failure.message) }
    finally { setBusy(false) }
  }

  return (
    <form className="builder-service" onSubmit={add}>
      <h4>Business name, city or other words</h4>
      <p className="muted">Changes the words everywhere on this site. If the preview still shows an old one, click it to change it too.</p>
      {choices.length > 0 && <div className="chips">{choices.map((name) => <button type="button" className={`chip${form.from === name ? ' on' : ''}`} key={name} onClick={() => { setForm({ from: name, to: name }); setError('') }}>{name}</button>)}</div>}
      <label>Words to change<input value={form.from} maxLength={200} onChange={(event) => setForm({ ...form, from: event.target.value })} required /></label>
      <label>Change them to<input value={form.to} maxLength={200} onChange={(event) => setForm({ ...form, to: event.target.value })} required /></label>
      {error && <p className="err" role="alert">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? 'Checking…' : 'Change everywhere'}</button>
      {words.map((item) => <p className="builder-success" key={item.from}><Check size={13} />{item.from} is now {item.to} ({item.count} {item.count === 1 ? 'place' : 'places'})</p>)}
    </form>
  )
}
