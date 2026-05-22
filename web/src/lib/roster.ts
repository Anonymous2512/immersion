import ExcelJS from 'exceljs'
import type { Admin } from './auth'
import { audit, dobKey } from './coupons'
import { transaction } from './db'
import { HttpError } from './http'
import { nameTokens, parseDob } from './identity'

type Student = { studentId: string; name: string; dob: string }
export type Problem = { sheet: string; row: number; reason: 'duplicate' | 'name' | 'dob' | 'id'; detail: string }
export type ImportSummary = {
  saved: boolean
  sheets: { name: string; students: number; skipped: boolean }[]
  valid: number; added: number; updated: number; unchanged: number; keptFromBefore: number
  duplicates: number; missingNames: number; invalidDobs: number; missingIds: number
  problems: Problem[]
  preview: { studentId: string; name: string; change: 'new' | 'updated' | 'unchanged' }[]
}

const COLUMNS: Record<string, keyof Student> = { studentid: 'studentId', verifiedstudentname: 'name', dateofbirth: 'dob' }

function plain(value: ExcelJS.CellValue): unknown {
  if (!value || typeof value !== 'object' || value instanceof Date) return value
  if ('result' in value) return value.result
  if ('richText' in value) return value.richText.map((part) => part.text).join('')
  if ('text' in value) return plain(value.text as ExcelJS.CellValue)
  return undefined
}
const asText = (value: unknown) => (typeof value === 'string' || typeof value === 'number' ? String(value).replace(/\s+/g, ' ').trim() : '')

/** The same person, whatever the order or case of their names. */
const personKey = (name: string, dob: string) => `${nameTokens(name).sort().join(' ')}|${dob}`

/** Reads every worksheet that has the three columns. No other column is kept. */
async function parseRoster(file: ArrayBuffer) {
  const workbook = new ExcelJS.Workbook()
  try {
    await workbook.xlsx.load(file)
  } catch {
    throw new HttpError(400, 'This file could not be read. Save it as an Excel workbook (.xlsx) and upload it again.')
  }
  const students = new Map<string, Student>()
  const firstSeen = new Map<string, string>()
  const problems: Problem[] = []
  const sheets: ImportSummary['sheets'] = []

  for (const sheet of workbook.worksheets) {
    let columns: Partial<Record<keyof Student, number>> = {}
    let headerRow = 0
    for (let n = 1; n <= Math.min(sheet.rowCount, 10) && !headerRow; n++) {
      columns = {}
      sheet.getRow(n).eachCell((cell, index) => {
        const field = COLUMNS[asText(plain(cell.value)).toLowerCase().replace(/[^a-z]/g, '')]
        if (field) columns[field] ??= index
      })
      if (columns.studentId && columns.name && columns.dob) headerRow = n
    }
    if (!headerRow) {
      sheets.push({ name: sheet.name, students: 0, skipped: true })
      continue
    }
    const before = students.size
    sheet.eachRow((row, number) => {
      if (number <= headerRow) return
      const studentId = asText(plain(row.getCell(columns.studentId!).value)).toUpperCase()
      const name = asText(plain(row.getCell(columns.name!).value))
      const rawDob = plain(row.getCell(columns.dob!).value)
      const hasDob = rawDob instanceof Date || asText(rawDob) !== ''
      if (!studentId && !name && !hasDob) return
      const problem = (reason: Problem['reason'], detail: string) => { problems.push({ sheet: sheet.name, row: number, reason, detail }) }

      if (!studentId) return problem('id', `${name || 'Unnamed student'} has no Student ID`)
      if (!name) return problem('name', `${studentId} has no name`)
      const dob = parseDob(rawDob, workbook.properties.date1904)
      if (!dob) return problem('dob', `${name} has ${hasDob ? 'an unreadable' : 'no'} date of birth`)
      if (students.has(studentId)) return problem('duplicate', `${studentId} is already listed in ${firstSeen.get(studentId)}`)
      const person = personKey(name, dob)
      if (firstSeen.has(person)) return problem('duplicate', `${name} is already listed in ${firstSeen.get(person)}, with another Student ID`)
      students.set(studentId, { studentId, name, dob })
      for (const key of [studentId, person]) firstSeen.set(key, `${sheet.name}, row ${number}`)
    })
    sheets.push({ name: sheet.name, students: students.size - before, skipped: false })
  }
  if (sheets.every((sheet) => sheet.skipped)) {
    throw new HttpError(400, 'No worksheet has the columns "Student ID", "Verified Student Name" and "date of birth".')
  }
  return { students: [...students.values()], problems, sheets }
}

