import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import ExcelJS from 'exceljs'
import pg from 'pg'
import { hashPassword } from '../src/lib/password.ts'

const BASE = process.env.BASE_URL
const WORKBOOK = process.env.ROSTER_FILE ?? '../PGDACS Student Data_Sem1-2026.xlsx'
const sql = new pg.Pool({ connectionString: process.env.DATABASE_URL })
let cookie, mobile

async function api(path, { data, method, auth = { cookie }, headers } = {}) {
  const form = data instanceof FormData
  const response = await fetch(BASE + path, {
    method: method ?? (data ? 'POST' : 'GET'),
    headers: { ...auth, ...headers, ...(data && !form ? { 'Content-Type': 'application/json' } : {}) },
    body: form ? data : data && JSON.stringify(data),
  })
  const type = response.headers.get('content-type') ?? ''
  return { status: response.status, headers: response.headers, body: type.includes('json') ? await response.json() : await response.arrayBuffer() }
}

async function makeEvent(name, fields = {}) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  const { body, status } = await api('/api/events', { data: { name, date: today, start: '00:00', end: '23:59', ...fields } })
  assert.equal(status, 200, JSON.stringify(body))
  return body.event
}
const upload = (id, bytes, save, name = 'students.xlsx') => {
  const data = new FormData()
  data.set('file', new File([bytes], name))
  return api(`/api/events/${id}/import${save ? '?save=1' : ''}`, { data })
}
async function workbook(...sheets) {
  const book = new ExcelJS.Workbook()
  sheets.forEach((rows, i) => book.addWorksheet(`S${i + 1}`).addRows(rows))
  return book.xlsx.writeBuffer()
}
const HEAD = ['Aadhaar Number', 'Student ID', 'Verified Student Name', 'date of birth']
const claim = (slug, data, ip = '10.0.0.1') => api(`/api/coupon/${slug}`, { data, auth: {}, headers: { 'x-forwarded-for': ip } })
const scan = (id, token, scanId = randomUUID(), auth = mobile) => api(`/api/events/${id}/redeem`, { data: { token, scanId }, auth })

async function eventWithStudents(name, fields) {
  const event = await makeEvent(name, fields)
  const saved = await upload(event.id, await workbook([HEAD,
    ['111122223333', 'T001', 'RAVI KUMAR', 33852], ['111122223334', 'T002', 'MEERA NAIR', '28#12#1984'], ['111122223335', 'T003', 'ANIL DAS', '01#01#1990'],
  ]), true)
  assert.equal(saved.body.added, 3)
  return event
}

before(async () => {
  const login = { email: 'ADMIN@test.local', password: process.env.ADMIN_PASSWORD }
  const web = await api('/api/auth/login', { data: login, auth: {} })
  assert.equal(web.status, 200)
  cookie = web.headers.get('set-cookie').split(';')[0]
  mobile = { authorization: `Bearer ${(await api('/api/auth/login', { data: { ...login, client: 'mobile' }, auth: {} })).body.token}` }
})
after(() => sql.end())

