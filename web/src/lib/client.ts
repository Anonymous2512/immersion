/** Calls this app's API from the browser. Throws an Error whose message can be shown as it is. */
export async function call<T = unknown>(path: string, data?: unknown, method = 'POST'): Promise<T> {
  const form = data instanceof FormData
  let response: Response
  try {
    response = await fetch(path, {
      method,
      headers: form || data === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: form ? data : data === undefined ? undefined : JSON.stringify(data),
    })
  } catch {
    throw new Error('No connection. Check your internet and try again.')
  }
  const result = await response.json().catch(() => null)
  if (!response.ok) throw Object.assign(new Error(result?.error ?? 'Something went wrong. Please try again.'), { status: response.status })
  return result
}
