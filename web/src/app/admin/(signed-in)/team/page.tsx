import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/auth'
import { db } from '@/lib/db'
import { ActionButton, ActionForm } from '../../action'

export const metadata: Metadata = { title: 'Team' }

export default async function Team() {
  const me = await requireAdmin()
  const { rows } = await db().query('select id, name, email, role, active from admin_users where not hidden order by active desc, name')
  return (
    <>
      <h1>Team</h1>
      {me.hidden && <p>Signed in as the master account. Only you can remove team members.</p>}
      <details className="panel">
        <summary>Add someone</summary>
        <ActionForm path="/api/users" submit="Add to team" done="Added">
          <label>Name<input name="name" required maxLength={80} /></label>
          <label>Email<input name="email" type="email" required /></label>
          <label>Password<input name="password" type="password" autoComplete="new-password" minLength={10} required /></label>
          <label>They can
            <select name="role"><option value="scanner">Scan coupons in the app</option><option value="admin">Scan and manage everything</option></select>
          </label>
        </ActionForm>
      </details>
      <div className="scroll"><table>
        <thead><tr><th>Name</th><th>Email</th><th>Access</th><th>Account</th></tr></thead>
        <tbody>
          {rows.map((user) => (
            <tr key={user.id}>
              <td>{user.name}</td><td>{user.email}</td>
              <td>{!user.active ? 'Turned off' : user.role === 'admin' ? 'Everything' : 'Scanning only'}</td>
              <td>
                {user.id !== me.id && <ActionButton path={`/api/users/${user.id}`} method="PATCH" data={{ active: !user.active }}>{user.active ? 'Turn off' : 'Turn on'}</ActionButton>}
<details>
                  <summary>Change password</summary>
                  <ActionForm path={`/api/users/${user.id}`} method="PATCH" submit="Save password" done="Saved">
                    <label>New password<input name="password" type="password" autoComplete="new-password" minLength={10} required /></label>
                  </ActionForm>
                </details>
                {me.hidden && <ActionButton className="danger" path={`/api/users/${user.id}`} method="DELETE"
                  confirm={`Remove ${user.name} (${user.email})? Their account and sign-in are deleted for good. Scans they already did stay in the records.`}>Remove</ActionButton>}
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </>
  )
}
