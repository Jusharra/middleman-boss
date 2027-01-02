import { useEffect, useState } from 'react'
import CheckForm from '../components/CheckForm'

const key = () => window.location.pathname.split('/')[2] || ''

async function ask(body) {
  const res = await fetch('/api/checkin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: key(), ...body }) }).catch(() => null)
  const out = await res?.json().catch(() => null)
  if (!res?.ok || !out) throw new Error(out?.error || 'Could not connect. Try again in a minute')
  return out
}

export default function CheckIn() {
  const [data, setData] = useState(null)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    document.title = 'Job check-in'
    ask().then(setData, (e) => setMsg(`${e.message}.`))
  }, [])
  return (
    <main className="checkpage">
      {msg ? <div className="paper"><h3>{msg}</h3></div>
        : data ? <CheckForm {...data} onSend={async (answers) => { await ask({ answers }); setMsg('Thank you, your answers are in. You can close this page.') }} />
          : <div className="paper"><p>Loading…</p></div>}
    </main>
  )
}