test('1. supplied workbook: 24 students from both sheets, serial and # dates', { skip: !existsSync(WORKBOOK) && 'workbook not present' }, async () => {
  const bytes = await readFile(WORKBOOK)
  const event = await makeEvent('Workbook check')
  const preview = (await upload(event.id, bytes, false)).body
  assert.deepEqual(preview.sheets.map((s) => [s.name, s.students]), [['Sheet1', 19], ['Incremental 1', 5]])
  assert.deepEqual([preview.valid, preview.added, preview.problems.length, preview.saved], [24, 24, 0, false])
  assert.equal((await api(`/api/events/${event.id}`)).body.event.total, 0, 'preview must not save')
  assert.equal((await upload(event.id, bytes, true)).body.added, 24)
  assert.equal((await api(`/api/events/${event.id}`)).body.event.total, 24)

  // Every real student can get their own coupon with their name and date of birth as DD/MM/YYYY.
  const book = new ExcelJS.Workbook()
  await book.xlsx.load(bytes)
  const tokens = new Set()
  const formats = { serial: 0, text: 0 }
  for (const sheet of book.worksheets) {
    const headers = sheet.getRow(1).values
    const column = (name) => headers.indexOf(name)
    for (let n = 2; n <= sheet.rowCount; n++) {
      const name = sheet.getRow(n).getCell(column('Verified Student Name')).value
      const raw = sheet.getRow(n).getCell(column('date of birth')).value
      if (!name) continue
      formats[typeof raw === 'string' ? 'text' : 'serial']++
      const date = raw instanceof Date ? raw : typeof raw === 'number' ? new Date(Date.UTC(1899, 11, 30 + raw)) : null
      const dob = date ? date.toISOString().slice(0, 10).split('-').reverse().join('/') : raw.replaceAll('#', '/')
      const coupon = await claim(event.slug, { name: name.toLowerCase(), dob })
      assert.equal(coupon.body.status, 'ready', `row ${n} of ${sheet.name}`)
      assert.ok(coupon.body.name === name.replace(/\s+/g, ' ').trim(), `row ${n} of ${sheet.name} matched someone else`)
      tokens.add(coupon.body.token)
    }
  }
  assert.equal(tokens.size, 24)
  assert.deepEqual(formats, { serial: 21, text: 3 })
})

test('1b. import reports duplicates, missing and malformed rows, and ignores blank ones', async () => {
  const event = await makeEvent('Messy')
  const { body } = await upload(event.id, await workbook(
    [['Report title'], HEAD, ['1', 'A1', 'GOOD ONE', 33852], [], ['', '', '', ''], ['1', 'a1', 'SAME ID', 33852], ['1', '', 'NO ID', 33852], ['1', 'A3', '', 33852], ['1', 'A4', 'BAD DOB', '99#99#1990'], ['1', 'A5', 'NO DOB', null]],
    [['Notes'], ['nothing here']],
  ), true)
  assert.deepEqual([body.valid, body.duplicates, body.missingIds, body.missingNames, body.invalidDobs], [1, 1, 1, 1, 2])
  assert.equal(body.sheets[1].skipped, true)
  assert.equal((await upload(event.id, 'not a workbook', false)).status, 400)
  assert.equal((await upload(event.id, 'x', false, 'list.pdf')).status, 400)
  assert.equal((await upload(event.id, await workbook([['Name', 'Phone'], ['x', 'y']]), false)).status, 400)
})

test('1c. uploading an updated roster keeps coupons and redemptions', async () => {
  const event = await eventWithStudents('Reupload')
  const { token } = (await claim(event.slug, { name: 'Ravi Kumar', dob: '05/09/1992' })).body
  assert.equal((await scan(event.id, token)).body.result, 'SUCCESS')
  const again = (await upload(event.id, await workbook([HEAD, ['1', 'T001', 'RAVI KUMAR S', 33852], ['1', 'T009', 'NEW PERSON', 33852]]), true)).body
  assert.deepEqual([again.added, again.updated, again.keptFromBefore], [1, 1, 2])
  const stats = (await api(`/api/events/${event.id}`)).body.event
  assert.deepEqual([stats.total, stats.issued, stats.redeemed], [4, 1, 1])
  assert.equal((await scan(event.id, token)).body.result, 'ALREADY_USED')
})

