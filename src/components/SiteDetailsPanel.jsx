import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { useData } from '../lib/data'
import { inboxFor } from '../lib/inbox'
import { goodPhone } from '../lib/siteEditor'
import SocialLinks from './SocialLinks'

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

// NAP: the name, address, phone and email that belong in the footer of every page and on Contact.
export function SiteNap({ website, page, value, problem, setNap, phones, setPhone, words, setWords }) {
  const { inboxes, niches } = useData()
  const [brand] = page.names
  const named = words.find((item) => item.from === brand?.name)
  const main = page.phones.find((phone) => !phone.city)
  const inbox = inboxFor({ name: website.name, niches: niches.filter((niche) => niche.siteId === website.id) }, inboxes)?.mailbox
  const rename = (to) => setWords([...words.filter((item) => item !== named), ...(to === brand.name ? [] : [{ from: brand.name, to, count: brand.count }])])
  return <section className="builder-service">
    <h4>NAP: name, address, phone</h4>
    <p className="muted">Shown together in the footer of every page{page.nap.contact ? ' and on Contact' : ''}. Write them the same way as on your Google listing.</p>
    {brand ? <label>Business name<input value={named?.to ?? brand.name} maxLength={90} onChange={(event) => rename(event.target.value)} /></label>
      : <label>Business name<input value={value.name} maxLength={90} onChange={(event) => setNap({ name: event.target.value })} /></label>}
    <label>Business address<textarea rows={3} maxLength={240} value={value.address} placeholder="Street, suite, city, state and ZIP" onChange={(event) => setNap({ address: event.target.value })} /></label>
    {main ? <label>Main phone<input type="tel" maxLength={24} value={phones[main.key]?.to ?? main.shown} onChange={(event) => setPhone(main, event.target.value)} /></label>
      : <label>Main phone<input type="tel" maxLength={24} value={value.phone} onChange={(event) => setNap({ phone: event.target.value })} /></label>}
    <label>Email customers see<input type="email" maxLength={200} value={value.email} onChange={(event) => setNap({ email: event.target.value })} /></label>
    {inbox && inbox !== value.email && <button type="button" className="btn ghost" onClick={() => setNap({ email: inbox })}>Use {inbox}</button>}
    <SocialLinks value={value} onChange={(key, text) => setNap({ [key]: text })} />
    {problem && <small className="err">{problem}</small>}
    {!page.nap.address && <p className="muted">If this site already shows an address, click it on the page to change it instead.</p>}
    {!page.nap.contact && <p className="muted">HQ found no separate Contact page on this site, so the address goes in the footer.</p>}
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
