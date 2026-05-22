import ExcelJS from 'exceljs'
import { formatTime } from '@/lib/config'
import { listAttendees, mustGetEvent } from '@/lib/events'
import { route } from '@/lib/http'

const HEADERS = ['Student ID', 'Name', 'QR issued', 'Lunch redeemed', 'Redeemed at', 'Redeemed by']

// A cell starting with one of these would run as a formula when the CSV is opened in Excel.
const csvCell = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replaceAll('"', '""')}"`

/** ?format=xlsx|csv, and ?only=pending for the students who have not had lunch. */
export const GET = route<{ id: string }>('admin', async (req, { id }) => {
  const event = await mustGetEvent(id)
  const pending = req.nextUrl.searchParams.get('only') === 'pending'
  const rows = (await listAttendees(id)).filter((a) => !pending || !a.redeemed_at).map((a) => [
    a.student_id, a.name, a.issued_at ? 'Yes' : 'No', a.redeemed_at ? 'Yes' : 'No', formatTime(a.redeemed_at), a.redeemed_by ?? '',
  ])
  const filename = `${event.slug}-${pending ? 'not-redeemed' : 'attendance'}`
  const download = (data: BodyInit, type: string, extension: string) => new Response(data, {
    headers: { 'Content-Type': type, 'Content-Disposition': `attachment; filename="${filename}.${extension}"`, 'Cache-Control': 'no-store' },
  })
  if (req.nextUrl.searchParams.get('format') === 'csv') {
    return download(`﻿${[HEADERS, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`, 'text/csv; charset=utf-8', 'csv')
  }
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Attendance', { views: [{ state: 'frozen', ySplit: 1 }] })
  sheet.addRow(HEADERS).font = { bold: true }
  sheet.addRows(rows)
  sheet.columns.forEach((column, i) => { column.width = [16, 36, 11, 16, 24, 24][i] })
  sheet.autoFilter = { from: 'A1', to: 'F1' }
  return download(await workbook.xlsx.writeBuffer() as ArrayBuffer, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'xlsx')
})