test('1d. nobody is listed twice, even when their Student ID changes', async () => {
  const event = await eventWithStudents('No duplicates')
  const { token } = (await claim(event.slug, { name: 'Ravi Kumar', dob: '05/09/1992' })).body
  const same = [['1', 'T001', 'RAVI KUMAR', 33852], ['1', 'T002', 'MEERA NAIR', '28#12#1984'], ['1', 'T003', 'ANIL DAS', '01#01#1990']]
  const total = async () => (await api(`/api/events/${event.id}`)).body.event.total

  const repeat = (await upload(event.id, await workbook([HEAD, ...same]), true)).body
  assert.deepEqual([repeat.added, repeat.updated, repeat.unchanged, await total()], [0, 0, 3, 3])
  const more = (await upload(event.id, await workbook([HEAD, ...same, ['1', 'T004', 'NEW PERSON', 33852]]), true)).body
  assert.deepEqual([more.added, more.unchanged, await total()], [1, 3, 4])

  const newId = (await upload(event.id, await workbook([HEAD, ['1', 'X001', 'Kumar  Ravi', 33852]]), true)).body
  assert.deepEqual([newId.added, newId.updated, newId.keptFromBefore, await total()], [0, 1, 3, 4])
  assert.equal((await claim(event.slug, { name: 'Ravi Kumar', dob: '05/09/1992' })).body.token, token, 'the same QR code still belongs to them')

  const twice = (await upload(event.id, await workbook([HEAD, ['1', 'Z1', 'TWO ROWS', 33852], ['1', 'Z2', 'Two Rows', 33852]]), true)).body
  assert.deepEqual([twice.added, twice.duplicates, await total()], [1, 1, 5])
})

test('2. a student gets one coupon, kept across visits, with nothing personal in the QR', async () => {
  const event = await eventWithStudents('Claim')
  const first = (await claim(event.slug, { name: 'ravi kumar', dob: '05/09/1992' })).body
  assert.equal(first.name, 'RAVI KUMAR')
  assert.match(first.token, /^[0-9A-F]{32}$/)
  const visits = await Promise.all(Array.from({ length: 8 }, () => claim(event.slug, { name: 'Ravi', dob: '05091992' })))
  assert.deepEqual([...new Set(visits.map((v) => v.body.token))], [first.token])
  assert.deepEqual((await claim(event.slug, { token: first.token })).body, first)
  const other = (await claim(event.slug, { name: 'Meera Nair', dob: '28/12/1984' })).body
  assert.notEqual(other.token, first.token)
  const stored = JSON.stringify((await sql.query('select * from participants')).rows)
  assert.ok(!/1992-09-05|33852|1111222/.test(stored), 'no readable date of birth or Aadhaar number is stored')
})

test('3. wrong details are refused, and repeated guessing is stopped', async () => {
  const event = await eventWithStudents('Wrong details')
  const wrong = await claim(event.slug, { name: 'Ravi Kumar', dob: '06/09/1992' })
  assert.equal(wrong.status, 404)
  assert.equal(wrong.body.token, undefined)
  assert.equal((await claim(event.slug, { name: 'Meera Nair', dob: '05/09/1992' })).status, 404)
  assert.equal((await claim(event.slug, { name: 'Ravi Kumar', dob: 'soon' })).status, 400)
  const statuses = []
  for (let day = 10; day < 22; day++) statuses.push((await claim(event.slug, { name: 'Ravi Kumar', dob: `${day}/09/1992` }, '10.9.9.9')).status)
  assert.deepEqual([statuses[9], statuses[10]], [404, 429])
  assert.equal((await claim(event.slug, { name: 'Anil Das', dob: '01/01/1990' }, '10.9.9.9')).status, 200, 'classmates on the same Wi-Fi still get theirs')
  assert.equal((await sql.query("select count(*)::int n from coupons c join participants p on p.id = c.participant_id where p.event_id = $1", [event.id])).rows[0].n, 1)
})

