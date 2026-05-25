import { db } from '@/lib/db'
import { body, HttpError, route, text } from '@/lib/http'
import { hashPassword } from '@/lib/password'

export const POST = route('admin', async (req) => {
  const data = await body(req)
  const email = text(data.email, 'Email').toLowerCase()
  const name = text(data.name, 'Name', 80)
  const password = text(data.password, 'Password')
  if (!/^\S+@\S+$/.test(email)) throw new HttpError(400, 'Enter a valid email')
  if (password.length < 10) throw new HttpError(400, 'The password must be at least 10 characters')
  const { rowCount } = await db().query(
    'insert into admin_users (email, name, password_hash, role) values ($1, $2, $3, $4) on conflict (email) do nothing',
    [email, name, await hashPassword(password), data.role === 'admin' ? 'admin' : 'scanner'])
  if (!rowCount) throw new HttpError(409, 'Someone already uses this email')
})
