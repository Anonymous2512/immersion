import { listLog, mustGetEvent } from '@/lib/events'
import { route } from '@/lib/http'

export const GET = route<{ id: string }>('staff', async (_req, { id }) => {
  await mustGetEvent(id)
  return { history: await listLog(id, true, 200) }
})
