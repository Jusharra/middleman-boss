import { useState } from 'react'
import { ChevronDown, Plus, Trash2 } from 'lucide-react'
import { change, uploadSound } from '../lib/callfire'
import { changes, KEYS, MAX_FORWARD, problemsWith, VOICES, ZONES } from '../lib/voice'
import { Badge, Modal } from './ui'
import FlowMap from './FlowMap'

const SECTIONS = ['forward', 'menu', 'greeting', 'whisper', 'screen', 'more']

function Section({ title, on, open, onToggle, children }) {
  return (
    <section className={`card fold ${open ? 'open' : ''}`}>
      <button type="button" className="foldhead" aria-expanded={open} onClick={onToggle}>
        <h3>{title}</h3>
        {on !== undefined && <Badge tone={on ? 'green' : 'gray'}>{on ? 'Enabled' : 'Off'}</Badge>}
        <ChevronDown size={18} />
      </button>
      {open && <div className="foldbody form">{children}</div>}
    </section>
  )
}

function Switch({ label, hint, on, onChange }) {
  return (
    <label className="switch">
      <span><b>{label}</b>{hint && <small>{hint}</small>}</span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

// A message callers or partners hear: typed words read aloud, or a recording from the CallFire library.
function Message({ value, onChange, sounds, addSound, textOnly, placeholder, name }) {
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const set = (part) => onChange({ ...value, ...part })
  const run = async (what, job) => {
    setBusy(what)
    setErr('')
    try {
      await job()
    } catch (e) {
      setErr(`${e.message}.`)
    } finally {
      setBusy('')
    }
  }
  const hear = () => run('hear', async () => set({ soundId: (await change('speak', { text: value.text, voice: value.voice })).id }))
  const upload = (file) => file && run('upload', async () => {
    const { sound } = await uploadSound(file)
    addSound(sound)
    set({ kind: 'sound', soundId: sound.id, name: sound.name })
  })

  return (
    <div className="message">
      {!textOnly && (
        <div className="toggle">
          <button type="button" className={value.kind === 'text' ? 'on' : ''} onClick={() => value.kind !== 'text' && set({ kind: 'text', soundId: '', name: '' })}>Text to speech</button>
          <button type="button" className={value.kind === 'sound' ? 'on' : ''} onClick={() => value.kind !== 'sound' && set({ kind: 'sound', soundId: '', name: '' })}>Audio file</button>
        </div>
      )}
      {value.kind === 'text' && <>
        <textarea aria-label={`${name} words`} rows="3" maxLength="600" value={value.text} placeholder={placeholder} onChange={(e) => set({ text: e.target.value, soundId: '' })} />
        <div className="row">
          <select aria-label={`${name} voice`} value={value.voice} onChange={(e) => set({ voice: e.target.value, soundId: '' })}>
            {Object.entries(VOICES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          {!textOnly && !value.soundId && <button type="button" className="btn ghost" disabled={!!busy || !value.text.trim()} onClick={hear}>{busy ? 'Making it…' : 'Hear it'}</button>}
        </div>
      </>}
      {value.kind === 'sound' && (
        <div className="row">
          <select aria-label={`${name} audio file`} value={value.soundId} onChange={(e) => set({ soundId: e.target.value, name: sounds.find((s) => s.id === e.target.value)?.name })}>
            <option value="">Select audio</option>
            {value.soundId && !sounds.some((s) => s.id === value.soundId) && <option value={value.soundId}>{value.name || `Audio file ${value.soundId}`}</option>}
            {sounds.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <label className="btn ghost">{busy ? 'Uploading…' : 'Upload audio'}<input type="file" accept=".mp3,.wav" hidden disabled={!!busy} onChange={(e) => { upload(e.target.files[0]); e.target.value = '' }} /></label>
        </div>
      )}
      {value.soundId && value.kind !== 'none' && <audio key={value.soundId} controls preload="none" src={`/api/callfire?sound=${value.soundId}`} />}
      {err && <div className="err">{err}</div>}
    </div>
  )
}

export default function VoiceSettings({ line, draft, setDraft, onSaved }) {
  const [open, setOpen] = useState(['forward', 'menu'])
  const [extra, setExtra] = useState([])
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [saved, setSaved] = useState(null)
  const [zone, setZone] = useState('')

  const v = draft
  const plan = !draft.menu && line.schedule
  const inZone = zone || line.schedule?.zone || line.schedule?.likely || ''
  const set = (part) => { setDraft({ ...v, ...part }); setSaved(null) }
  const sounds = [...extra, ...line.sounds.filter((s) => !extra.some((x) => x.id === s.id))]
  const problems = problemsWith(v, line.number)
  const list = changes(line.voice, v, line.number)
  const dirty = JSON.stringify(v) !== JSON.stringify(line.voice)
  const fold = (id) => ({ open: open.includes(id), onToggle: () => setOpen(open.includes(id) ? open.filter((x) => x !== id) : [...open, id]) })
  const message = (part, name, placeholder, textOnly) => (
    <Message name={name} value={v[part]} onChange={(m) => set({ [part]: m })} sounds={sounds} addSound={(s) => setExtra((x) => [s, ...x])} placeholder={placeholder} textOnly={textOnly} />
  )
  const turn = (part) => (on) => set({ [part]: { ...v[part], kind: on ? 'text' : 'none', soundId: '', name: '' } })
  const option = (i, part) => set({ options: v.options.map((o, x) => (x === i ? { ...o, ...part } : o)) })
  const nextKey = KEYS.find((k) => !v.options.some((o) => o.key === k))

  const send = async (action, body) => {
    setBusy(true)
    setErr('')
    try {
      const { line: now, matches, before } = await change(action, { number: line.number, ...body })
      onSaved(now)
      setSaved({ matches, before, undone: action === 'undoVoice' })
    } catch (e) {
      setErr(`${e.message}.`)
    } finally {
      setAsking(false)
      setBusy(false)
    }
  }

  return (
    <div className="voice">
      <div className="voiceedit">
        <div className="row foldall">
          <button type="button" className="btn ghost" onClick={() => setOpen(SECTIONS)}>Expand all</button>
          <button type="button" className="btn ghost" onClick={() => setOpen([])}>Collapse all</button>
        </div>
        {line.custom && <div className="attention"><b>This number runs a menu that was built in CallFire</b><p>HQ can't show every part of it. It keeps working as it is unless you save here, and saving replaces it with the settings on this page.</p></div>}

        {!v.menu && (
          <Section title="Call forwarding" on={!!v.forwardTo.length} {...fold('forward')}>
            <p className="muted">Where calls ring. With more than one number, CallFire tries up to {MAX_FORWARD}.</p>
            {v.forwardTo.map((n, i) => (
              <div className="row" key={i}>
                <input className="grow" type="tel" aria-label={`Forwarding number ${i + 1}`} placeholder="(555) 555-5555" value={n} onChange={(e) => set({ forwardTo: v.forwardTo.map((x, j) => (j === i ? e.target.value : x)) })} />
                <button type="button" className="iconbtn" aria-label={`Remove forwarding number ${i + 1}`} onClick={() => set({ forwardTo: v.forwardTo.filter((_, j) => j !== i) })}><Trash2 size={16} /></button>
              </div>
            ))}
            {v.forwardTo.length < MAX_FORWARD && <button type="button" className="btn ghost add" onClick={() => set({ forwardTo: [...v.forwardTo, ''] })}><Plus size={16} /> Add number</button>}
          </Section>
        )}

        <Section title="Interactive voice response (IVR)" on={v.menu} {...fold('menu')}>
          <Switch label="Keypad menu" hint="Callers press a key to reach the right person." on={v.menu} onChange={(on) => set({
            menu: on,
            ...(on && v.greeting.kind === 'none' && { greeting: { ...v.greeting, kind: 'text' } }),
            ...(on && !v.options.length && { options: [{ key: '1', label: '', to: v.forwardTo[0] || '' }] }),
            ...(!on && !v.forwardTo.length && { forwardTo: v.options.map((o) => o.to).slice(0, 1) }),
          })} />
          {v.menu && <>
            <h4 className="sect">Main greeting</h4>
            {message('greeting', 'Main greeting', 'Thanks for calling Back to Action. For roadside help, press 1.')}
            <h4 className="sect">Menu options</h4>
            {v.options.map((o, i) => (
              <div className="option" key={i}>
                <select aria-label={`Option ${i + 1} key`} value={o.key} onChange={(e) => option(i, { key: e.target.value })}>{KEYS.map((k) => <option key={k} value={k}>Key {k}</option>)}</select>
                <input aria-label={`Option ${i + 1} description`} placeholder="Description, like Roadside help" maxLength="60" value={o.label} onChange={(e) => option(i, { label: e.target.value })} />
                <input type="tel" aria-label={`Option ${i + 1} forwards to`} placeholder="Forwards to (555) 555-5555" value={o.to} onChange={(e) => option(i, { to: e.target.value })} />
                <button type="button" className="iconbtn" aria-label={`Remove option ${i + 1}`} onClick={() => set({ options: v.options.filter((_, j) => j !== i) })}><Trash2 size={16} /></button>
              </div>
            ))}
            {nextKey && <button type="button" className="btn ghost add" onClick={() => set({ options: [...v.options, { key: nextKey, label: '', to: '' }] })}><Plus size={16} /> Add option</button>}
            <label>If no key is pressed, or a wrong one
              <select value={v.fallback} onChange={(e) => set({ fallback: e.target.value })}>
                <option value="hangup">Hang up</option>
                <option value="repeat">Play the menu once more, then hang up</option>
                <option value="forward">Forward to a number</option>
              </select>
            </label>
            {v.fallback === 'forward' && <input type="tel" aria-label="Fallback number" placeholder="(555) 555-5555" value={v.fallbackTo} onChange={(e) => set({ fallbackTo: e.target.value })} />}
          </>}
        </Section>

        {!v.menu && (
          <Section title="Greeting" on={v.greeting.kind !== 'none'} {...fold('greeting')}>
            <Switch label="Play a greeting" hint="The caller hears this before the call is forwarded." on={v.greeting.kind !== 'none'} onChange={turn('greeting')} />
            {v.greeting.kind !== 'none' && message('greeting', 'Greeting', 'Thanks for calling. This call may be recorded.')}
          </Section>
        )}

        <Section title="Whisper message" on={v.whisper.kind !== 'none'} {...fold('whisper')}>
          <Switch label="Whisper to the person answering" hint="Only they hear it, right before the caller is connected." on={v.whisper.kind !== 'none'} onChange={turn('whisper')} />
          {v.whisper.kind !== 'none' && message('whisper', 'Whisper', 'New lead from your website', v.menu && v.whisper.kind === 'text')}
          {!v.menu && v.whisper.kind !== 'none' && !v.screen && <p className="tipline">CallFire says it plays the whisper when call screening is on. Turn screening on below if the whisper doesn't play.</p>}
        </Section>

        <Section title="Forwarded-call screening" on={!v.menu && v.screen} {...fold('screen')}>
          {v.menu ? <p className="muted">CallFire has no screening for numbers that use a keypad menu.</p>
            : <Switch label="Screen calls" hint="The person answering chooses whether to take the call." on={v.screen} onChange={(screen) => set({ screen })} />}
        </Section>

        <Section title="Additional settings" {...fold('more')}>
          <Switch label="Record calls" on={v.recorded} onChange={(recorded) => set({ recorded })} />
          {v.recorded && <p className="tipline">California requires telling callers they are recorded. {v.greeting.kind === 'none' ? 'Add a greeting that says so.' : 'Make sure your greeting says so.'}</p>}
          {v.menu ? <p className="muted">Voicemail is only available without a keypad menu.</p>
            : <Switch label="Voicemail" hint="Lets the caller leave a message if nobody answers." on={v.voicemail} onChange={(voicemail) => set({ voicemail })} />}
          {!v.menu && v.voicemail && <>
            <Switch label="Voicemail greeting" on={v.voicemailGreeting.kind !== 'none'} onChange={turn('voicemailGreeting')} />
            {v.voicemailGreeting.kind !== 'none' && message('voicemailGreeting', 'Voicemail greeting', 'Sorry we missed you. Leave your name and number.')}
          </>}
          {line.schedule && <p className="tipline">This number also has a weekly schedule set in CallFire: {line.schedule.words}. {v.menu ? 'Turning on a keypad menu may remove it.' : 'HQ keeps the days and hours as they are.'}</p>}
        </Section>

        {err && <div className="err">{err}</div>}
        {saved && (
          <div className={saved.matches ? 'okay' : 'err'} role="status">
            <span>{saved.matches ? (saved.undone ? 'The earlier settings are back.' : 'Saved in CallFire. Call the number to hear it.') : 'CallFire took the save, but some settings came back different. This page now shows what CallFire has.'}</span>
            {saved.before && <button type="button" className="btn ghost" disabled={busy} onClick={() => send('undoVoice', { before: saved.before })}>{busy ? 'Undoing…' : 'Undo'}</button>}
          </div>
        )}
        <div className="row savebar">
          <button type="button" className="btn ghost" disabled={!dirty || busy} onClick={() => { setDraft(line.voice); setErr('') }}>Cancel</button>
          <button type="button" className="btn" disabled={(!dirty && !line.custom) || busy || !!problems.length} onClick={() => setAsking(true)}>Save voice settings</button>
          {dirty && !!problems.length && <span className="muted">Fix what needs attention first.</span>}
        </div>
      </div>

      <FlowMap voice={v} number={line.number} problems={problems} />

      <Modal open={asking} onClose={() => !busy && setAsking(false)} title={`Change ${line.number}?`}>
        <p>This is a live number. Callers get the new settings right away.</p>
        {line.custom && <div className="err">This replaces the menu that was built in CallFire.</div>}
        <ul className="changes">{list.map((c) => <li key={c.title}><b>{c.title}</b><small>Now: {c.from}</small><span>New: {c.to}</span></li>)}</ul>
        {plan && (
          <div className="form zone">
            <p className="tipline">This number has a weekly schedule: {plan.words}. {plan.zone ? 'Check that the time zone is right.' : "CallFire can't read its time zone, so pick the one those hours are in."}</p>
            <label>Time zone
              <select value={inZone} onChange={(e) => setZone(e.target.value)}>
                <option value="">Pick one</option>
                {inZone && !ZONES[inZone] && <option value={inZone}>{inZone}</option>}
                {Object.entries(ZONES).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
              </select>
            </label>
          </div>
        )}
        <div className="row">
          <button type="button" className="btn ghost" disabled={busy} onClick={() => setAsking(false)}>Go back</button>
          <button type="button" className="btn" disabled={busy || (plan && !inZone)} onClick={() => send('saveVoice', { voice: v, version: line.version, ...(plan && { zone: inZone }) })}>{busy ? 'Saving…' : 'Yes, change it'}</button>
        </div>
      </Modal>
    </div>
  )
}
