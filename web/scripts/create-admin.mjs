// Creates an administrator, or resets the password of an existing one.
// Asks for the details, unless ADMIN_EMAIL, ADMIN_NAME and ADMIN_PASSWORD are set.
// With --hidden (or ADMIN_HIDDEN=1): a backup "master" admin, kept out of the Team list and user API.
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import pg from 'pg'
import { hashPassword } from '../src/lib/password.ts'

async function ask(question, hidden = false) {
  const output = new Writable({ write: (chunk, _, done) => { if (!hidden) process.stdout.write(chunk); done() } })
  if (hidden) process.stdout.write(question)
  const rl = createInterface({ input: process.stdin, output, terminal: true })
  const answer = await rl.question(question)
  rl.close()
  if (hidden) process.stdout.write('\n')
  return answer.trim()
}
function stop(message) {
  console.error(message)
  process.exit(1)
}

if (!process.env.DATABASE_URL) stop('DATABASE_URL is not set')
const automatic = process.env.ADMIN_PASSWORD !== undefined
const hidden = process.argv.includes('--hidden') || process.env.ADMIN_HIDDEN === '1'
const email = (process.env.ADMIN_EMAIL || (await ask('Your email: '))).trim().toLowerCase()
if (!/^\S+@\S+$/.test(email)) stop('That is not a valid email.')
const name = process.env.ADMIN_NAME || (automatic ? 'Administrator' : await ask('Your name: ')) || 'Administrator'
const password = process.env.ADMIN_PASSWORD || (await ask('Choose a password, at least 10 characters (hidden): ', true))
if (password.length < 10) stop('The password must be at least 10 characters.')
if (!automatic && (await ask('Type it again: ', true)) !== password) stop('The passwords do not match. Nothing was changed.')

const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
await client.connect()
const { rows } = await client.query(
  `insert into admin_users (email, name, password_hash, role, hidden) values ($1, $2, $3, 'admin', $4)
   on conflict (email) do update set password_hash = excluded.password_hash, role = 'admin', active = true,
     hidden = admin_users.hidden or excluded.hidden
   returning hidden`,
  [email, name, await hashPassword(password), hidden])
await client.query("delete from sessions using admin_users a where sessions.admin_id = a.id and a.email = $1", [email])
await client.end()
console.log(rows[0].hidden ? 'Hidden master administrator ready:' : 'Administrator ready:', email)
