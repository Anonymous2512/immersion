import { redeem } from '@/lib/coupons'
import { body, HttpError, route, text, UUID } from '@/lib/http'

export const POST = route<{ id: string }>('staff', async (req, { id }, admin) => {
  const data = await body(req)
  const scanId = text(data.scanId, 'Scan ID')
  if (!UUID.test(scanId)) throw new HttpError(400, 'Invalid scan ID')
  return redeem(id, text(data.token, 'Coupon', 5000), scanId, admin)
})
