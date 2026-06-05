// Regenerates assets/: run from here after `npm install` in ../web (it borrows sharp from there).
import { createRequire } from 'node:module'
import { writeFile } from 'node:fs/promises'
const sharp = createRequire(new URL('../web/node_modules/next/package.json', import.meta.url))('sharp')

const seal = (width, background) => sharp('assets/seal.png').resize(width, width, { kernel: 'lanczos3', fit: 'contain', background: '#0000' }).toBuffer()
  .then((input) => sharp({ create: { width: 1024, height: 1024, channels: 4, background } }).composite([{ input }]).png())
await (await seal(860, '#ffffff')).toFile('assets/icon.png')
await (await seal(600, '#ffffff00')).toFile('assets/android-icon-foreground.png')

function wav(notes) {
  const rate = 22050
  const samples = notes.flatMap(([hz, ms]) => Array.from({ length: (rate * ms) / 1000 }, (_, i, n = (rate * ms) / 1000) =>
    hz ? Math.sin((2 * Math.PI * hz * i) / rate) * Math.min(1, i / 100, (n - i) / 400) * 26000 : 0))
  const data = Buffer.alloc(44 + samples.length * 2)
  data.write('RIFF', 0); data.writeUInt32LE(36 + samples.length * 2, 4); data.write('WAVEfmt ', 8); data.writeUInt32LE(16, 16)
  data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22); data.writeUInt32LE(rate, 24); data.writeUInt32LE(rate * 2, 28)
  data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(samples.length * 2, 40)
  samples.forEach((s, i) => data.writeInt16LE(Math.round(s), 44 + i * 2))
  return data
}
await writeFile('assets/accepted.wav', wav([[880, 90], [1320, 160]]))
await writeFile('assets/rejected.wav', wav([[220, 180], [0, 60], [220, 260]]))
