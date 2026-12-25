import { useData } from '../lib/data'

// Says what CallFire is doing when its numbers or calls are missing, late or cut short.
export default function PhoneNote() {
  const { live, phone } = useData()
  if (!live) return null
  if (phone.loading) return <p className="muted">Loading from CallFire…</p>
  if (phone.error) return <div className="err">{phone.error}.</div>
  if (!phone.connected) return <p className="muted">CallFire is not connected yet.</p>
  const { calls, callTotal, days } = phone
  return <p className="muted">From CallFire: inbound calls in the last {days} days{callTotal > calls.length ? `, showing ${calls.length} of ${callTotal}` : ''}.</p>
}
