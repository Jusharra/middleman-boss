import { useState } from 'react'
import { DEPTH } from '../lib/rankings'

const W = 480, H = 220, L = 40, R = 14, T = 14, B = 28
const nice = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const y = (p) => T + ((p - 1) / (DEPTH - 1)) * (H - T - B)

// Position over time with #1 at the top. A check that did not find the site leaves a gap in the line.
export default function RankChart({ history }) {
  const [at, setAt] = useState(null)
  const first = Date.parse(history[0].date)
  const span = Date.parse(history.at(-1).date) - first || 1
  const pts = history.map((h) => ({ ...h, x: L + ((Date.parse(h.date) - first) / span) * (W - L - R) }))
  const line = pts.map((p, i) => (p.position ? `${pts[i - 1]?.position ? 'L' : 'M'}${p.x} ${y(p.position)}` : '')).join(' ')
  const now = at === null ? null : pts[at]
  const say = (p) => (p.position ? `#${p.position}` : `Not in top ${DEPTH}`)
  const pick = (e) => {
    const b = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - b.left) / b.width) * W
    setAt(pts.reduce((best, p, i) => (Math.abs(p.x - x) < Math.abs(pts[best].x - x) ? i : best), 0))
  }
  return (
    <div className="rankchart">
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`Position over time, from ${say(pts[0])} to ${say(pts.at(-1))}`} onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setAt(null)}>
        {[1, 10, 20, 30].map((p) => (
          <g key={p}><line x1={L} x2={W - R} y1={y(p)} y2={y(p)} stroke="#ffffff1a" /><text x={L - 8} y={y(p) + 4} textAnchor="end" fill="#a09a94" fontSize="12">#{p}</text></g>
        ))}
        {now && <line x1={now.x} x2={now.x} y1={T} y2={H - B} stroke="#a09a94" />}
        <path d={line} fill="none" stroke="#d6b36a" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((p) => p.position && <circle key={p.date} cx={p.x} cy={y(p.position)} r="4.5" fill="#d6b36a" stroke="#131314" strokeWidth="2" />)}
        <text x={L} y={H - 6} fill="#a09a94" fontSize="12">{nice(pts[0].date)}</text>
        <text x={W - R} y={H - 6} textAnchor="end" fill="#a09a94" fontSize="12">{nice(pts.at(-1).date)}</text>
      </svg>
      {now && <div className="ranktip" style={{ left: `${Math.min(80, Math.max(14, (now.x / W) * 100))}%` }}><b>{say(now)}</b> {nice(now.date)}</div>}
    </div>
  )
}
