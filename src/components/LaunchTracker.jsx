import { useState } from 'react'
import { Check, ChevronDown, ChevronUp } from 'lucide-react'
import { currentPhase, progress } from '../lib/launchTracker'
import { local } from '../lib/store'

const KEY = 'hq-launch-tracker-closed'

// The launch guide at the top of both editors. `extras` adds buttons to a step, by the step's id.
export default function LaunchTracker({ phases, status, go, extras = {}, action, children }) {
  const now = currentPhase(phases)
  const [picked, setPicked] = useState('')
  const [closed, setClosed] = useState(() => local.get(KEY) === '1')
  const phase = phases.find((item) => item.id === picked) || now
  const percent = progress(phases)
  const hide = (next) => { setClosed(next); local.set(KEY, next ? '1' : '') }

  return <section className="card launch-tracker" aria-label="Launch tracker">
    <div className="launch-head">
      <div><h3>{now.left ? `Phase ${phases.indexOf(now) + 1} of ${phases.length}: ${now.label}` : 'Everything is done'}</h3><p className="muted">{status}</p></div>
      <div className="launch-actions">{action?.({ open: (id) => { setPicked(id); hide(false) } })}
        <button type="button" className="btn ghost builder-icon-button" aria-expanded={!closed} onClick={() => hide(!closed)}>{closed ? <>Show steps <ChevronDown size={14} /></> : <>Hide steps <ChevronUp size={14} /></>}</button></div>
    </div>
    <div className="launch-bar" role="progressbar" aria-label="Launch progress" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${percent}%` }} /></div>
    <ol className="launch-phases">{phases.map((item, index) => <li key={item.id}>
      <button type="button" className={`${item.left ? '' : 'done'}${item === now && item.left ? ' now' : ''}${item === phase && !closed ? ' open' : ''}`} aria-current={item === now ? 'step' : undefined} aria-pressed={item === phase && !closed} onClick={() => { setPicked(item.id); hide(false) }}>
        <span aria-hidden="true">{item.left ? index + 1 : <Check size={14} />}</span><b>{item.label}</b><small>{item.left ? `${item.left} to do` : 'Done'}</small>
      </button></li>)}</ol>
    {!closed && <div className="launch-detail">
      <ul>{phase.items.map((item) => <li key={item.id} className={item.done ? 'done' : ''}>
        <span aria-hidden="true">{item.done && <Check size={13} />}</span>
        <div><p><b>{item.text}</b>{item.want ? <small> {item.have} of {item.want}</small> : null}{item.must && !item.done && <small className="launch-must"> Needed to publish</small>}<span className="sr-only">{item.done ? ' Done' : ' Not done'}</span></p>
          {item.note && !item.done && <p className="muted">{item.note}</p>}
          {extras[item.id]}
          {item.section && <button type="button" className="builder-jump" onClick={() => go(item)}>{item.done ? 'See or change' : 'Open'}</button>}</div>
      </li>)}</ul>
      {phase.id === 'live' && children}
    </div>}
  </section>
}

// Brings the section below into view after a step is opened.
export const showSection = () => setTimeout(() => document.querySelector('.builder-workspace')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0)
