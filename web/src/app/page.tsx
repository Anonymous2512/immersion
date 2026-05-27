import Link from 'next/link'
import { connection } from 'next/server'
import { ORG_NAME } from '@/lib/config'
import { BrandBar, CENTRE } from './brand'

export default async function Home() {
  await connection()
  return (
    <>
    <BrandBar />
    <main className="student">
      <header><p>{CENTRE}</p><h1>{ORG_NAME}</h1></header>
      <p>Open the link your organiser shared with you to get your coupon.</p>
      <p><Link href="/admin">Organiser sign in</Link></p>
    </main>
    </>
  )
}
