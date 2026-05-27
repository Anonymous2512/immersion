'use client'
import QRCode from 'qrcode'
import { useEffect, useLayoutEffect, useState, type FormEvent } from 'react'
import { call } from '@/lib/client'
import { saveCoupon } from '@/lib/coupon-image'
import { CENTRE } from '../../brand'

type Coupon = { status: 'ready' | 'redeemed' | 'revoked'; name: string; token?: string }
type Props = { slug: string; eventName: string; date: string }

/** Keeps typed digits as DD/MM/YYYY, so the number keypad is all a student needs. */
function formatDob(value: string) {
  const iso = value.match(/^(\d{4})-(\d\d)-(\d\d)$/)
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`
  const digits = value.replace(/^(\d)\D$/, (_, d) => `0${d}/`).replace(/^(\d\d\D?)(\d)\D$/, (_, day, m) => `${day}0${m}/`).replace(/\D/g, '').slice(0, 8)
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/')
}

// Some in-app browsers block storage. The page then works, but asks for details again next time.
function store(key: string, coupon: Coupon | null) {
  try {
    if (coupon) localStorage.setItem(key, JSON.stringify(coupon))
    else localStorage.removeItem(key)
  } catch {}
}
function recall(key: string): Coupon | null {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') } catch { return null }
}

export function CouponPage({ slug, eventName, date }: Props) {
  const key = `coupon:${slug}`
  const [coupon, setCoupon] = useState<Coupon | null>(null)
  const [dob, setDob] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const show = (next: Coupon | null) => { setCoupon(next); store(key, next?.token ? next : null) }

  // The saved coupon appears at once, with or without a connection.
  useLayoutEffect(() => setCoupon(recall(key)), [key])

  const token = coupon?.token
  useEffect(() => {
    if (!token) return
    const refresh = async () => {
      if (document.hidden) return
      try {
        show(await call<Coupon>(`/api/coupon/${slug}`, { token }))
      } catch (e) {
        if ((e as { status?: number }).status === 404) show(null)
      }
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [token, slug])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = new FormData(event.currentTarget).get('name')
    setBusy(true)
    setError('')
    try {
      show(await call<Coupon>(`/api/coupon/${slug}`, { name, dob }))
      window.scrollTo(0, 0)
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  const header = <header><p>{CENTRE}</p><h1>{eventName}</h1><p>{date}</p></header>

  if (coupon) {
    return (
      <main className="student" data-status={coupon.status}>
        {header}
        <section className="ticket" aria-live="polite">
          <h2>{coupon.name}</h2>
          {coupon.status === 'ready' && <Qr token={coupon.token!} name={coupon.name} eventName={eventName} />}
          {coupon.status === 'redeemed' && <p className="verdict">Lunch collected<small>This coupon has been used.</small></p>}
          {coupon.status === 'revoked' && <p className="verdict">Coupon cancelled<small>Please speak to the organiser.</small></p>}
        </section>
        <button className="quiet" onClick={() => { show(null); setError(''); setDob('') }}>Not {coupon.name}?</button>
      </main>
    )
  }
  return (
    <main className="student">
      {header}
      <form onSubmit={submit}>
        <label>Your name<input name="name" autoComplete="name" autoCapitalize="words" enterKeyHint="next" required maxLength={120} /></label>
        <label>Date of birth
          <input name="dob" value={dob} onChange={(e) => setDob(formatDob(e.target.value))} inputMode="numeric" autoComplete="bday"
            placeholder="DD/MM/YYYY" pattern="\d\d/\d\d/\d{4}" title="Day, month and year, like 05/09/1999" required />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button disabled={busy}>{busy ? 'Getting your coupon…' : 'Get my lunch coupon'}</button>
      </form>
    </main>
  )
}

function Qr({ token, name, eventName }: { token: string; name: string; eventName: string }) {
  const [image, setImage] = useState('')
  useEffect(() => { QRCode.toDataURL(token, { width: 900, margin: 2, errorCorrectionLevel: 'M' }).then(setImage) }, [token])

  return (
    <>
      {image ? <img className="qr" src={image} alt="Your lunch coupon QR code" /> : <div className="qr" />}
      <p><strong>Show this QR code at the lunch counter.</strong><br />It works only once, so don't share it.</p>
      <button className="plain" onClick={() => saveCoupon(token, name, eventName)}>Save to phone</button>
    </>
  )
}
