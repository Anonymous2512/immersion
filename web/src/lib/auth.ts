import { createHash, randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import type { NextRequest } from 'next/server'
import { db } from './db'

export type Admin = { id: string; email: string; name: string; role: 'admin' | 'scanner'; hidden: boolean }
export const COOKIE = 'session'
const DAYS = 14

const digest = (token: string) => createHash('sha256').update(token).digest('hex')

export async function createSession(adminId: string) {
  const token = randomBytes(32).toString('base64url')
  await db().query('delete from sessions where expires_at < now()')
  await db().query('insert into sessions (token_hash, admin_id, expires_at) values ($1, $2, now() + make_interval(days => $3))', [digest(token), adminId, DAYS])
  return { token, maxAge: DAYS * 86_400 }
}

async function adminFor(token: string | undefined): Promise<Admin | null> {
  if (!token) return null
  const { rows } = await db().query(
    `select a.id, a.email, a.name, a.role, a.hidden from sessions s join admin_users a on a.id = s.admin_id
     where s.token_hash = $1 and s.expires_at > now() and a.active`, [digest(token)])
  return rows[0] ?? null
}

const tokenOf = (req: NextRequest) => req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1] ?? req.cookies.get(COOKIE)?.value

export const currentAdmin = (req: NextRequest) => adminFor(tokenOf(req))

export async function endSession(req: NextRequest) {
  const token = tokenOf(req)
  if (token) await db().query('delete from sessions where token_hash = $1', [digest(token)])
}

/** For dashboard pages: the signed-in administrator, or a redirect to the sign-in page. */
export async function requireAdmin(): Promise<Admin> {
  const admin = await adminFor((await cookies()).get(COOKIE)?.value)
  if (admin?.role !== 'admin') redirect('/admin/login')
  return admin
}
