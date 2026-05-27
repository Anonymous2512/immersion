import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getEvent } from '@/lib/events'
import { BrandBar } from '../../brand'
import { CouponPage } from './coupon'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const event = await getEvent('slug', (await params).slug)
  return { title: event ? `Lunch coupon for ${event.name}` : 'Not found' }
}

export default async function Page({ params }: Props) {
  const event = await getEvent('slug', (await params).slug)
  if (!event) notFound()
  const date = new Date(`${event.event_date}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' })
  return <><BrandBar /><CouponPage slug={event.slug} eventName={event.name} date={date} /></>
}
