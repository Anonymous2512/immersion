import { mustGetEvent } from '@/lib/events'
import { HttpError, route } from '@/lib/http'
import { importRoster } from '@/lib/roster'

const MAX_BYTES = 4 * 1024 * 1024

/** Without ?save=1 this only reports what the workbook would change. The file itself is never stored. */
export const POST = route<{ id: string }>('admin', async (req, { id }, admin) => {
  await mustGetEvent(id)
  const file = (await req.formData().catch(() => null))?.get('file')
  if (!(file instanceof File)) throw new HttpError(400, 'Choose an Excel workbook to upload')
  if (!/\.xlsx$/i.test(file.name)) throw new HttpError(400, 'Upload an Excel workbook saved as .xlsx')
  if (file.size > MAX_BYTES) throw new HttpError(413, 'This workbook is larger than 4 MB')
  return importRoster(id, await file.arrayBuffer(), req.nextUrl.searchParams.get('save') === '1', admin)
})
