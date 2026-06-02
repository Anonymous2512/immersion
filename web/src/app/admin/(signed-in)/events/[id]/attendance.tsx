'use client'
import { useState } from 'react'
import { saveCoupon } from '@/lib/coupon-image'
import { ActionButton } from '../../../action'

type Row = { id: string; student_id: string; name: string; issued_at: string; revoked: boolean; redeemed_at: string; redeemed_by: string | null; extra: boolean; token: string | null }
const FILTERS = {
  all: ['Everyone', () => true], redeemed: ['Redeemed', (r: Row) => !!r.redeemed_at],
  pending: ['Not redeemed', (r: Row) => !r.redeemed_at], none: ['No QR yet', (r: Row) => !r.issued_at],
  extra: ['Extra QR codes', (r: Row) => r.extra],
} as const

export function Attendance({ eventId, eventName, rows }: { eventId: string; eventName: string; rows: Row[] }) {
  const [filter, setFilter] = useState<keyof typeof FILTERS>('all')
  const [search, setSearch] = useState('')
  const term = search.trim().toLowerCase()
  const shown = rows.filter((r) => FILTERS[filter][1](r) && `${r.name} ${r.student_id}`.toLowerCase().includes(term))
  return (
    <>
      <div className="filters">
        <input type="search" aria-label="Search people" placeholder="Search name or ID" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Show" value={filter} onChange={(e) => setFilter(e.target.value as keyof typeof FILTERS)}>
          {Object.entries(FILTERS).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <span>{shown.length} shown</span>
      </div>
      <div className="scroll"><table>
        <thead><tr><th>Name</th><th>Student ID</th><th>QR code</th><th>Lunch</th><th>Scanned by</th><th>Coupon</th></tr></thead>
        <tbody>
          {shown.map((r) => {
            const action = { path: `/api/events/${eventId}/students/${r.id}` }
            return (
              <tr key={r.id}>
                <td>{r.name}</td><td>{r.student_id}</td>
                <td>{r.revoked ? 'Cancelled' : r.issued_at ? 'Issued' : 'Not yet'}</td>
                <td>{r.redeemed_at ? <strong>{r.redeemed_at}</strong> : 'Not yet'}</td>
                <td>{r.redeemed_by}</td>
                <td className="buttons">
                  {r.token && <button type="button" onClick={() => saveCoupon(r.token!, r.name, eventName)}>Download QR</button>}
                  {(r.redeemed_at || r.revoked) && (
                    <ActionButton {...action} data={{ action: 'restore' }}
                      confirm={`Make ${r.name}'s QR code work again? The same code can then be scanned once more.${r.redeemed_at ? ' Their lunch will show as not collected.' : ''}`}>Make QR work again</ActionButton>
                  )}
                  {!r.redeemed_at && <ActionButton {...action} data={{ action: 'remove' }} confirm={`Remove ${r.name} from this event's list?`}>Remove</ActionButton>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table></div>
    </>
  )
}
