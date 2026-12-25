// One number's call settings: read them, save them, put them back.
import { createHash } from 'node:crypto'
import { get, pages, send, toNumber } from './callfire.js'
import { e164, problemsWith, readConfig, readSchedule, tidy, toDialplan, zoneName } from '../../src/lib/voice.js'

const configPath = (n) => `/numbers/leases/configs/${n}`
const leasePath = (n) => `/numbers/leases/${n}`
const stamp = (config) => createHash('sha1').update(JSON.stringify([config.configType, config.callTrackingConfig, config.ivrInboundConfig])).digest('hex')

export async function sounds() {
  const { items } = await pages('/campaigns/sounds', {}, 500)
  return items.map((s) => ({ id: String(s.id), name: s.name || `Audio file ${s.id}`, seconds: s.lengthInSeconds || 0 }))
}

// The schedule to send with a save. CallFire refuses its own schedule when the time zone in it is blank or not a full name.
const withZone = (config, zone) => (readSchedule(config) ? { weeklySchedule: { ...config.callTrackingConfig.weeklySchedule, timeZone: zone } } : {})

async function look(number) {
  const [lease, config, library] = await Promise.all([get(leasePath(number)), get(configPath(number)), sounds().catch(() => null)])
  const { voice, custom } = readConfig(config)
  for (const part of ['greeting', 'whisper', 'voicemailGreeting']) {
    const known = library?.find((s) => s.id === voice[part].soundId)
    if (known) voice[part].name = known.name
  }
  const schedule = readSchedule(config)
  return { config, line: { ...toNumber(lease, config), voice, custom, version: stamp(config), schedule: schedule && { ...schedule, likely: zoneName(lease.region?.timeZone) }, sounds: library || [] } }
}
export const line = async (number) => (await look(number)).line

export const speak = (text, voice) => send('POST', '/campaigns/sounds/tts', { message: text.trim(), voice })

const soundId = async (m) => {
  if (m.kind === 'none') return undefined
  return Number(m.soundId || (await speak(m.text, m.voice)).id)
}

// CallFire answers a save with nothing, so read the settings back and compare what callers will really get.
const essence = (config) => JSON.stringify([readConfig(config), readSchedule(config)])
async function put(number, config) {
  try {
    await send('PUT', configPath(number), config)
  } catch (e) {
    const schedule = config.callTrackingConfig?.weeklySchedule
    if (/time ?zone/i.test(e.message)) console.warn(`CallFire refused a time zone. Schedule sent: ${JSON.stringify(schedule || null)}`)
    if (/time ?zone/i.test(e.message) && schedule) throw new Error('CallFire did not accept the time zone of this number\'s weekly schedule, so nothing changed. Save again and pick a different one')
    throw e
  }
  const now = await look(number)
  return { line: now.line, matches: essence(now.config) === essence(config) }
}

// Returns { problem } when nothing was sent, or the settings as CallFire now has them plus the ones they replaced.
export async function saveVoice(number, input, version, zone) {
  const v = tidy(input)
  const problems = problemsWith(v, number)
  if (problems.length) return { problem: problems.join(' ') }
  const before = await get(configPath(number))
  if (stamp(before) !== version) return { problem: 'These settings changed in CallFire since you opened this page. Reload it, then make your change again' }

  let config
  if (v.menu) {
    config = { number, configType: 'IVR', ivrInboundConfig: { dialplanXml: toDialplan(v) } }
  } else {
    const timeZone = zoneName(zone) || readSchedule(before)?.zone
    if (readSchedule(before) && !timeZone) return { problem: 'This number has a weekly schedule with no time zone. Reload the page, save again and pick the time zone' }
    const [introSoundId, whisperSoundId, voicemailSoundId] = await Promise.all([v.greeting, v.whisper, v.voicemail ? v.voicemailGreeting : { kind: 'none' }].map(soundId))
    // Anything this page does not edit, such as a weekly schedule, stays as it was.
    const { introSoundId: _a, whisperSoundId: _b, voicemailSoundId: _c, weeklySchedule: _d, ...kept } = before.callTrackingConfig || {}
    config = {
      number,
      configType: 'TRACKING',
      callTrackingConfig: {
        ...kept, ...withZone(before, timeZone), transferNumbers: v.forwardTo.map(e164), screen: v.screen, recorded: v.recorded, voicemail: v.voicemail,
        ...(introSoundId && { introSoundId }), ...(whisperSoundId && { whisperSoundId }), ...(voicemailSoundId && { voicemailSoundId }),
      },
    }
  }
  if (before.textInboundConfig) config.textInboundConfig = before.textInboundConfig
  return { ...(await put(number, config)), before: before.configType ? before : null }
}

export async function restore(number, before) {
  if (!['TRACKING', 'IVR'].includes(before?.configType) || before.number !== number) return { problem: 'There is nothing to put back' }
  const { configType, callTrackingConfig, ivrInboundConfig, textInboundConfig } = before
  const old = readSchedule(before)
  // The old time zone may be one CallFire refuses. Then the one in use now stands in for it.
  const zone = old && (old.zone || readSchedule(await get(configPath(number)))?.zone)
  if (old && !zone) return { problem: 'The earlier weekly schedule has no time zone, so it cannot be put back from here' }
  const { weeklySchedule: _, ...kept } = callTrackingConfig || {}
  return put(number, { number, configType, callTrackingConfig: callTrackingConfig && { ...kept, ...withZone(before, zone) }, ivrInboundConfig, textInboundConfig })
}

// CallFire has no "release now". Without auto-renew the number ends with its billing period, and this can be undone until then.
export async function setRenew(number, on) {
  await send('PUT', leasePath(number), { number, autoRenew: on })
  const now = await line(number)
  return { line: now, matches: now.autoRenew === on }
}

export async function upload(name, bytes, type) {
  const form = new FormData()
  form.append('file', new Blob([bytes], { type }), `${name}.${type === 'audio/mpeg' ? 'mp3' : 'wav'}`)
  form.append('name', name)
  return send('POST', '/campaigns/sounds/files', form)
}

export async function webhooks() {
  const { items } = await pages('/webhooks', {}, 200)
  return items.map((w) => ({ id: String(w.id), name: w.name || '', url: w.callback || '', resource: w.resource || '', events: w.events || [], on: w.enabled !== false }))
}
export const addWebhook = (name, url) => send('POST', '/webhooks', { name, callback: url, resource: 'InboundCall', events: ['finished'], enabled: true })
export const removeWebhook = (id) => send('DELETE', `/webhooks/${id}`)
