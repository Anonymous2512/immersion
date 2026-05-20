import { randomBytes } from 'node:crypto'
import type { PoolClient } from 'pg'
import type { Admin } from './auth'
import { keyed } from './config'
import { db, transaction } from './db'
import { mustGetEvent } from './events'
import { HttpError } from './http'
import { matchName } from './identity'

export type ScanResult = 'SUCCESS' | 'ALREADY_USED' | 'INVALID' | 'EXPIRED' | 'REVOKED' | 'EVENT_INACTIVE'
type Person = { id: string; student_id: string; name: string }
type Querier = Pick<PoolClient, 'query'>

export const dobKey = (eventId: string, dob: string) => keyed('dob', eventId, dob)

// Uppercase hex fits the QR "alphanumeric" mode, which gives larger squares that scan faster.
const newToken = () => randomBytes(16).toString('hex').toUpperCase()

export async function audit(q: Querier, eventId: string, admin: Admin, action: string, result: string | null, person?: Person) {
  await q.query(
    'insert into audit_logs (event_id, admin_id, admin_name, action, result, student_id, student_name) values ($1, $2, $3, $4, $5, $6, $7)',
    [eventId, admin.id, admin.name, action, result, person?.student_id ?? null, person?.name ?? null])
}

/** The row lock makes everything that happens to one student's coupon happen one at a time. */
async function lockPerson(q: Querier, eventId: string, id: string): Promise<Person | undefined> {
  return (await q.query('select id, student_id, name from participants where id = $1 and event_id = $2 for update', [id, eventId])).rows[0]
}

export type Coupon = { status: 'ready' | 'redeemed' | 'revoked'; name: string; token?: string }

/** Finds the student and returns their coupon, creating it the first time. Null when nobody matches. */
export async function claimCoupon(eventId: string, name: string, dob: string): Promise<Coupon | null> {
  const { rows } = await db().query('select id, name from participants where event_id = $1 and dob_hmac = $2', [eventId, dobKey(eventId, dob)])
  const scored = rows.map((row) => ({ id: row.id as string, score: matchName(name, row.name) })).filter((c) => c.score > 0)
  const best = Math.max(...scored.map((c) => c.score))
  const matches = scored.filter((c) => c.score === best)
  if (matches.length !== 1) return null

  return transaction(async (q) => {
    const person = await lockPerson(q, eventId, matches[0].id)
    if (!person) return null
    if ((await q.query('select 1 from redemptions where participant_id = $1', [person.id])).rowCount) return { status: 'redeemed', name: person.name }
    const { rows: coupons } = await q.query('select token, revoked_at from coupons where participant_id = $1', [person.id])
    const live = coupons.find((c) => !c.revoked_at)
    if (live) return { status: 'ready', name: person.name, token: live.token }
    // A coupon the organiser cancelled only comes back when the organiser restores it.
    if (coupons.length) return { status: 'revoked', name: person.name }
    const token = newToken()
    await q.query('insert into coupons (participant_id, token) values ($1, $2)', [person.id, token])
    return { status: 'ready', name: person.name, token }
  })
}

/** Looks up a coupon the student's phone already holds. */
export async function checkCoupon(eventId: string, token: string): Promise<Coupon | null> {
  const { rows } = await db().query(
    `select p.name, c.token, c.revoked_at, r.id redemption from coupons c join participants p on p.id = c.participant_id
     left join redemptions r on r.coupon_id = c.id where p.event_id = $1 and c.token = $2`, [eventId, token])
  const row = rows[0]
  if (!row) return null
  return { name: row.name, token: row.token, status: row.redemption ? 'redeemed' : row.revoked_at ? 'revoked' : 'ready' }
}

export type Redemption = { result: ScanResult; student?: { id: string; name: string }; redeemedAt?: Date; redeemedBy?: string; message?: string }

/**
 * Redeems a coupon exactly once. `scanId` identifies one physical scan: if the reply to a successful
 * scan is lost on the network, sending it again reports that same success rather than "already used".
 */
