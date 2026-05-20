import { createEvent, listEvents, mustGetEvent, readEventFields } from '@/lib/events'
import { body, route } from '@/lib/http'

export const GET = route('staff', async () => ({ events: await listEvents() }))

export const POST = route('admin', async (req) => ({ event: await mustGetEvent(await createEvent(readEventFields(await body(req)))) }))