test('4. a coupon redeems once; the student sees it as used', async () => {
  const event = await eventWithStudents('Single use')
  const { token } = (await claim(event.slug, { name: 'Ravi Kumar', dob: '05/09/1992' })).body
  const scanId = randomUUID()
  const ok = (await scan(event.id, token, scanId)).body
  assert.deepEqual([ok.result, ok.student.name], ['SUCCESS', 'RAVI KUMAR'])
  assert.equal((await scan(event.id, token, scanId)).body.result, 'SUCCESS', 'resending the same scan after a lost reply')
  const second = (await scan(event.id, token)).body
  assert.deepEqual([second.result, second.redeemedBy], ['ALREADY_USED', 'Test Admin'])
  assert.equal((await claim(event.slug, { name: 'Ravi Kumar', dob: '05/09/1992' })).body.status, 'redeemed')
  assert.equal((await claim(event.slug, { token })).body.status, 'redeemed')
  assert.equal((await sql.query('select count(*)::int n from redemptions where event_id = $1', [event.id])).rows[0].n, 1)
})

test('4b. invalid, other-event, revoked, inactive, early and expired coupons', async () => {
  const event = await eventWithStudents('States')
  const other = await eventWithStudents('States')
  assert.notEqual(event.slug, other.slug)
  const { token } = (await claim(event.slug, { name: 'Ravi Kumar', dob: '05/09/1992' })).body
  assert.equal((await scan(event.id, 'https://example.com')).body.result, 'INVALID')
  assert.equal((await scan(other.id, token)).body.result, 'INVALID')

  const { rows } = await sql.query("select id from participants where event_id = $1 and student_id = 'T001'", [event.id])
  const student = `/api/events/${event.id}/students/${rows[0].id}`
  await api(student, { data: { action: 'revoke' } })
  assert.equal((await scan(event.id, token)).body.result, 'REVOKED')
  assert.equal((await claim(event.slug, { name: 'Ravi Kumar', dob: '05/09/1992' })).body.status, 'revoked')
  await api(student, { data: { action: 'restore' } })

  const edit = (data) => api(`/api/events/${event.id}`, { method: 'PATCH', data })
  await edit({ active: false })
  assert.equal((await scan(event.id, token)).body.result, 'EVENT_INACTIVE')
  await edit({ active: true })
  await edit({ name: 'States', date: '2020-01-01', start: '09:00', end: '10:00' })
  assert.equal((await scan(event.id, token)).body.result, 'EXPIRED')
  await edit({ name: 'States', date: '2090-01-01', start: '09:00', end: '10:00' })
  assert.equal((await scan(event.id, token)).body.result, 'EVENT_INACTIVE')
  await edit({ name: 'States', date: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }), start: '00:00', end: '23:59' })
  assert.equal((await scan(event.id, token)).body.result, 'SUCCESS')
  assert.equal((await api(student, { data: { action: 'remove' } })).status, 409, 'someone who has eaten stays on the list')
})

test('4c. an organiser can make the same QR code work again', async () => {
  const event = await eventWithStudents('Restore')
  const { token } = (await claim(event.slug, { name: 'Ravi Kumar', dob: '05/09/1992' })).body
  const { rows } = await sql.query("select id from participants where event_id = $1 and student_id = 'T001'", [event.id])
  const change = (action, auth) => api(`/api/events/${event.id}/students/${rows[0].id}`, { data: { action }, auth })
  assert.equal((await change('restore')).status, 409, 'nothing to restore while it still works')

  assert.equal((await scan(event.id, token)).body.result, 'SUCCESS')
  assert.equal((await change('restore', {})).status, 401)
  assert.equal((await change('restore')).status, 200)
  assert.equal((await api(`/api/events/${event.id}`)).body.event.redeemed, 0)
  assert.deepEqual((await claim(event.slug, { token })).body, { name: 'RAVI KUMAR', token, status: 'ready' })
  const results = (await Promise.all(Array.from({ length: 10 }, () => scan(event.id, token)))).map((r) => r.body.result)
  assert.deepEqual(results.sort(), [...Array(9).fill('ALREADY_USED'), 'SUCCESS'], 'and it is single-use again')

  await change('restore')
  await change('revoke')
  assert.equal((await scan(event.id, token)).body.result, 'REVOKED')
  await change('restore')
  assert.equal((await scan(event.id, token)).body.result, 'SUCCESS', 'a cancelled code comes back too')
})

