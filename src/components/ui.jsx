import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import gsap from 'gsap'

export const money = (n) => '$' + Math.round(n).toLocaleString()

export function downloadCsv(filename, rows) {
  if (!rows.length) return
  const cols = Object.keys(rows[0])
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const csv = [cols.join(','), ...rows.map((row) => cols.map((c) => esc(row[c])).join(','))].join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}

// Excel can save a CSV in an older alphabet, which would turn dashes into odd marks.
export async function csvText(file) {
  const bytes = await file.arrayBuffer()
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { return new TextDecoder('windows-1252').decode(bytes) }
}

export function parseCsv(text) {
  // A line break inside quotes belongs to its cell.
  const lines = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/).reduce((all, line) => {
    const open = all.length && all.at(-1).split('"').length % 2 === 0
    return open ? [...all.slice(0, -1), `${all.at(-1)}\n${line}`] : [...all, line]
  }, [])
  const split = (l) => l.match(/("([^"]|"")*"|[^,]*)(,|$)/g).slice(0, -1).map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"'))
  const head = split(lines[0]).map((h) => h.trim())
  return lines.slice(1).filter(Boolean).map((l) => Object.fromEntries(split(l).map((v, i) => [head[i], v])))
}

export function Count({ value, prefix = '', suffix = '', decimals = 0 }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const o = { n: 0 }
    const t = gsap.to(o, {
      n: value,
      duration: 1.2,
      ease: 'power2.out',
      onUpdate: () => {
        if (ref.current) ref.current.textContent = prefix + o.n.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix
      },
    })
    return () => t.kill()
  }, [value, prefix, suffix, decimals])
  return <span ref={ref}>{prefix}0{suffix}</span>
}

export function Badge({ tone = 'gray', children }) {
  return <span className={`badge ${tone}`}>{children}</span>
}

export function ViewToggle({ value, onChange, options = ['cards', 'list'] }) {
  return (
    <div className="toggle">
      {options.map((o) => (
        <button key={o} className={value === o ? 'on' : ''} onClick={() => onChange(o)}>
          {o}
        </button>
      ))}
    </div>
  )
}

export function PageHead({ title, sub, children }) {
  return (
    <div className="pagehead reveal">
      <div>
        <h1>{title}</h1>
        <div className="stripes"><i /><i /></div>
        {sub && <p>{sub}</p>}
      </div>
      <div className="actions">{children}</div>
    </div>
  )
}

function useEscape(open, onClose) {
  useEffect(() => {
    if (!open) return
    const f = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  })
}

