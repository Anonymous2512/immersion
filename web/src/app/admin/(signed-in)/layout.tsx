import Link from 'next/link'
import { requireAdmin } from '@/lib/auth'
import { CENTRE, Logo } from '../../brand'
import { ActionButton } from '../action'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin()
  return (
    <div className="admin">
      <nav>
        <Logo />
        <strong>{CENTRE}</strong>
        <Link href="/admin">Events</Link>
        <Link href="/admin/team">Team</Link>
        <span>{admin.name}</span>
        <ActionButton path="/api/auth/logout" goTo="/admin/login">Sign out</ActionButton>
      </nav>
      <main>{children}</main>
    </div>
  )
}
