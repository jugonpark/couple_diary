import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { newHome } from '../src/home/home.ts'
import { wardrobe, itemById } from '../src/shop/wardrobe.ts'
import { initial, key } from '../src/game.ts'
import assert from 'node:assert/strict'
process.env.DIARY_TEST = '1'
const server = await preview({ preview: { host: '127.0.0.1', port: 4394 } })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const errors = []
try {
  const p = await b.newPage({ viewport: { width: 1220, height: 800 }, deviceScaleFactor: 2 })
  p.on('pageerror', (e) => errors.push(e.message))
  const url = server.resolvedUrls.local[0]
  await p.clock.setFixedTime(new Date(2026, 4, 16, 12))
  const hats = process.env.STRAW ? ['straw', 'beret'] : ['beret', 'beanie']
  const flags = hats.map((k) => itemById(k).flag)
  const game = { ...initial(Date.now()), wardrobe: wardrobe(flags[0] | flags[1], flags) }
  for (const [i, pair] of [
    ['bear', 'raccoon'],
    ['rabbit', 'cat'],
  ].entries()) {
    for (const [act, x] of [
      ['windowSeat', 415],
      ['table', 415],
      ['bed', 555],
    ]) {
      const house = { ...newHome(), activities: [act, act], meal: 'gambas' }
      await p.goto(new URL('/characters/straw.svg', url).href)
      await p.evaluate(
        ({ key, game, pair, house }) => {
          localStorage.setItem(key, JSON.stringify(game))
          localStorage.setItem('our-trip-cast-v1', JSON.stringify(pair))
          localStorage.setItem('our-trip-notes', JSON.stringify({ entries: [], house }))
        },
        { key, game, pair, house },
      )
      await p.goto(url)
      await p.waitForSelector('.house-tabs button[data-motion]', { state: 'attached', timeout: 16000 })
      await p.waitForFunction(
        (expected) => {
          const buttons = Array.from(document.querySelectorAll('.house-tabs button'))
          return (
            buttons.length === 2 &&
            buttons.every((button, index) => button.dataset.hat === expected[index] && button.dataset.frame)
          )
        },
        hats,
        { timeout: 20000 },
      )
      const pose =
        act === 'windowSeat'
          ? 'sofa'
          : act === 'table'
            ? i
              ? 'cozy.png'
              : 'dining.png'
            : i
              ? 'pillow'
              : 'bedtime'
      await p.waitForFunction(
        (pose) =>
          Array.from(document.querySelectorAll('.house-tabs button')).every((button) =>
            button.dataset.frame?.includes(pose),
          ),
        pose,
      )
      await p.waitForTimeout(750)
      const frames = await p
        .locator('.house-tabs button')
        .evaluateAll((ns) => ns.map((n) => [n.dataset.frame, n.dataset.hat]))
      assert.deepEqual(
        frames.map((f) => f[1]),
        hats,
      )
      assert.ok(
        frames.every((f) => f[0]?.includes(pose)),
        JSON.stringify(frames),
      )
      console.log(pair, act, hats)
      await p.screenshot({
        path: '.artifacts/mobile/doll-' + (process.env.LOOK || '') + i + act + '.png',
        clip: { x: x - 116, y: act === 'table' ? 370 : 273, width: 232, height: 160 },
      })
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
  server.httpServer.close()
}
