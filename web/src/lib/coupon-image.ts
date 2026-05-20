import QRCode from 'qrcode'

/** Downloads a coupon as a picture with the person's and event's names under the QR code. */
export async function saveCoupon(token: string, name: string, eventName: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 1000
  canvas.height = 1240
  const g = canvas.getContext('2d')!
  const qr = new Image()
  qr.src = await QRCode.toDataURL(token, { width: 900, margin: 2, errorCorrectionLevel: 'M' })
  await qr.decode()
  g.fillStyle = '#fff'
  g.fillRect(0, 0, 1000, 1240)
  g.drawImage(qr, 50, 40)
  g.fillStyle = '#25215e'
  g.textAlign = 'center'
  const family = getComputedStyle(document.body).fontFamily
  g.font = `700 60px ${family}`
  g.fillText(name, 500, 1030, 920)
  g.font = `400 42px ${family}`
  g.fillText(eventName, 500, 1100, 920)
  g.fillText('BITS WILP lunch coupon. Works once.', 500, 1165, 920)
  const link = document.createElement('a')
  link.href = canvas.toDataURL('image/png')
  link.download = `lunch-coupon-${name.replace(/[^\p{L}\p{M}\d]+/gu, '-')}.png`
  link.click()
}
