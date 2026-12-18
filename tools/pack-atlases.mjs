// Extract the 4 × 4 transparent sprite grids into the same runtime format as pack-motions.
import { chromium } from 'playwright-core'
import { readFile, writeFile, mkdir } from 'node:fs/promises'

const frames = [
  'idle',
  'walk0',
  'walk1',
  'run0',
  'run1',
  'jump',
  'read',
  'sit',
  'sleep',
  'stretch',
  'wave',
  'heart',
  'dance',
  'clap',
  'gift',
  'reach',
]
await mkdir('public/characters/motion', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage()
  for (const id of ['rabbit', 'cat']) {
    const raw = await readFile('tools/atlases/' + id + '.png')
    const tiles = await page.evaluate(
      async ({ src, cutoff }) => {
        const sheet = new Image()
        sheet.src = 'data:image/png;base64,' + src
        await sheet.decode()
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        const x = [0, 314, 627, 940, sheet.width],
          y = [0, 315, 627, 937, sheet.height]
        return Array.from({ length: 16 }, (_, i) => {
          const row = i >> 2,
            col = i % 4
          const w = (canvas.width = x[col + 1] - x[col]),
            h = (canvas.height = y[row + 1] - y[row])
          ctx.drawImage(sheet, -x[col], -y[row])
          // Bake the material's alpha cutoff into the atlas export for matching HTML and WebGL silhouettes.
          const pixels = ctx.getImageData(0, 0, w, h)
          let minX = w,
            maxX = 0,
            minY = h,
            maxY = 0
          for (let j = 3; j < pixels.data.length; j += 4) {
            const alpha = pixels.data[j]
            pixels.data[j] = (alpha - cutoff) * 5
            if (pixels.data[j] > 128) {
              const u = (j >> 2) % w,
                v = Math.floor((j >> 2) / w)
              minX = Math.min(minX, u)
              maxX = Math.max(maxX, u)
              minY = Math.min(minY, v)
              maxY = Math.max(maxY, v)
            }
          }
          ctx.putImageData(pixels, 0, 0)
          return {
            bounds: [minX, minY, maxX, maxY],
            data: canvas.toDataURL(i === 0 ? 'image/png' : 'image/webp', 0.96).split(',')[1],
          }
        })
      },
      { src: raw.toString('base64'), cutoff: id === 'cat' ? 138 : 92 },
    )
    for (const [i, { bounds, data }] of tiles.entries()) {
      console.log(id, frames[i], bounds)
      const file = i === 0 ? id + '.png' : 'motion/' + id + '-' + frames[i] + '.webp'
      await writeFile('public/characters/' + file, Buffer.from(data, 'base64'))
    }
  }
} finally {
  await browser.close()
}
