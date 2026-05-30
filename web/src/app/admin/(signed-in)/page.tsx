import type { Metadata } from 'next'
import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { listEvents } from '@/lib/events'
import { EventFields, Phase } from '../event-fields'
import { percent, Stats } from '../stats'
import { NewEvent } from './new-event'

export const metadata: Metadata = { title: 'Events' }

export default async function Events() {
  await requireAdmin() // the layout's check does not cover requests for the page alone
  const events = await listEvents()
  const sum = (key: 'total' | 'issued' | 'redeemed') => events.reduce((all, event) => all + event[key], 0)
  return (
    <>
      <h1>Events</h1>
      {events.length > 0 && <Stats total={sum('total')} issued={sum('issued')} redeemed={sum('redeemed')} />}
      <details className="panel" open={!events.length}>
        <summary>Create an event</summary>
        <NewEvent><EventFields /></NewEvent>
      </details>
      {events.length > 0 && (
        <div className="scroll"><table>
          <thead><tr><th>Event</th><th>Date</th><th>Status</th><th>Had lunch</th></tr></thead>
          <tbody>
            {events.map((event) => (
              <tr key={event.id}>
                <td><Link href={`/admin/events/${event.id}`}>{event.name}</Link></td>
                <td>{event.event_date}</td>
                <td><Phase event={event} /></td>
                <td>{event.redeemed} of {event.total} ({percent(event.redeemed, event.total)}%)</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
    </>
  )
}