test('4d. extra QR codes need only a name', async () => {
  const event = await eventWithStudents('Extras')
  const add = (name, auth) => api(`/api/events/${event.id}/students`, { data: { name }, auth })
  assert.equal((await add('Camera person', {})).status, 401)
  assert.equal((await add('  ')).status, 400)
  const extra = (await add('Camera person')).body
  assert.match(extra.token, /^[0-9A-F]{32}$/)
  const both = await Promise.all([add('Driver'), add('Driver')])
  assert.deepEqual(both.map((r) => r.status), [200, 200])
  const done = (await scan(event.id, extra.token)).body
  assert.deepEqual([done.result, done.student.name], ['SUCCESS', 'Camera person'])
  assert.equal((await scan(event.id, extra.token)).body.result, 'ALREADY_USED')
  const again = (await upload(event.id, await workbook([HEAD, ['1', 'T001', 'RAVI KUMAR', 33852]]), true)).body
  assert.equal(again.keptFromBefore, 2, 'extras are not reported as missing students')
  assert.equal((await api(`/api/events/${event.id}`)).body.event.total, 6)
  assert.match(new TextDecoder().decode((await api(`/api/events/${event.id}/export?format=csv`)).body), /"EXTRA-1","Camera person","Yes","Yes"/)
})

test('5. simultaneous scans of one coupon: exactly one succeeds', async () => {
  const event = await eventWithStudents('Race')
  for (const [name, dob] of [['Ravi Kumar', '05/09/1992'], ['Meera Nair', '28/12/1984'], ['Anil Das', '01/01/1990']]) {
    const { token } = (await claim(event.slug, { name, dob })).body
    const results = (await Promise.all(Array.from({ length: 20 }, () => scan(event.id, token)))).map((r) => r.body.result)
    assert.equal(results.filter((r) => r === 'SUCCESS').length, 1)
    assert.equal(results.filter((r) => r === 'ALREADY_USED').length, 19)
  }
  assert.equal((await api(`/api/events/${event.id}`)).body.event.redeemed, 3)
})

test('6. admin work: link, statistics, history, exports, delete', async () => {
  const event = await eventWithStudents('Café & Lunch 2026')
  assert.equal(event.slug.includes('lunch-2026'), true)
  assert.equal((await api(`/immersion/${event.slug}`, { auth: {} })).status, 200)
  const { token } = (await claim(event.slug, { name: 'Ravi Kumar', dob: '05/09/1992' })).body
  await scan(event.id, token)
  const stats = (await api(`/api/events/${event.id}`, { auth: mobile })).body.event
  assert.deepEqual([stats.total, stats.issued, stats.redeemed], [3, 1, 1])
  const { history } = (await api(`/api/events/${event.id}/history`, { auth: mobile })).body
  assert.deepEqual([history[0].result, history[0].student_id, history[0].admin_name], ['SUCCESS', 'T001', 'Test Admin'])

  const csv = new TextDecoder().decode((await api(`/api/events/${event.id}/export?format=csv`)).body)
  assert.equal(csv.trim().split('\r\n').length, 4)
  assert.match(csv, /"T001","RAVI KUMAR","Yes","Yes",".+","Test Admin"/)
  assert.ok(!/1992|birth/i.test(csv))
  const book = new ExcelJS.Workbook()
  await book.xlsx.load((await api(`/api/events/${event.id}/export?format=xlsx&only=pending`)).body)
  assert.deepEqual(book.worksheets[0].getColumn(1).values.slice(1), ['Student ID', 'T003', 'T002'])
  for (const page of ['/admin', `/admin/events/${event.id}`, '/admin/team']) assert.equal((await api(page)).status, 200, page)

  assert.equal((await api(`/api/events/${event.id}`, { method: 'DELETE' })).status, 200)
  const left = await sql.query('select (select count(*) from participants where event_id = $1) + (select count(*) from audit_logs where event_id = $1) + (select count(*) from redemptions where event_id = $1) n', [event.id])
  assert.equal(Number(left.rows[0].n), 0)
})

