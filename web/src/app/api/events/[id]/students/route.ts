import { addExtra } from '@/lib/coupons'
import { body, route, text } from '@/lib/http'

/** Adds someone who is not on the student list and returns their coupon for the organiser to send. */
export const POST = route<{ id: string }>('admin', async (req, { id }, admin) => addExtra(id, text((await body(req)).name, 'Name', 80), admin))
