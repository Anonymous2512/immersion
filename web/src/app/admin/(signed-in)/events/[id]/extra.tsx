'use client'
import { useRouter } from 'next/navigation'
import { saveCoupon } from '@/lib/coupon-image'
import { ActionForm } from '../../../action'

/** Makes a coupon for someone who is not a student, such as a photographer, and downloads it. */
export function ExtraCoupon({ eventId, eventName }: { eventId: string; eventName: string }) {
  const router = useRouter()
  return (
    <>
      <p>For camera crew, staff or guests. Type a name, then send them the picture that downloads. It scans once, like any other coupon.</p>
      <ActionForm path={`/api/events/${eventId}/students`} submit="Create and download QR" done="QR code created and downloaded. You can download it again under Attendance."
        onDone={async ({ name, token }, form) => {
          form.reset()
          router.refresh()
          await saveCoupon(token, name, eventName)
        }}>
        <label>Name<input name="name" required maxLength={80} placeholder="Camera person" autoComplete="off" /></label>
      </ActionForm>
    </>
  )
}
