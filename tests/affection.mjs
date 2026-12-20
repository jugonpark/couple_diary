import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { dolls } from '../src/characters/affection.ts'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { port: 4342, host: '127.0.0.1', strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const errors = []
try {
  const order = ['rabbit', 'cat', 'raccoon', 'bear']
  for (const first of order)
    for (const second of ['cat', 'rabbit', 'bear', 'raccoon']) {
      const pair = [first, second]
      const sorted = [...pair].sort((a, b) => dolls.indexOf(a) - dolls.indexOf(b)).join('-')
      const classic = sorted === 'bear-raccoon'
      const p = await browser.newPage({ viewport: { width: 1200, height: 800 } })
      p.setDefaultTimeout(15000)
      p.on('pageerror', (e) => errors.push(e.message))
      await p.addInitScript((ids) => localStorage.setItem('our-trip-cast-v1', JSON.stringify(ids)), pair)
      await p.goto(server.resolvedUrls.local[0] + '#travel')
      await p.waitForSelector('[data-renderer=paper]')
      const click = (name) => p.getByRole('button', { name, exact: true }).click()
      for (const k of ['여행 안내', '낮', '닫기']) await click(k)
      for (const [name, key, expected] of [
        ['손잡기', 'hold', [first + '-hand', second + '-hand']],
        ['포옹하기', 'hug', [sorted, sorted]],
        ['볼 뽀뽀', 'kiss', [first + '-peck', second + '-blush']],
      ]) {
        await click('교감하기')
        await click(name)
        await p.waitForFunction(
          (names) =>
            names.every((n, i) =>
              document.querySelectorAll('.characters button')[i]?.dataset.frame?.endsWith(n),
            ),
          key==='hold' ? pair.map(id=>id+'-stroll-side') : classic ? [key + '2.webp', key + '2.webp'] : expected,
        )
        await p.waitForTimeout(key === 'hug' ? 580 : 990)
        const [a, b] = await p.locator('.characters button').evaluateAll((nodes) =>
          nodes.map((n) => {
            const r = n.getBoundingClientRect()
            return { x: r.x + r.width / 2, y: r.bottom, h: r.height }
          }),
        )
        assert.ok(Math.abs(a.y - b.y) < 2 && Math.abs(a.h - b.h) < 3, JSON.stringify({ pair, key, a, b }))
        assert.ok(Math.abs(a.x - b.x) < a.h, JSON.stringify({ pair, key, a, b }))
        if (!classic) assert.ok(a.x < b.x, 'partners keep their places during ' + key)
        await p.screenshot({
          path: '.artifacts/' + pair.join('-') + '-' + key + '.png',
          clip: { x: (a.x + b.x) / 2 - 170, y: a.y - 185, width: 340, height: 235 },
        })
      }
      console.log(first, second, 'hold, hug, kiss passed')
      await p.close()
    }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