/**
 * Compares a workbook with the event's roster and, when `save` is set, applies it. Someone already on the
 * list, by Student ID or by name and date of birth, is never added again. Nobody is removed, so coupons and
 * redemptions survive every upload.
 */
export async function importRoster(eventId: string, file: ArrayBuffer, save: boolean, admin: Admin): Promise<ImportSummary> {
  const { students, problems, sheets } = await parseRoster(file)
  const problemCount = (reason: Problem['reason']) => problems.filter((p) => p.reason === reason).length

  return transaction(async (q) => {
    await q.query('select 1 from events where id = $1 for update', [eventId])
    const { rows } = await q.query('select student_id, name, dob_hmac from participants where event_id = $1 and dob_hmac is not null', [eventId])
    const existing = new Map(rows.map((row) => [row.student_id as string, row]))
    // Someone whose Student ID was corrected in the workbook is found by name and date of birth instead.
    const inFile = new Set(students.map((student) => student.studentId))
    const people = new Map(rows.filter((row) => !inFile.has(row.student_id)).map((row) => [personKey(row.name, row.dob_hmac), row]))
    const entries = students.map((student) => {
      const hmac = dobKey(eventId, student.dob)
      const old = existing.get(student.studentId) ?? people.get(personKey(student.name, hmac))
      const change = !old ? 'new' as const : old.student_id === student.studentId && old.name === student.name && old.dob_hmac === hmac ? 'unchanged' as const : 'updated' as const
      return { studentId: student.studentId, name: student.name, hmac, change, oldId: old?.student_id as string | undefined }
    })
    const changeCount = (kind: string) => entries.filter((entry) => entry.change === kind).length
    if (save) {
      const moved = entries.filter((entry) => entry.oldId && entry.oldId !== entry.studentId)
      await q.query(
        `update participants p set student_id = m.new_id, updated_at = now() from unnest($2::text[], $3::text[]) m(old_id, new_id)
         where p.event_id = $1 and p.student_id = m.old_id`, [eventId, moved.map((e) => e.oldId), moved.map((e) => e.studentId)])
      await q.query(
        `insert into participants (event_id, student_id, name, dob_hmac)
         select $1, * from unnest($2::text[], $3::text[], $4::text[])
         on conflict (event_id, student_id) do update set name = excluded.name, dob_hmac = excluded.dob_hmac, updated_at = now()
         where (participants.name, participants.dob_hmac) is distinct from (excluded.name, excluded.dob_hmac)`,
        [eventId, entries.map((e) => e.studentId), entries.map((e) => e.name), entries.map((e) => e.hmac)])
      await audit(q, eventId, admin, 'import', `${changeCount('new')} added, ${changeCount('updated')} updated`)
    }
    return {
      saved: save, sheets, problems, valid: entries.length,
      added: changeCount('new'), updated: changeCount('updated'), unchanged: changeCount('unchanged'),
      keptFromBefore: rows.length - changeCount('updated') - changeCount('unchanged'),
      duplicates: problemCount('duplicate'), missingNames: problemCount('name'), invalidDobs: problemCount('dob'), missingIds: problemCount('id'),
      preview: entries.map(({ studentId, name, change }) => ({ studentId, name, change })),
    }
  })
}
