import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/anek-latin/wdth.css'
import './globals.css'
import { ORG_NAME } from '@/lib/config'

export const metadata: Metadata = { title: { default: ORG_NAME, template: `%s | ${ORG_NAME}` }, robots: { index: false, follow: false } }
export const viewport: Viewport = { width: 'device-width', initialScale: 1 }

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>
}
