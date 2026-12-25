// Gmail without an app password: you make a Google sign-in for your own use ("Personal mode"), and HQ keeps the key Google hands back.
import { MailError } from './errors.js'

export const SCOPE = 'https://mail.google.com/'
export const MARK = 'google:'

async function token(client, grant) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', signal: AbortSignal.timeout(10_000),
    body: new URLSearchParams({ client_id: client.id, client_secret: client.secret, ...grant }),
  }).catch(() => null)
  const out = await res?.json().catch(() => null)
  if (res?.ok && out?.access_token) return out
  if (out?.error === 'invalid_client') throw new MailError("Google didn't recognize that client ID and secret. Copy both again from Google")
  if (out?.error === 'invalid_grant') throw new MailError('Google needs you to sign in again for this inbox')
  console.error('google token', res?.status || 'no answer', out?.error || '')
  throw new MailError("Google didn't answer properly. Try again in a few minutes")
}

export const accessToken = async (client) => {
  if (!client.refresh) throw new MailError('Sign in with Google to finish connecting this inbox')
  return (await token(client, { grant_type: 'refresh_token', refresh_token: client.refresh })).access_token
}

export async function finish(client, code, redirect_uri) {
  const out = await token(client, { grant_type: 'authorization_code', code, redirect_uri })
  if (!out.scope?.split(' ').includes(SCOPE)) throw new MailError('Google was not allowed to share the email. Sign in again and tick the Gmail box')
  if (!out.refresh_token) throw new MailError('Google did not finish the sign-in. Try it once more')
  return { ...client, refresh: out.refresh_token }
}

export const signInUrl = (client, mailbox, redirect_uri, state) => 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
  client_id: client.id, redirect_uri, state, response_type: 'code', scope: SCOPE, access_type: 'offline', prompt: 'consent', login_hint: mailbox,
})
