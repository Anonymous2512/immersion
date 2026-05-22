import { checkCoupon, claimCoupon } from '@/lib/coupons'
import { getEvent } from '@/lib/events'
import { body, clientIp, HttpError, limitFailures, route, text } from '@/lib/http'
import { nameTokens, parseDob } from '@/lib/identity'

/** Students send their name and date of birth once; afterwards their phone sends the token it holds. */
export const POST = route<{ slug: string }>('public', async (req, { slug }) => {
  const data = await body(req)
  const event = await getEvent('slug', slug)
  if (!event) throw new HttpError(404, 'This event no longer exists')

  if (data.token) {
    const coupon = await checkCoupon(event.id, text(data.token, 'Coupon'))
    if (!coupon) throw new HttpError(404, 'Coupon not found')
    return coupon
  }
  if (!event.active) throw new HttpError(403, 'Coupons are not available right now. Please ask the organiser.')
  if (event.phase === 'ended') throw new HttpError(403, 'This event has ended.')

  const name = text(data.name, 'Your name')
  const dob = parseDob(text(data.dob, 'Your date of birth'))
  if (!dob) throw new HttpError(400, 'Enter your date of birth as day, month, year. For example 05/09/1999.')
  const ip = clientIp(req)
  const forgive = await limitFailures([
    { key: ['coupon', event.id, ip, nameTokens(name).sort().join(' ')], max: 10 },
    { key: ['coupon', event.id, ip], max: 200 },
  ])
  const coupon = await claimCoupon(event.id, name, dob)
  if (!coupon) throw new HttpError(404, "We couldn't find you with those details. Check your name and date of birth, or ask the organiser.")
  await forgive()
  return coupon
})
