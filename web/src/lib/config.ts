import { createHmac } from 'node:crypto'

export const ORG_NAME = process.env.ORG_NAME || 'BITS WILP Immersion'
export const TIMEZONE = process.env.APP_TIMEZONE || 'Asia/Kolkata'

/** Keyed hash, so neither dates of birth nor IP addresses are stored readable or guessable. */
export function keyed(...parts: string[]) {
  const secret = process.env.APP_SECRET
  if (!secret || secret.length < 32) throw new Error('APP_SECRET must be set to at least 32 characters')
  return createHmac('sha256', secret).update(parts.join('\0')).digest('hex')
}

export function formatTime(date: Date | null) {
  return date ? date.toLocaleString('en-IN', { timeZone: TIMEZONE, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''
}