test('6b. renaming an event changes its student link, and the old link stops working', async () => {
  const event = await eventWithStudents('First name')
  const { token } = (await claim('first-name', { name: 'Ravi Kumar', dob: '05/09/1992' })).body
  const rename = async (name) => (await api(`/api/events/${event.id}`, { method: 'PATCH', data: { name, date: event.event_date, start: '00:00', end: '23:59' } })).body.event.slug
  assert.equal(await rename('Second name'), 'second-name')
  assert.equal((await api('/immersion/first-name', { auth: {} })).status, 404, 'the old link no longer opens')
  assert.equal((await claim('first-name', { token })).status, 404, 'and no coupon can be fetched through it')
  assert.equal((await api('/immersion/second-name', { auth: {} })).status, 200)
  assert.equal((await claim('second-name', { token })).body.status, 'ready', 'the same coupon still works on the new link')
  assert.equal(await rename('Second name'), 'second-name', 'saving without a new name keeps the link')
  assert.equal((await makeEvent('First name')).slug, 'first-name', 'the freed name is available to a new event')
})

test('7b. a hidden master admin signs in but never shows in the dashboard', async () => {
  const email = `master-${randomUUID()}@ptc.local`
  const password = randomUUID()
  const label = `Hidden ${randomUUID()}`
  const hiddenId = (await sql.query(
    "insert into admin_users (email, name, password_hash, role, hidden) values ($1, $2, $3, 'admin', true) returning id",
    [email, label, await hashPassword(password)])).rows[0].id

  // It can sign in on the web and the app, and do full admin work.
  const web = await api('/api/auth/login', { data: { email, password }, auth: {} })
  assert.equal(web.status, 200)
  const session = web.headers.get('set-cookie').split(';')[0]
  assert.equal((await api('/api/events', { auth: { cookie: session } })).status, 200)
  assert.equal((await api('/api/auth/login', { data: { email, password, client: 'mobile' }, auth: {} })).status, 200)

  // It is absent from the Team page, and the user API cannot touch it even with its id.
  const team = new TextDecoder().decode((await api('/admin/team')).body)
  assert.ok(!team.includes(email) && !team.includes(label), 'hidden from the Team list')
  assert.equal((await api(`/api/users/${hiddenId}`, { method: 'PATCH', data: { active: false } })).status, 404)
  assert.equal((await api(`/api/users/${hiddenId}`, { method: 'PATCH', data: { password: randomUUID() } })).status, 404)
  const dup = await api('/api/users', { data: { name: 'X', email, password: randomUUID(), role: 'scanner' } })
  assert.deepEqual([dup.status, dup.body.error], [409, 'Someone already uses this email'])
  assert.ok((await sql.query('select hidden from admin_users where id = $1', [hiddenId])).rows[0].hidden, 'still hidden')
})

