import type { Metadata } from 'next'
import { connection } from 'next/server'
import { ORG_NAME } from '@/lib/config'
import { BrandBar, CENTRE } from '../../brand'
import { LoginForm } from './form'

export const metadata: Metadata = { title: 'Sign in' }

export default async function Login() {
  await connection()
  return <><BrandBar /><main className="login"><p>{CENTRE}</p><h1>{ORG_NAME}</h1><LoginForm /></main></>
}
