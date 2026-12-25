// How a call moves through a number. Shared by the page (editor and flow map) and the server (reading and saving CallFire's settings).
// CallFire has two setups for a number: TRACKING forwards every call, IVR runs a keypad menu written as an XML dialplan.
export const VOICES = { FEMALE1: 'Female 1', FEMALE2: 'Female 2', MALE1: 'Male', SPANISH1: 'Spanish' }
export const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']
export const MAX_FORWARD = 3
const MAX_TEXT = 600

export const e164 = (n) => {
  const d = String(n || '').replace(/\D/g, '')
  return d.length === 10 ? `1${d}` : /^1\d{10}$/.test(d) ? d : ''
}
export const pretty = (n) => {
  const d = e164(n)
  return d ? `(${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7)}` : String(n || '')
}

const quiet = () => ({ kind: 'none', text: '', voice: 'FEMALE1', soundId: '' })
const sound = (id) => (id ? { ...quiet(), kind: 'sound', soundId: String(id) } : quiet())
export const emptyVoice = () => ({
  menu: false, forwardTo: [], greeting: quiet(), whisper: quiet(), options: [], fallback: 'hangup', fallbackTo: '', screen: false, recorded: false, voicemail: false, voicemailGreeting: quiet(),
})

const str = (v, max) => String(v ?? '').slice(0, max)
const tidyMessage = (m) => ({
  kind: ['text', 'sound'].includes(m?.kind) ? m.kind : 'none', text: str(m?.text, MAX_TEXT + 1), voice: str(m?.voice, 20), soundId: str(m?.soundId, 20),
})
// Rebuilds a voice setup from untrusted input, keeping only the known parts.
export const tidy = (v) => ({
  menu: v?.menu === true,
  forwardTo: (Array.isArray(v?.forwardTo) ? v.forwardTo : []).slice(0, 10).map((n) => str(n, 40)),
  greeting: tidyMessage(v?.greeting),
  whisper: tidyMessage(v?.whisper),
  options: (Array.isArray(v?.options) ? v.options : []).slice(0, 10).map((o) => ({ key: str(o?.key, 2), label: str(o?.label, 60), to: str(o?.to, 40) })),
  fallback: str(v?.fallback, 20),
  fallbackTo: str(v?.fallbackTo, 40),
  screen: v?.screen === true,
  recorded: v?.recorded === true,
  voicemail: v?.voicemail === true,
  voicemailGreeting: tidyMessage(v?.voicemailGreeting),
})

/* ---- XML ---- */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&')

