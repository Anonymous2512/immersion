'use client'
import { useRouter } from 'next/navigation'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'

/** Keeps the numbers current while lunch is being served. */
export function AutoRefresh() {
  const router = useRouter()
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) router.refresh() }, 10_000)
    return () => clearInterval(timer)
  }, [router])
  return null
}

export function ShareLink({ slug }: { slug: string }) {
  const [link, setLink] = useState('')
  const [qr, setQr] = useState('')
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    const url = `${window.location.origin}/immersion/${slug}`
    setLink(url)
    QRCode.toDataURL(url, { width: 1000, margin: 2 }).then(setQr)
  }, [slug])
  async function copy() {
    await navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <>
      <p>Send this link to students, or show the QR code on a screen. It opens the page where they get their coupon.</p>
      <p><a href={link} target="_blank">{link}</a></p>
      <p className="buttons">
        <button className="primary" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
        <a href={`https://wa.me/?text=${encodeURIComponent(`Get your lunch coupon here: ${link}`)}`} target="_blank" rel="noreferrer">Share on WhatsApp</a>
        <a href={qr || undefined} download={`${slug}-link.png`}>Download QR</a>
      </p>
      {qr && <img className="linkqr" src={qr} alt="QR code that opens the student page" />}
    </>
  )
}
