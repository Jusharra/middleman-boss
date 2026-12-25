// Mailbox passwords are kept in Airtable only in encrypted form (AES-256-GCM). The key comes from SESSION_SECRET, which lives in Netlify,
// and each password is tied to its own address. If SESSION_SECRET changes, the passwords have to be typed in again.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto'

const key = () => Buffer.from(hkdfSync('sha256', process.env.SESSION_SECRET, 'hq', 'mailbox passwords', 32))

export function seal(password, address) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key(), iv).setAAD(Buffer.from(address))
  const body = Buffer.concat([c.update(password, 'utf8'), c.final()])
  return 'v1.' + Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url')
}

// Returns '' when the value was not made by seal() for this address.
export function unseal(value, address) {
  try {
    if (!value?.startsWith('v1.')) return ''
    const all = Buffer.from(value.slice(3), 'base64url')
    const d = createDecipheriv('aes-256-gcm', key(), all.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(address)).setAuthTag(all.subarray(12, 28))
    return Buffer.concat([d.update(all.subarray(28)), d.final()]).toString('utf8')
  } catch {
    return ''
  }
}