// Reads a dialplan into nested { tag, attrs, kids, text }. Returns null if it is not well formed.
export function parseXml(xml) {
  const root = { kids: [], text: '' }
  const stack = [root]
  const clean = String(xml || '').replace(/<\?[\s\S]*?\?>|<!--[\s\S]*?-->/g, '')
  for (const [, close, tag, attrs, self, text] of clean.matchAll(/<(\/?)([\w-]+)((?:\s+[\w-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g)) {
    const top = stack.at(-1)
    if (text !== undefined) top.text += unesc(text)
    else if (close) {
      if (stack.length < 2 || top.tag !== tag) return null
      stack.pop()
    } else {
      const node = { tag, attrs: {}, kids: [], text: '' }
      for (const [, k, a, b] of attrs.matchAll(/([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) node.attrs[k.toLowerCase()] = unesc(a ?? b)
      top.kids.push(node)
      if (!self) stack.push(node)
    }
  }
  return stack.length === 1 && root.kids.length === 1 ? root.kids[0] : null
}

const same = (a, b) => {
  const flat = (n) => JSON.stringify([n.tag, Object.entries(n.attrs).sort(), n.kids.length ? '' : n.text.trim(), n.kids.map(flat)])
  return Boolean(a && b) && flat(a) === flat(b)
}
const all = (node, tag) => (node ? [...(node.tag === tag ? [node] : []), ...node.kids.flatMap((k) => all(k, tag))] : [])

const playXml = (m) => (m.kind === 'sound' ? `<play type="callfireid">${esc(m.soundId)}</play>` : `<play type="tts" voice="${m.voice.toLowerCase()}">${esc(m.text.trim())}</play>`)

export function toDialplan(v) {
  const transfer = (name, to) => `<transfer name="${esc(name)}"${v.whisper.kind === 'text' ? ` whisper-tts="${esc(v.whisper.text.trim())}"` : ''}>${e164(to)}</transfer>`
  const menu = (name, otherwise) => [
    `<menu name="${name}" maxDigits="1" timeout="6000">`,
    playXml(v.greeting),
    ...v.options.map((o) => `<keypress pressed="${o.key}">${transfer(`${o.key} ${o.label.trim()}`.trim(), o.to)}</keypress>`),
    ...['default', 'timeout'].map((k) => `<keypress pressed="${k}">${otherwise}</keypress>`),
    '</menu>',
  ].join('')
  // "Repeat" plays the menu one more time, then hangs up, so a silent call cannot loop forever.
  const otherwise = { hangup: '<hangup/>', repeat: '<goto>again</goto>', forward: transfer('fallback', v.fallbackTo) }[v.fallback]
  return [
    '<dialplan name="Root">',
    v.recorded ? '<record name="whole_call" varname="recording" background="true"/>' : '',
    menu('main', otherwise),
    v.fallback === 'repeat' ? menu('again', '<hangup/>') : '',
    '</dialplan>',
  ].join('')
}

// Returns the menu this editor can edit, or null when the dialplan does something the editor cannot show.
export function fromDialplan(xml) {
  const tree = parseXml(xml)
  const menu = all(tree, 'menu')[0]
  const play = menu?.kids.find((k) => k.tag === 'play')
  if (!play) return null
  const keys = menu.kids.filter((k) => k.tag === 'keypress')
  const other = keys.find((k) => k.attrs.pressed === 'default')?.kids[0]
  const transfers = all(menu, 'transfer')
  const whisper = transfers[0]?.attrs['whisper-tts']
  const v = {
    ...emptyVoice(),
    menu: true,
    greeting: play.attrs.type === 'callfireid' ? sound(play.text.trim()) : { ...quiet(), kind: 'text', text: play.text.trim(), voice: (play.attrs.voice || 'female1').toUpperCase() },
    whisper: whisper ? { ...quiet(), kind: 'text', text: whisper } : quiet(),
    options: keys.filter((k) => KEYS.includes(k.attrs.pressed)).map((k) => ({
      key: k.attrs.pressed, label: (k.kids[0]?.attrs.name || '').replace(/^\d\s*/, ''), to: pretty(k.kids[0]?.text.trim()),
    })),
    fallback: { goto: 'repeat', transfer: 'forward' }[other?.tag] || 'hangup',
    fallbackTo: other?.tag === 'transfer' ? pretty(other.text.trim()) : '',
    recorded: all(tree, 'record').length > 0,
  }
  return same(tree, parseXml(toDialplan(v))) ? v : null
}

/* ---- Weekly schedule: the days and hours CallFire forwards calls ---- */
export const ZONES = {
  'America/Los_Angeles': 'Pacific', 'America/Denver': 'Mountain', 'America/Phoenix': 'Arizona', 'America/Chicago': 'Central',
  'America/New_York': 'Eastern', 'America/Anchorage': 'Alaska', 'Pacific/Honolulu': 'Hawaii',
}
const SHORT = { P: 'Pacific', M: 'Mountain', C: 'Central', E: 'Eastern', AK: 'Alaska', H: 'Hawaii' }
// CallFire only takes names like America/Los_Angeles, but can hold others, like "Pacific" or "PST". Returns '' when the name can't be read.
export function zoneName(given) {
  const name = String(given || '').trim()
  const code = name.toUpperCase().match(/^(AK|[PMCEH])(S|D)?T(\d[A-Z]{3})?$/)
  const word = code ? SHORT[code[1]] : name.replace(/^US\//i, '').replace(/ (standard |daylight )?time$/i, '')
  const known = Object.keys(ZONES).find((z) => ZONES[z].toLowerCase() === word.toLowerCase())
  if (known) return known
  if (!name.includes('/')) return ''
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: name }) && name
  } catch {
    return ''
  }
}
const clock = (t) => `${t?.hour % 12 || 12}:${String(t?.minute || 0).padStart(2, '0')} ${t?.hour >= 12 ? 'PM' : 'AM'}`
// A schedule with no days never applies, so it counts as none.
export function readSchedule(config) {
  const s = config?.callTrackingConfig?.weeklySchedule
  if (!s?.daysOfWeek?.length) return null
  const days = s.daysOfWeek.map((d) => String(d).slice(0, 3).toLowerCase().replace(/^./, (c) => c.toUpperCase()))
  return { zone: zoneName(s.timeZone), words: `${days.join(', ')}${s.startTimeOfDay && s.stopTimeOfDay ? `, ${clock(s.startTimeOfDay)} to ${clock(s.stopTimeOfDay)}` : ''}` }
}

/* ---- CallFire config <-> voice ---- */
export function readConfig(config) {
  const t = config?.callTrackingConfig
  const xml = config?.ivrInboundConfig?.dialplanXml || ''
  if (config?.configType === 'IVR' || (!t && xml)) {
    const voice = fromDialplan(xml)
    if (voice) return { voice, custom: '' }
    const tree = parseXml(xml)
    const transfers = all(tree, 'transfer')
    return {
      custom: xml || 'empty',
      voice: { ...emptyVoice(), menu: true, options: transfers.map((x, i) => ({ key: KEYS[i % 10], label: x.attrs.name || '', to: pretty(x.text.trim()) })), recorded: all(tree, 'record').some((r) => r.attrs.background === 'true') },
    }
  }
  return {
    custom: '',
    voice: {
      ...emptyVoice(),
      forwardTo: (t?.transferNumbers || []).map(pretty),
      greeting: sound(t?.introSoundId),
      whisper: sound(t?.whisperSoundId),
      voicemailGreeting: sound(t?.voicemailSoundId),
      screen: Boolean(t?.screen),
      recorded: Boolean(t?.recorded),
      voicemail: Boolean(t?.voicemail),
    },
  }
}

const message = (m, what, problems, needed) => {
  if (m.kind === 'none' && needed) problems.push(`Add ${what}.`)
  if (m.kind === 'text' && !m.text?.trim()) problems.push(`Type the words for ${what}.`)
  if (m.kind === 'text' && m.text?.length > MAX_TEXT) problems.push(`Keep ${what} under ${MAX_TEXT} characters.`)
  if (m.kind === 'text' && !VOICES[m.voice]) problems.push(`Pick a voice for ${what}.`)
  if (m.kind === 'sound' && !/^\d{1,20}$/.test(m.soundId)) problems.push(`Pick an audio file for ${what}.`)
}

// Everything that would leave callers stuck. Nothing is saved while this list has anything in it.
export function problemsWith(v, number) {
  const problems = []
  const own = e164(number)
  const phone = (to, where) => {
    if (!e164(to)) problems.push(`${where} needs a 10-digit US phone number.`)
    else if (e164(to) === own) problems.push(`${where} can't be this same number.`)
  }
  message(v.greeting, 'the greeting', problems, v.menu)
  message(v.whisper, 'the whisper', problems)
  if (v.menu) {
    if (!v.options.length) problems.push('Add at least one menu option.')
    if (new Set(v.options.map((o) => o.key)).size < v.options.length) problems.push('Each menu option needs its own key.')
    for (const o of v.options) {
      if (!KEYS.includes(o.key)) problems.push('Menu keys must be a single digit.')
      phone(o.to, `Key ${o.key}`)
    }
    if (!['hangup', 'repeat', 'forward'].includes(v.fallback)) problems.push('Pick what happens when no key is pressed.')
    if (v.fallback === 'forward') phone(v.fallbackTo, 'The fallback')
    if (v.whisper.kind === 'sound') problems.push('With a menu on, the whisper has to be typed text.')
  } else {
    if (!v.forwardTo.length) problems.push('Add a number to forward calls to.')
    if (v.forwardTo.length > MAX_FORWARD) problems.push(`CallFire can forward to ${MAX_FORWARD} numbers at most.`)
    v.forwardTo.forEach((n, i) => phone(n, v.forwardTo.length > 1 ? `Forwarding number ${i + 1}` : 'Forwarding'))
    if (v.voicemail) message(v.voicemailGreeting, 'the voicemail greeting', problems)
  }
  return problems
}

const says = (m) => (m.kind === 'text' ? `"${m.text.trim() || '…'}"` : m.name ? `Plays "${m.name}".` : `Plays audio file ${m.soundId}.`)

// The call flow map, top to bottom.
export function flow(v, number) {
  const ways = v.forwardTo.map(pretty).join(' or ')
  return [
    ['start', 'Start', `Someone dials ${pretty(number)}.`],
    v.greeting.kind !== 'none' && ['greeting', v.menu ? 'Greeting and menu' : 'Greeting', says(v.greeting)],
    v.recorded && ['record', 'Recording', 'The call is recorded.'],
    v.menu && ['menu', 'Keypad menu', '', v.options.map((o) => [o.key, o.label || 'No description', pretty(o.to) || 'No number yet'])],
    v.menu && ['fallback', 'No key pressed, or a wrong one', { hangup: 'The call hangs up.', repeat: 'The menu plays once more, then hangs up.', forward: `Forwards to ${pretty(v.fallbackTo) || 'no number yet'}.` }[v.fallback]],
    !v.menu && ['forward', 'Forward', ways ? `Rings ${ways}.` : 'No number yet.'],
    v.whisper.kind !== 'none' && ['whisper', 'Whisper', `Only the person answering hears: ${says(v.whisper)}`],
    !v.menu && v.screen && ['screen', 'Call screening', 'The person answering chooses whether to take the call.'],
    ['connect', 'Connected', 'The caller and the person answering can talk.'],
    !v.menu && v.voicemail && ['voicemail', 'If nobody answers', v.voicemailGreeting.kind === 'none' ? 'The caller can leave a voicemail.' : `${says(v.voicemailGreeting)} Then the caller can leave a voicemail.`],
  ].filter(Boolean)
}

// What a save would change, in plain words.
export function changes(before, after, number) {
  const lines = (v) => Object.fromEntries(flow(v, number).map(([id, title, text, routes]) => [id, [title, [text, ...(routes || []).map(([k, l, to]) => `${k}: ${l}, ${to}`)].filter(Boolean).join(' ')]]))
  const a = lines(before)
  const b = lines(after)
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k]?.join() !== b[k]?.join()).map((k) => ({ title: (b[k] || a[k])[0], from: a[k]?.[1] || 'Off', to: b[k]?.[1] || 'Off' }))
}
