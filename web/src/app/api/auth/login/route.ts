import { NextResponse } from 'next/server'
import { COOKIE, createSession } from '@/lib/auth'
import { db } from '@/lib/db'
import { body, clientIp, HttpError, limitFailures, route, text } from '@/lib/http'
import { hashPassword, verifyPassword } from '@/lib/password'

const decoy = hashPassword('no account has this password')

export const POST = route('public', async (req) => {
  const data = await body(req)
  const email = text(data.email, 'Email').toLowerCase()
  const password = text(data.password, 'Password')
  const forgive = await limitFailures([{ key: ['login', clientIp(req), email], max: 10 }, { key: ['login', email], max: 50 }])

  const { rows } = await db().query('select id, email, name, role, active, password_hash from admin_users where email = $1', [email])
  const user = rows[0]
  // Always do the slow comparison, so response time does not reveal which emails exist.
  const correct = await verifyPassword(password, user?.password_hash ?? (await decoy))
  if (!correct || !user?.active) throw new HttpError(401, 'Wrong email or password')
  await forgive()

  const admin = { id: user.id, email: user.email, name: user.name, role: user.role }
  if (data.client === 'mobile') return { admin, token: (await createSession(user.id)).token }
  if (user.role !== 'admin') throw new HttpError(403, 'This account is for the scanner app only')
  const { token, maxAge } = await createSession(user.id)
  const response = NextResponse.json({ admin })
  const secure = (req.headers.get('x-forwarded-proto') ?? req.nextUrl.protocol).startsWith('https')
  response.cookies.set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge })
  return response
})
