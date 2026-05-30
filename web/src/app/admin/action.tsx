'use client'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent, type ReactNode } from 'react'
import { call } from '@/lib/client'

type FormProps = { path: string; method?: string; submit: string; done?: string; onDone?: (result: any, form: HTMLFormElement) => void; children: ReactNode }

/** Sends its named fields to the API as JSON, then refreshes the page's data. */
export function ActionForm({ path, method, submit, done, onDone, children }: FormProps) {
  const router = useRouter()
  const [state, setState] = useState<{ busy?: boolean; error?: string; done?: boolean }>({})
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    setState({ busy: true })
    try {
      const result = await call(path, Object.fromEntries(new FormData(form)), method)
      setState({ done: true })
      if (onDone) onDone(result, form)
      else {
        if (method !== 'PATCH') form.reset()
        router.refresh()
      }
    } catch (e) {
      setState({ error: (e as Error).message })
    }
  }
  return (
    <form className="fields" onSubmit={send}>
      {children}
      <button className="primary" disabled={state.busy}>{submit}</button>
      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.done && done && <p role="status">{done}</p>}
    </form>
  )
}

type ButtonProps = { path: string; method?: string; data?: unknown; confirm?: string; className?: string; goTo?: string; children: ReactNode }

export function ActionButton({ path, method, data, confirm, className, goTo, children }: ButtonProps) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  async function run() {
    if (confirm && !window.confirm(confirm)) return
    setBusy(true)
    try {
      await call(path, data, method)
      if (goTo) router.push(goTo)
      router.refresh()
    } catch (e) {
      window.alert((e as Error).message)
    }
    setBusy(false)
  }
  return <button type="button" className={className} disabled={busy} onClick={run}>{children}</button>
}
