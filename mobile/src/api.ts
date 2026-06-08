import * as SecureStore from 'expo-secure-store'

export type Session = { server: string; token: string; name: string }
export type Event = {
  id: string; name: string; event_date: string; start_time: string; end_time: string; active: boolean
  phase: 'upcoming' | 'open' | 'ended'; total: number; issued: number; redeemed: number
}
export type ScanResult = 'SUCCESS' | 'ALREADY_USED' | 'INVALID' | 'EXPIRED' | 'REVOKED' | 'EVENT_INACTIVE'
export type Redemption = { result: ScanResult; student?: { id: string; name: string }; redeemedAt?: string; redeemedBy?: string; message?: string }
export type Scan = { id: string; admin_name: string; result: ScanResult; student_id: string | null; student_name: string | null; created_at: string }

/** `status` is 0 when no answer arrived, so the caller cannot know whether the request took effect. */
export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message) }
}

async function request<T>(server: string, path: string, token?: string, data?: unknown): Promise<T> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), 10_000)
  try {
    const response = await fetch(`${server}/api${path}`, {
      method: data ? 'POST' : 'GET',
      headers: { ...(data ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: data ? JSON.stringify(data) : undefined,
      signal: abort.signal,
      credentials: 'omit',
    })
    const body = await response.json()
    if (!response.ok) throw new ApiError(body.error ?? 'Something went wrong', response.status)
    return body
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError("Can't reach the server. Check the internet connection.", 0)
  } finally {
    clearTimeout(timer)
  }
}

const PRIVATE_HOST = /^http:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/

/** Passwords only travel over HTTPS, except to a server on the local network. */
export function cleanServer(input: string): string {
  let server = input.trim().replace(/\/+$/, '')
  if (!/^https?:\/\//i.test(server)) server = `https://${server}`
  server = server.replace(/^(https?:\/\/[^/]+).*$/i, (_, origin) => origin.toLowerCase())
  if (server.startsWith('http://') && !PRIVATE_HOST.test(server)) throw new ApiError('The server address must start with https://', 400)
  return server
}

export async function signIn(address: string, email: string, password: string): Promise<Session> {
  const server = cleanServer(address)
  const { token, admin } = await request<{ token: string; admin: { name: string } }>(server, '/auth/login', undefined, { email, password, client: 'mobile' })
  const session = { server, token, name: admin.name }
  await SecureStore.setItemAsync('session', JSON.stringify(session))
  await SecureStore.setItemAsync('server', server)
  return session
}

export async function savedSession(): Promise<Session | null> {
  try { return JSON.parse((await SecureStore.getItemAsync('session')) ?? 'null') } catch { return null }
}

export const savedServer = () => SecureStore.getItemAsync('server').catch(() => null)

export async function signOut(session: Session) {
  await SecureStore.deleteItemAsync('session')
  await request(session.server, '/auth/logout', session.token, {}).catch(() => {})
}

export const client = (session: Session) => ({
  events: async () => (await request<{ events: Event[] }>(session.server, '/events', session.token)).events,
  event: async (id: string) => (await request<{ event: Event }>(session.server, `/events/${id}`, session.token)).event,
  history: async (id: string) => (await request<{ history: Scan[] }>(session.server, `/events/${id}/history`, session.token)).history,
  redeem: (id: string, token: string, scanId: string) => request<Redemption>(session.server, `/events/${id}/redeem`, session.token, { token, scanId }),
})
export type Client = ReturnType<typeof client>
