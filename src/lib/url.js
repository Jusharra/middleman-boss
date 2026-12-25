// Accepts what people type ("mysite.com") and returns a clean https address, or '' if it is not a public web address.
export function webAddress(value) {
  const typed = String(value ?? '').trim()
  if (!typed || typed.length > 300 || /\s/.test(typed)) return ''
  try {
    const u = new URL(/^[a-z][a-z\d+.-]*:/i.test(typed) ? typed : `https://${typed}`)
    if (!/^https?:$/.test(u.protocol) || u.username || !/^[a-z\d.-]+\.[a-z][a-z\d-]+$/i.test(u.hostname)) return ''
    return u.href.replace(/\/$/, '')
  } catch {
    return ''
  }
}
