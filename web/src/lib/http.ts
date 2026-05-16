import { NextRequest, NextResponse } from 'next/server'
import { currentAdmin, type Admin } from './auth'
import { keyed } from './config'
import { db } from './db'

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

type Access = 'public' | 'staff' | 'admin'
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Wraps a route handler with access control and JSON errors. "staff" includes scanner-only accounts. */
export function route<P = object>(access: Access, handler: (req: NextRequest, params: P, admin: Admin) => Promise<unknown>) {
  return async (req: NextRequest, context: { params: Promise<P> }): Promise<Response> => {
    try {
      const origin = req.headers.get('origin')
      if (req.method !== 'GET' && origin && !req.headers.get('authorization')) {
        const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
        if (URL.parse(origin)?.host !== host) throw new HttpError(403, 'Request blocked')
      }
      const admin = access === 'public' ? null : await currentAdmin(req)
      if (access !== 'public' && !admin) throw new HttpError(401, 'Please sign in again')
      if (access === 'admin' && admin!.role !== 'admin') throw new HttpError(403, 'Your account can only scan coupons')
      const params = (await context.params) ?? ({} as P)
      for (const [key, value] of Object.entries(params as Record<string, string>)) {
        if (key !== 'slug' && !UUID.test(value)) throw new HttpError(404, 'Not found')
      }
      const result = await handler(req, params, admin!)
      return result instanceof Response ? result : NextResponse.json(result ?? { ok: true })
    } catch (error) {
      if (error instanceof HttpError) return NextResponse.json({ error: error.message }, { status: error.status })
      console.error(req.method, req.nextUrl.pathname, error instanceof Error ? error.message : 'failed')
      return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
    }
  }
}

export async function body(req: NextRequest): Promise<Record<string, unknown>> {
  const data = await req.json().catch(() => null)
  if (!data || typeof data !== 'object') throw new HttpError(400, 'Invalid request')
  return data
}

export function text(value: unknown, label: string, max = 200): string {
  const result = typeof value === 'string' ? value.replaceAll('\0', '').trim() : ''
  if (!result) throw new HttpError(400, `${label} is required`)
  if (result.length > max) throw new HttpError(400, `${label} is too long`)
  return result
}

export function clientIp(req: NextRequest) {
  return req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown'
}

/**
 * Counts an attempt against each limit and refuses once one is exceeded. Returns a function that
 * gives the attempts back, called on success, so only wrong guesses use up the allowance. A whole
 * class behind one campus Wi-Fi address therefore does not lock itself out.
 */
export async function limitFailures(limits: { key: string[]; max: number }[]) {
  const keys = limits.map((limit) => keyed('limit', ...limit.key))
  if (Math.random() < 0.02) await db().query('delete from rate_limits where resets_at < now()')
  for (const [i, limit] of limits.entries()) {
    const { rows } = await db().query(
      `insert into rate_limits (key, count, resets_at) values ($1, 1, now() + interval '10 minutes')
       on conflict (key) do update set
         count = case when rate_limits.resets_at < now() then 1 else rate_limits.count + 1 end,
         resets_at = case when rate_limits.resets_at < now() then excluded.resets_at else rate_limits.resets_at end
       returning count`, [keys[i]])
    if (rows[0].count > limit.max) throw new HttpError(429, 'Too many attempts. Please wait 10 minutes and try again.')
  }
  return () => db().query('update rate_limits set count = greatest(count - 1, 0) where key = any($1)', [keys])
}
