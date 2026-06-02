import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { requireAdmin } from '@/lib/auth'
import { formatTime } from '@/lib/config'
import { getEvent, listAttendees, listLog } from '@/lib/events'
import { UUID } from '@/lib/http'
import { ActionButton, ActionForm } from '../../../action'
import { EventFields, Phase } from '../../../event-fields'
import { Stats } from '../../../stats'
import { ExtraCoupon } from './extra'
import { Attendance } from './attendance'
import { AutoRefresh, ShareLink } from './live'
import { RosterUpload } from './upload'

type Props = { params: Promise<{ id: string }> }
export const metadata: Metadata = { title: 'Event' }

const ACTIONS: Record<string, string> = {
  import: 'Uploaded the student list', revoke: 'Cancelled coupon', reissue: 'Issued a new coupon', remove: 'Removed from the list',
  restore: 'Made the same QR code work again', extra: 'Created an extra QR code',
  activate: 'Turned the event on', deactivate: 'Turned the event off',
}
const RESULTS: Record<string, string> = {
  SUCCESS: 'Redeemed', ALREADY_USED: 'Rejected, already used', INVALID: 'Rejected, not a valid coupon', EXPIRED: 'Rejected, event ended',
  REVOKED: 'Rejected, coupon cancelled', EVENT_INACTIVE: 'Rejected, event not open',
}

export default async function EventPage({ params }: Props) {
  await requireAdmin() // the layout's check does not cover requests for the page alone
  const { id } = await params
  const event = UUID.test(id) ? await getEvent('id', id) : null
  if (!event) notFound()
  const [attendees, log] = await Promise.all([listAttendees(id), listLog(id, false, 100)])
  const api = `/api/events/${id}`
  return (
    <>
      <AutoRefresh />
      <header className="title">
        <div><h1>{event.name}</h1><p>{event.event_date}, {event.start_time} to {event.end_time} <Phase event={event} /></p></div>
        <ActionButton path={api} method="PATCH" data={{ active: !event.active }}>{event.active ? 'Turn event off' : 'Turn event on'}</ActionButton>
      </header>
      {event.total > 0 && <Stats total={event.total} issued={event.issued} redeemed={event.redeemed} />}
      <div className="pair">
        <section className="panel"><h2>Student list</h2><RosterUpload eventId={id} hasStudents={event.total > 0} /></section>
        <section className="panel"><h2>Student link</h2><ShareLink slug={event.slug} /></section>
        <section className="panel"><h2>Extra QR codes</h2><ExtraCoupon eventId={id} eventName={event.name} /></section>
      </div>
      {event.total > 0 && (
        <section>
          <div className="title">
            <h2>Attendance</h2>
            <p className="buttons">
              <a className="primary" href={`${api}/export?format=xlsx`} download>Download Excel</a>
              <a href={`${api}/export?format=csv`} download>CSV</a>
              <a href={`${api}/export?format=xlsx&only=pending`} download>Not redeemed only</a>
            </p>
          </div>
          <Attendance eventId={id} eventName={event.name} rows={attendees.map((a) => ({ ...a, issued_at: formatTime(a.issued_at), redeemed_at: formatTime(a.redeemed_at) }))} />
        </section>
      )}
      <details className="panel">
        <summary>Activity log</summary>
        {log.length === 0 ? <p>Nothing has happened yet.</p> : (
          <div className="scroll"><table>
            <thead><tr><th>Time</th><th>By</th><th>What happened</th><th>Person</th></tr></thead>
            <tbody>
              {log.map((entry) => (
                <tr key={entry.id}>
                  <td>{formatTime(entry.created_at)}</td><td>{entry.admin_name}</td>
                  <td>{entry.action === 'scan' ? RESULTS[entry.result!] : `${ACTIONS[entry.action]}${entry.result ? `: ${entry.result}` : ''}`}</td>
                  <td>{entry.student_name} {entry.student_id && <small>{entry.student_id}</small>}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </details>
      <details className="panel">
        <summary>Edit or delete event</summary>
        <ActionForm path={api} method="PATCH" submit="Save changes" done="Saved"><EventFields values={event} /></ActionForm>
        <p>Deleting removes the student list, coupons and attendance for good. Download the attendance first.</p>
        <ActionButton className="danger" path={api} method="DELETE" goTo="/admin"
          confirm={`Delete "${event.name}" with its ${event.total} people and ${event.redeemed} redemptions? This cannot be undone.`}>Delete event</ActionButton>
      </details>
    </>
  )
}
