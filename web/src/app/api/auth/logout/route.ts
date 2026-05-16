import { NextResponse } from 'next/server'
import { COOKIE, endSession } from '@/lib/auth'
import { route } from '@/lib/http'

export const POST = route('public', async (req) => {
  await endSession(req)
  const response = NextResponse.json({ ok: true })
  response.cookies.delete(COOKIE)
  return response
})
