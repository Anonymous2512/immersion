import { db, transaction } from '@/lib/db'
import { body, HttpError, route, text } from '@/lib/http'
import { hashPassword } from '@/lib/password'

/** Turns an account on or off, or sets a new password. Either way the person is signed out everywhere. */
export const PATCH = route<{ id: string }>('admin', async (req, { id }, admin) => {
  const data = await body(req)
  if (typeof data.active === 'boolean' && id === admin.id) throw new HttpError(400, "You can't turn off your own account")
  const password = data.password === undefined ? null : text(data.password, 'Password')
  if (password && password.length < 10) throw new HttpError(400, 'The password must be at least 10 characters')
  const hash = password && (await hashPassword(password))
  await transaction(async (q) => {
    const { rowCount } = await q.query(
      'update admin_users set active = coalesce($2, active), password_hash = coalesce($3, password_hash) where id = $1 and not hidden',
      [id, typeof data.active === 'boolean' ? data.active : null, hash])
    if (!rowCount) throw new HttpError(404, 'This account no longer exists')
    await q.query('delete from sessions where admin_id = $1', [id])
  })
})

/** Deletes a team member. Only the hidden master account may do this. Their past scans stay in the records. */
export const DELETE = route<{ id: string }>('admin', async (_req, { id }, admin) => {
  if (!admin.hidden) throw new HttpError(403, 'Only the master account can remove team members')
  if (id === admin.id) throw new HttpError(400, "You can't remove your own account")
  const { rowCount } = await db().query('delete from admin_users where id = $1 and not hidden', [id])
  if (!rowCount) throw new HttpError(404, 'This account no longer exists')
})
