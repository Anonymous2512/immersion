type Values = { name: string; event_date: string; start_time: string; end_time: string }

export function EventFields({ values }: { values?: Values }) {
  return (
    <>
      <label className="wide">Event name<input name="name" defaultValue={values?.name} maxLength={120} placeholder="Automotive Cybersecurity 2026" required /></label>
      <label>Date<input name="date" type="date" defaultValue={values?.event_date} required /></label>
      <label>Coupons work from<input name="start" type="time" defaultValue={values?.start_time ?? '09:00'} required /></label>
      <label>Until<input name="end" type="time" defaultValue={values?.end_time ?? '18:00'} required /></label>
    </>
  )
}

const PHASES = { upcoming: 'Upcoming', open: 'Open now', ended: 'Ended' }
export function Phase({ event }: { event: { active: boolean; phase: keyof typeof PHASES } }) {
  return <span className="phase" data-phase={event.active ? event.phase : 'off'}>{event.active ? PHASES[event.phase] : 'Turned off'}</span>
}
