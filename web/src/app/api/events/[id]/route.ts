import { audit } from '@/lib/coupons'
import { db } from '@/lib/db'
import { mustGetEvent, readEventFields, updateEvent } from '@/lib/events'
import { body, route } from '@/lib/http'

export const GET = route<{ id: string }>('staff', async (_req, { id }) => ({ event: await mustGetEvent(id) }))

export const PATCH = route<{ id: string }>('admin', async (req, { id }, admin) => {
  const data = await body(req)
  const event = await mustGetEvent(id)
  if (typeof data.active === 'boolean') {
    await db().query('update events set active = $2 where id = $1', [id, data.active])
    await audit(db(), id, admin, data.active ? 'activate' : 'deactivate', null)
  } else {
    await updateEvent(event, readEventFields(data))
  }
  return { event: await mustGetEvent(id) }
})

/** Removes the event with its roster, coupons, redemptions and log. */
export const DELETE = route<{ id: string }>('admin', async (_req, { id }) => {
  await mustGetEvent(id)
  await db().query('delete from events where id = $1', [id])
})