export async function redeem(eventId: string, token: string, scanId: string, admin: Admin): Promise<Redemption> {
  const event = await mustGetEvent(eventId)
  return transaction(async (q) => {
    const finish = async (result: ScanResult, person?: Person, extra: Partial<Redemption> = {}): Promise<Redemption> => {
      await audit(q, eventId, admin, 'scan', result, person)
      return { result, student: person && { id: person.student_id, name: person.name }, ...extra }
    }
    const { rows: found } = await q.query(
      'select c.id, c.participant_id, p.event_id from coupons c join participants p on p.id = c.participant_id where c.token = $1', [token])
    if (!found[0]) return finish('INVALID')
    if (found[0].event_id !== eventId) return finish('INVALID', undefined, { message: 'This coupon is for a different event' })

    const person = await lockPerson(q, eventId, found[0].participant_id)
    if (!person) return finish('INVALID')
    // Read again now that the lock is held: another scan may have finished while this one waited.
    const { rows: state } = await q.query(
      `select c.revoked_at, r.coupon_id, r.scan_id, r.redeemed_at, r.admin_name from coupons c
       left join redemptions r on r.participant_id = c.participant_id where c.id = $1`, [found[0].id])
    const coupon = state[0]

    if (coupon.coupon_id === found[0].id && coupon.scan_id === scanId.toLowerCase()) {
      return { result: 'SUCCESS', student: { id: person.student_id, name: person.name }, redeemedAt: coupon.redeemed_at }
    }
    if (coupon.revoked_at) return finish('REVOKED', person)
    if (coupon.redeemed_at) return finish('ALREADY_USED', person, { redeemedAt: coupon.redeemed_at, redeemedBy: coupon.admin_name })
    if (!event.active) return finish('EVENT_INACTIVE', person, { message: 'This event is turned off in the dashboard' })
    if (event.phase === 'upcoming') return finish('EVENT_INACTIVE', person, { message: `This event opens on ${event.event_date} at ${event.start_time}` })
    if (event.phase === 'ended') return finish('EXPIRED', person, { message: 'This event has ended' })

    const { rows } = await q.query(
      `insert into redemptions (event_id, participant_id, coupon_id, admin_id, admin_name, scan_id) values ($1, $2, $3, $4, $5, $6)
       on conflict do nothing returning redeemed_at`, [eventId, person.id, found[0].id, admin.id, admin.name, scanId])
    return rows[0] ? finish('SUCCESS', person, { redeemedAt: rows[0].redeemed_at }) : finish('ALREADY_USED', person)
  })
}

/** Creates a coupon for someone who is not on the student list, such as a photographer. */
export async function addExtra(eventId: string, name: string, admin: Admin) {
  return transaction(async (q) => {
    if (!(await q.query('select 1 from events where id = $1 for update', [eventId])).rowCount) throw new HttpError(404, 'This event no longer exists')
    const { rows } = await q.query(
      `insert into participants (event_id, student_id, name)
       select $1, 'EXTRA-' || coalesce(max(substring(student_id from '^EXTRA-([0-9]{1,6})$')::int), 0) + 1, $2 from participants where event_id = $1
       returning id, student_id, name`, [eventId, name])
    const token = newToken()
    await q.query('insert into coupons (participant_id, token) values ($1, $2)', [rows[0].id, token])
    await audit(q, eventId, admin, 'extra', null, rows[0])
    return { name, token }
  })
}

export type CouponAction = 'revoke' | 'restore' | 'remove'

/** "restore" makes the same QR code work again after it was used or cancelled. */
export async function changeCoupon(eventId: string, participantId: string, action: CouponAction, admin: Admin) {
  await transaction(async (q) => {
    const person = await lockPerson(q, eventId, participantId)
    if (!person) throw new HttpError(404, 'This student is not on the list')
    if (action === 'restore') {
      const used = await q.query('delete from redemptions where participant_id = $1', [participantId])
      const restored = used.rowCount || (await q.query(
        `update coupons set revoked_at = null where id = (select id from coupons where participant_id = $1 order by created_at desc limit 1)
         and revoked_at is not null`, [participantId])).rowCount
      if (!restored) throw new HttpError(409, `${person.name}'s QR code has not been used or cancelled`)
      return audit(q, eventId, admin, action, null, person)
    }
    if ((await q.query('select 1 from redemptions where participant_id = $1', [participantId])).rowCount) {
      throw new HttpError(409, `${person.name} has already had lunch, so this can't be changed`)
    }
    if (action === 'remove') {
      await q.query('delete from participants where id = $1', [participantId])
    } else {
      await q.query('update coupons set revoked_at = now() where participant_id = $1 and revoked_at is null', [participantId])
    }
    await audit(q, eventId, admin, action, null, person)
  })
}