test('7c. only the master account can remove team members', async () => {
  const event = await eventWithStudents('Removals')
  const victim = { name: 'Victim', email: `victim-${randomUUID()}@test.local`, password: randomUUID() }
  assert.equal((await api('/api/users', { data: { ...victim, role: 'admin' } })).status, 200)
  const victimId = (await sql.query('select id from admin_users where email = $1', [victim.email])).rows[0].id

  // the victim scans a coupon, so we can prove their history survives their removal
  const vtok = { authorization: `Bearer ${(await api('/api/auth/login', { data: { ...victim, client: 'mobile' }, auth: {} })).body.token}` }
  const { token: coupon } = (await claim(event.slug, { name: 'Ravi Kumar', dob: '05/09/1992' })).body
  assert.equal((await scan(event.id, coupon, randomUUID(), vtok)).body.result, 'SUCCESS')

  // a normal admin cannot remove anyone
  assert.equal((await api(`/api/users/${victimId}`, { method: 'DELETE' })).status, 403)

  // the master can
  const master = { email: `master-${randomUUID()}@ptc.local`, password: randomUUID() }
  const masterId = (await sql.query("insert into admin_users (email, name, password_hash, role, hidden) values ($1, 'Master', $2, 'admin', true) returning id", [master.email, await hashPassword(master.password)])).rows[0].id
  const asMaster = { cookie: (await api('/api/auth/login', { data: master, auth: {} })).headers.get('set-cookie').split(';')[0] }
  assert.equal((await api(`/api/users/${victimId}`, { method: 'DELETE', auth: asMaster })).status, 200)
  assert.equal((await sql.query('select 1 from admin_users where id = $1', [victimId])).rowCount, 0, 'the account is gone')
  assert.equal((await api('/api/auth/login', { data: victim, auth: {} })).status, 401, 'and can no longer sign in')

  const red = (await sql.query('select admin_id, admin_name from redemptions where event_id = $1', [event.id])).rows[0]
  assert.deepEqual([red.admin_id, red.admin_name], [null, 'Victim'], 'their past scan stays, with their name')

  // the master cannot remove itself or another hidden master through the API
  assert.equal((await api(`/api/users/${masterId}`, { method: 'DELETE', auth: asMaster })).status, 400)
})

test('7. access control', async () => {
  const event = await eventWithStudents('Access')
  // Asking for just the page, as if its layout were already on screen, must not get around the sign-in check.
  const tree = (...path) => path.reduceRight((child, segment) => [segment, { children: child }], ['__PAGE__', {}])
  for (const path of ['/admin', `/admin/events/${event.id}`, '/admin/team']) {
    const headers = { rsc: '1', 'next-router-state-tree': encodeURIComponent(JSON.stringify(tree('', 'admin', '(signed-in)', 'elsewhere'))) }
    const page = new TextDecoder().decode((await api(path, { auth: {}, headers })).body)
    assert.ok(!/RAVI KUMAR|Access<|"Access"|Test Admin/.test(page), `${path} leaks without signing in`)
  }
  for (const path of ['/api/events', `/api/events/${event.id}`, `/api/events/${event.id}/export`, `/api/events/${event.id}/history`]) assert.equal((await api(path, { auth: {} })).status, 401, path)
  assert.equal((await scan(event.id, 'x', randomUUID(), {})).status, 401)
  assert.equal((await api('/api/events', { data: { name: 'x' }, headers: { origin: 'https://evil.example' } })).status, 403)
  assert.equal((await api('/api/auth/login', { data: { email: 'admin@test.local', password: 'wrong' }, auth: {} })).status, 401)

  const person = { name: 'Counter', email: 'counter@test.local', password: randomUUID() }
  assert.equal((await api('/api/users', { data: { ...person, role: 'scanner' } })).status, 200)
  assert.equal((await api('/api/auth/login', { data: person, auth: {} })).status, 403)
  const { token } = (await api('/api/auth/login', { data: { ...person, client: 'mobile' }, auth: {} })).body
  const scanner = { authorization: `Bearer ${token}` }
  assert.equal((await api('/api/events', { auth: scanner })).status, 200)
  assert.equal((await api('/api/events', { auth: scanner, data: { name: 'x' } })).status, 403)
  assert.equal((await api(`/api/events/${event.id}/export`, { auth: scanner })).status, 403)
  const { rows } = await sql.query('select id from admin_users where email = $1', [person.email])
  await api(`/api/users/${rows[0].id}`, { method: 'PATCH', data: { active: false } })
  assert.equal((await api('/api/events', { auth: scanner })).status, 401, 'turning an account off signs it out')
})
