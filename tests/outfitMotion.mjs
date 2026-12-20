import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { wardrobe, itemById } from '../src/shop/wardrobe.ts'
import { initial, key } from '../src/game.ts'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4297, strictPort: true } })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await browser.newPage({ viewport: { width: 1360, height: 850 } })
  p.setDefaultTimeout(18000)
  const errors = []
  p.on('pageerror', (err) => errors.push(err.message))
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  const mask = (...items) => items.reduce((m, id) => m | itemById(id).flag, 0)
  for (const [first, second, hat, other] of [
    ['bear', 'raccoon', 'beret', 'beanie'],
    ['rabbit', 'cat', 'straw', 'daisy'],
  ]) {
    const a = mask(hat, 'round', 'bow', 'tulip')
    const b = mask(other, 'hearts', 'check', 'coffee')
    const game = { ...initial(Date.now()), wardrobe: wardrobe(a | b, [a, b]) }
    await p.goto(server.resolvedUrls.local[0] + '#travel')
    await p.waitForSelector('[data-renderer=paper]')
    await p.evaluate(
      ([key, game, cast]) => {
        localStorage.setItem(key, JSON.stringify(game))
        localStorage.setItem('our-trip-cast-v1', JSON.stringify(cast))
      },
      [key, game, [first, second]],
    )
    await p.reload()
    for (const name of ['여행 안내', '낮', '닫기', '메뉴', '확대', '확대', '메뉴 닫기']) await click(name)
    await p.waitForSelector('[data-hat=' + other + '][data-gear~=coffee]')
    await p.waitForSelector('[data-hat=' + hat + '][data-gear~=tulip]')
    await p.evaluate(
      ([hat, other]) => {
        window.lost = []
        const check = () => {
          document.querySelectorAll('.characters button').forEach(({ dataset: d }, i) => {
            const rear = d.frame?.endsWith('-stroll-back')
            const glasses = i ? 'hearts' : 'round'
            const expected = [
              i ? other : hat,
              i ? 'check' : 'bow',
              i ? 'coffee' : 'tulip',
            ]
            const visible = d.gear.split(' ')
            if (visible.includes(glasses) === rear || expected.some((id) => !visible.includes(id) && d.resting !== id))
              window.lost.push(d.frame)
          })
          requestAnimationFrame(check)
        }
        check()
      },
      [hat, other],
    )
    const shot = async (name) => {
      await p.screenshot({
        path: '.artifacts/fit-' + first + '-' + name + '.png',
        clip: { x: 430, y: 206, width: 650, height: 410 },
      })
      console.log(first, name)
    }
    await shot('idle')
    for (const [label, frame] of [
      ['산책하기', first + '-walk0'],
      ['달리기', first + '-run1'],
      ['같이 춤추기', first + '-dance'],
      ['포옹하기', first === 'bear' ? 'hug2' : 'embrace.png#rabbit-cat'],
      ['낮잠 자기', second + '-sleep'],
    ]) {
      await click('교감하기')
      await click(label)
      await p.waitForSelector('[data-frame$="' + frame + (frame.includes('#') ? '' : '.webp') + '"]')
      await shot(frame)
    }
    assert.equal(await p.locator('[data-resting=tulip],[data-resting=coffee]').count(), 2)
    await click('오늘의 루틴')
    await click('시작')
    await p.waitForSelector('[data-frame$="' + first + '-read.webp"]')
    await shot('read')
    await click('일시정지')
    await click('루틴 접기')
    await p.waitForSelector('[data-gear~=coffee]')
    assert.deepEqual(await p.evaluate(() => window.lost), [])
  }
  assert.deepEqual(errors, [])
  console.log('Passed')
} finally {
  await browser.close()
  server.httpServer.close()
}
