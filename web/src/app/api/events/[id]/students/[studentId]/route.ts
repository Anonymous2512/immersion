import { changeCoupon, type CouponAction } from '@/lib/coupons'
import { body, HttpError, route } from '@/lib/http'

const ACTIONS: unknown[] = ['revoke', 'restore', 'remove'] satisfies CouponAction[]

export const POST = route<{ id: string; studentId: string }>('admin', async (req, { id, studentId }, admin) => {
  const { action } = await body(req)
  if (!ACTIONS.includes(action)) throw new HttpError(400, 'Unknown action')
  await changeCoupon(id, studentId, action as CouponAction, admin)
})
