import { flow } from '../lib/voice'

// The path a call takes, redrawn as the settings change.
export default function FlowMap({ voice, number, problems }) {
  return (
    <div className="card flow">
      <h3>Call flow map</h3>
      <p className="muted">What a caller goes through with the settings on this page.</p>
      <ol>
        {flow(voice, number).map(([id, title, text, routes]) => (
          <li key={id} className={`step ${id}`}>
            <b>{title}</b>
            {text && <p>{text}</p>}
            {routes?.map(([key, label, to], i) => <div key={i} className="route"><kbd>{key}</kbd><span>{label}<small>{to}</small></span></div>)}
          </li>
        ))}
      </ol>
      {!!problems.length && <div className="attention"><b>Needs attention</b>{problems.map((p) => <p key={p}>{p}</p>)}</div>}
    </div>
  )
}