export function Modal({ open, onClose, title, children, wide }) {
  const box = useRef(null)
  useEscape(open, onClose)
  useEffect(() => {
    if (open && box.current) gsap.fromTo(box.current, { y: 24, opacity: 0, scale: 0.97 }, { y: 0, opacity: 1, scale: 1, duration: 0.3, ease: 'power3.out' })
  }, [open])
  if (!open) return null
  return (
    <div className="overlay" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} ref={box} className={`modal ${wide ? 'wide' : ''}`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modalhead">
          <h3>{title}</h3>
          <button className="x" onClick={onClose} aria-label="Close">×</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Drawer({ open, onClose, title, children }) {
  const box = useRef(null)
  useEscape(open, onClose)
  useEffect(() => {
    if (open && box.current) gsap.fromTo(box.current, { x: 80, opacity: 0 }, { x: 0, opacity: 1, duration: 0.35, ease: 'power3.out' })
  }, [open])
  if (!open) return null
  return (
    <div className="overlay right" onMouseDown={onClose}>
      <aside ref={box} className="drawer" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modalhead">
          <h3>{title}</h3>
          <button className="x" onClick={onClose} aria-label="Close">×</button>
        </div>
        {children}
      </aside>
    </div>
  )
}

export function Info({ text }) {
  const [open, setOpen] = useState(false)
  return (
    <span className="info" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      i{open && <span className="tip">{text}</span>}
    </span>
  )
}

// Puts the guide card beside the highlighted item, never on top of it: the first side with room wins.
const GAP = 18
const EDGE = 12
const placeCard = (box, w, h) => {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const clamp = (v, size, max) => Math.max(EDGE, Math.min(v, max - size - EDGE))
  if (!box) return { left: clamp((vw - w) / 2, w, vw), top: clamp(120, h, vh) }
  const left = clamp(box.left, w, vw)
  const top = clamp(box.top, h, vh)
  if (box.bottom + GAP + h + EDGE <= vh) return { left, top: box.bottom + GAP }
  if (box.top - GAP - h >= EDGE) return { left, top: box.top - GAP - h }
  if (box.right + GAP + w + EDGE <= vw) return { left: box.right + GAP, top }
  if (box.left - GAP - w >= EDGE) return { left: box.left - GAP - w, top }
  return { left, top: vh - h - EDGE }
}

export function Tour({ steps, open, onClose }) {
  const [i, setI] = useState(0)
  const [box, setBox] = useState(null)
  const [pos, setPos] = useState({ left: 0, top: 0 })
  const card = useRef(null)
  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const b = document.querySelector(`[data-tour="${steps[i].target}"]`)?.getBoundingClientRect()
      const seen = b && b.width && b.right > 0 ? b : null
      setBox(seen)
      setPos(placeCard(seen, card.current.offsetWidth, card.current.offsetHeight))
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [i, open, steps])
  useEffect(() => { if (open) setI(0) }, [open])
  if (!open) return null
  const s = steps[i]
  return (
    <div className="tour">
      {box && <div className="spot" style={{ left: box.left - 6, top: box.top - 6, width: box.width + 12, height: box.height + 12 }} />}
      <div ref={card} className="tourcard" style={pos}>
        <small>Step {i + 1} of {steps.length}</small>
        <h4>{s.title}</h4>
        <p>{s.text}</p>
        <div className="row">
          <button className="btn ghost" onClick={onClose}>Skip</button>
          <span style={{ flex: 1 }} />
          {i > 0 && <button className="btn ghost" onClick={() => setI(i - 1)}>Back</button>}
          <button className="btn" onClick={() => (i === steps.length - 1 ? onClose() : setI(i + 1))}>{i === steps.length - 1 ? 'Done' : 'Next'}</button>
        </div>
      </div>
    </div>
  )
}

export function AreaChart({ data }) {
  const ref = useRef(null)
  const w = 640, h = 220, pad = 28
  const max = Math.max(...data.map((d) => d.v), 1)
  const pts = data.map((d, i) => [pad + (i * (w - pad * 2)) / (data.length - 1), h - pad - (d.v / max) * (h - pad * 2)])
  const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ')
  const area = `${line} L${pts[pts.length - 1][0]} ${h - pad} L${pts[0][0]} ${h - pad} Z`
  useLayoutEffect(() => {
    const path = ref.current.querySelector('.ln')
    const len = path.getTotalLength()
    gsap.fromTo(path, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 1.4, ease: 'power2.out' })
    gsap.fromTo(ref.current.querySelector('.ar'), { opacity: 0 }, { opacity: 1, duration: 1.2, delay: 0.4 })
  }, [data])
  return (
    <svg ref={ref} viewBox={`0 0 ${w} ${h}`} className="chart">
      <defs>
        <linearGradient id="g" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#d6b36a" stopOpacity="0.45" />
          <stop offset="1" stopColor="#c4122f" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 1, 2, 3].map((n) => (
        <line key={n} x1={pad} x2={w - pad} y1={pad + (n * (h - pad * 2)) / 3} y2={pad + (n * (h - pad * 2)) / 3} stroke="#ffffff14" />
      ))}
      <path className="ar" d={area} fill="url(#g)" />
      <path className="ln" d={line} fill="none" stroke="#d6b36a" strokeWidth="3" strokeLinecap="round" />
      {pts.map((p, i) => (
        <g key={i}>
          <circle cx={p[0]} cy={p[1]} r="4.5" fill="#c4122f" stroke="#d6b36a" strokeWidth="2" />
          <text x={p[0]} y={h - 6} textAnchor="middle" fill="#9a8f8f" fontSize="11">{data[i].m}</text>
        </g>
      ))}
    </svg>
  )
}

export function Tabs({ value, onChange, options }) {
  return (
    <div className="tabs" role="tablist">
      {options.map(([id, label]) => <button key={id} role="tab" aria-selected={value === id} className={value === id ? 'on' : ''} onClick={() => onChange(id)}>{label}</button>)}
    </div>
  )
}
