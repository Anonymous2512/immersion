import { TIMEZONE } from './config'
import { db } from './db'
import { HttpError, text } from './http'

export type EventRow = {
  id: string; slug: string; name: string; event_date: string; start_time: string; end_time: string; active: boolean
  phase: 'upcoming' | 'open' | 'ended'
  total: number; issued: number; redeemed: number
}

const SELECT = `
  select e.id, e.slug, e.name, e.event_date, to_char(e.start_time, 'HH24:MI') start_time, to_char(e.end_time, 'HH24:MI') end_time, e.active,
    case when now() < (e.event_date + e.start_time) at time zone $1 then 'upcoming'
         when now() > (e.event_date + e.end_time) at time zone $1 then 'ended' else 'open' end phase,
    (select count(*)::int from participants p where p.event_id = e.id) total,
    (select count(*)::int from participants p join coupons c on c.participant_id = p.id and c.revoked_at is null where p.event_id = e.id) issued,
    (select count(*)::int from redemptions r where r.event_id = e.id) redeemed
  from events e`

export async function listEvents(): Promise<EventRow[]> {
  return (await db().query(`${SELECT} order by e.event_date desc, e.created_at desc`, [TIMEZONE])).rows
}

export async function getEvent(by: 'id' | 'slug', value: string): Promise<EventRow | null> {
  return (await db().query(`${SELECT} where e.${by} = $2`, [TIMEZONE, value])).rows[0] ?? null
}

export async function mustGetEvent(id: string) {
  const event = await getEvent('id', id)
  if (!event) throw new HttpError(404, 'This event no longer exists')
  return event
}

export function readEventFields(data: Record<string, unknown>) {
  const name = text(data.name, 'Event name', 120)
  const date = text(data.date, 'Date')
  const start = text(data.start, 'Start time')
  const end = text(data.end, 'End time')
  const parsed = /^20\d\d-\d\d-\d\d$/.test(date) ? new Date(`${date}T00:00:00Z`) : null
  if (!parsed || Number.isNaN(+parsed) || parsed.toISOString().slice(0, 10) !== date) throw new HttpError(400, 'Enter a valid date')
  if (![start, end].every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t))) throw new HttpError(400, 'Enter valid times')
  if (end <= start) throw new HttpError(400, 'The end time must be after the start time')
  return { name, date, start, end }
}

/** The student link for an event name. `n` tells apart events with the same name. */
function slugFor(name: string, n: number) {
  const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '') || 'event'
  return n === 1 ? base : `${base}-${n}`
}

export async function createEvent({ name, date, start, end }: ReturnType<typeof readEventFields>): Promise<string> {
  for (let n = 1; ; n++) {
    const { rows } = await db().query(
      `insert into events (slug, name, event_date, start_time, end_time) values ($1, $2, $3, $4, $5)
       on conflict (slug) do nothing returning id`, [slugFor(name, n), name, date, start, end])
    if (rows[0]) return rows[0].id
  }
}

/** A new name gives the event a new student link. The earlier link stops working. */
export async function updateEvent(event: EventRow, { name, date, start, end }: ReturnType<typeof readEventFields>) {
  for (let n = 1; ; n++) {
    const slug = name === event.name ? event.slug : slugFor(name, n)
    const { rowCount } = await db().query(
      `update events set name = $2, event_date = $3, start_time = $4, end_time = $5, slug = $6
       where id = $1 and not exists (select 1 from events other where other.id <> $1 and other.slug = $6)`,
      [event.id, name, date, start, end, slug])
    if (rowCount) return
    await mustGetEvent(event.id)
  }
}

export type Attendee = {
  id: string; student_id: string; name: string
  issued_at: Date | null; revoked: boolean; redeemed_at: Date | null; redeemed_by: string | null
  /** Only for people added by name, whose QR code the organiser sends them. */
  extra: boolean; token: string | null
}

export async function listAttendees(eventId: string): Promise<Attendee[]> {
  return (await db().query(
    `select p.id, p.student_id, p.name, c.created_at issued_at, r.redeemed_at, r.admin_name redeemed_by,
       p.dob_hmac is null extra, case when p.dob_hmac is null then c.token end token,
       c.id is null and exists (select 1 from coupons old where old.participant_id = p.id) revoked
     from participants p
     left join coupons c on c.participant_id = p.id and c.revoked_at is null
     left join redemptions r on r.participant_id = p.id
     where p.event_id = $1 order by p.name, p.student_id`, [eventId])).rows
}

export type LogEntry = { id: string; admin_name: string; action: string; result: string | null; student_id: string | null; student_name: string | null; created_at: Date }

export async function listLog(eventId: string, scansOnly: boolean, limit: number): Promise<LogEntry[]> {
  return (await db().query(
    `select id, admin_name, action, result, student_id, student_name, created_at from audit_logs
     where event_id = $1 and (not $2 or action = 'scan') order by id desc limit $3`, [eventId, scansOnly, limit])).rows
}
