'use client'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { call } from '@/lib/client'
import type { ImportSummary } from '@/lib/roster'

export function RosterUpload({ eventId, hasStudents }: { eventId: string; hasStudents: boolean }) {
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [summary, setSummary] = useState<ImportSummary | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function send(chosen: File, save: boolean) {
    const form = new FormData()
    form.set('file', chosen)
    setBusy(true)
    setError('')
    try {
      setSummary(await call<ImportSummary>(`/api/events/${eventId}/import${save ? '?save=1' : ''}`, form))
      setFile(save ? null : chosen)
      if (save) router.refresh()
    } catch (e) {
      setError((e as Error).message)
      setSummary(null)
    }
    setBusy(false)
    if (input.current) input.current.value = ''
  }

  const changes = summary ? summary.added + summary.updated : 0
  const plan = summary && [summary.added && `${summary.added} to add`, summary.updated && `${summary.updated} to update`].filter(Boolean).join(', ')
  return (
    <>
      <p>Upload the Excel workbook. Only Student ID, name and date of birth are read, from every sheet.{hasStudents && ' Uploading again only adds people who are not on the list yet. Nobody is listed twice, and used coupons stay used.'}</p>
      <label className="file">
        {busy ? 'Reading…' : hasStudents ? 'Upload an updated workbook' : 'Choose Excel workbook'}
        <input ref={input} type="file" accept=".xlsx" disabled={busy} onChange={(e) => e.target.files?.[0] && send(e.target.files[0], false)} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      {summary && (
        <div className="summary" role="status">
          <h3>{summary.saved ? `Student list saved. ${summary.added} added, ${summary.updated} updated.` : changes ? `Students: ${plan}` : summary.valid ? 'Everyone in this file is already on the list' : 'No students found'}</h3>
          {!summary.saved && (
            <>
              <dl>
                <div><dt>New</dt><dd>{summary.added}</dd></div>
                <div><dt>Updated</dt><dd>{summary.updated}</dd></div>
                <div><dt>Already on the list</dt><dd>{summary.unchanged}</dd></div>
                <div><dt>Duplicates</dt><dd>{summary.duplicates}</dd></div>
                <div><dt>Missing name</dt><dd>{summary.missingNames}</dd></div>
                <div><dt>Invalid date of birth</dt><dd>{summary.invalidDobs}</dd></div>
                <div><dt>Missing Student ID</dt><dd>{summary.missingIds}</dd></div>
              </dl>
              <p>Sheets: {summary.sheets.map((s) => `${s.name} (${s.skipped ? 'skipped, no student columns' : s.students})`).join(', ')}.
                {summary.keptFromBefore > 0 && ` ${summary.keptFromBefore} students already on the list are not in this file and will stay.`}</p>
              {summary.problems.length > 0 && (
                <div className="error">These rows will be left out:
                  <ul>{summary.problems.map((p) => <li key={`${p.sheet}${p.row}`}>{p.sheet}, row {p.row}: {p.detail}</li>)}</ul>
                </div>
              )}
              {changes > 0 && <div className="scroll short"><table>
                <thead><tr><th>Student ID</th><th>Name</th><th>Change</th></tr></thead>
                <tbody>{summary.preview.filter((s) => s.change !== 'unchanged').map((s) => <tr key={s.studentId}><td>{s.studentId}</td><td>{s.name}</td><td>{s.change}</td></tr>)}</tbody>
              </table></div>}
              <p className="buttons">
                {changes > 0 && <button className="primary" disabled={busy} onClick={() => file && send(file, true)}>Save changes</button>}
                <button disabled={busy} onClick={() => { setSummary(null); setFile(null) }}>{changes ? 'Cancel' : 'Close'}</button>
              </p>
            </>
          )}
        </div>
      )}
    </>
  )
}
