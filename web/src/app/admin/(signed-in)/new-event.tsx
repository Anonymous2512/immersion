'use client'
import { useRouter } from 'next/navigation'
import { ActionForm } from '../action'

export function NewEvent({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  return <ActionForm path="/api/events" submit="Create event" onDone={({ event }) => router.push(`/admin/events/${event.id}`)}>{children}</ActionForm>
}
