import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { newHome } from '../src/home/home.ts'
process.env.DIARY_TEST = '1'
const s = await preview({ preview: { port: 4397, host: '127.0.0.1' } })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const p = await b.newPage({ viewport: { width: 390, height: 844 } })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.setDefaultTimeout(13000)
const click = (name) => p.getByRole('button', { name, exact: true }).click()
const snap = async (name) => {
  await p.waitForTimeout(1600)
  await p.screenshot({ path: '.artifacts/mobile/gallery-' + name + '.png' })
}
try {
  await p.addInitScript(
    (h) =>
      localStorage.setItem(
        'our-trip-notes',
        JSON.stringify({
          entries: [],
          house: h,
          life: { museum: { seen: [1, 1, 1, 1, 1, 1], display: [0] } },
        }),
      ),
    { ...newHome(), marks: { '0-3': 1, '1-3': 1, '2-3': 1 }, rare: { '0-legend': 1, '2-3-rare': 1 } },
  )
  await p.goto(s.resolvedUrls.local[0])
  for (const name of ['내 다이어리', '둘만의 정원', '자연 박물관', '3D 박물관 입장']) await click(name)
  await snap('water')
  await click('대형 수족관 · 5종 보기')
  await p.locator('.gallery-hud section p').waitFor()
  await click('안내 접기')
  for (const [i, name] of ['나비 온실', '식물원'].entries()) {
    await click(name)
    await p.locator('.gallery-hud nav [aria-pressed=true]').filter({ hasText: name }).waitFor()
    await snap(i ? 'flora' : 'bugs')
  }
  const x = async () =>
    Number(
      (await p.locator('.characters button[data-position]').first().getAttribute('data-position')).split(
        ',',
      )[0],
    )
  await p.waitForTimeout(1000)
  const start = await x()
  await p.keyboard.down('ArrowLeft')
  await p.waitForTimeout(1000)
  await p.keyboard.up('ArrowLeft')
  const moved = await x()
  console.log({ start, moved })
  assert.ok(start - moved > 0.35 && start - moved < 4)
  await p.mouse.click(330, 480)
  await p.waitForTimeout(1700)
  assert.ok((await x()) > moved + 0.2)
  await click('기증실 · 0종')
  const give = p.locator('.donation article button')
  for (let i = 0; i < 6; i++) {
    await give.first().click()
    await p.getByText('함께 기증한 생물 ' + (i + 1) + '종').waitFor()
    if (i === 2) await snap('desk')
  }
  await click('기증실 닫기')
  for (const [label, id] of [
    ['희귀 수조', 'rare'],
    ['반딧불이 정원', 'night'],
  ]) {
    await click(label)
    await p.locator('.gallery-hud nav [aria-pressed=true]').filter({ hasText: label }).waitFor()
    await snap(id)
  }
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('our-trip-notes')))
  assert.equal(saved.life.museum.donations.length, 6)
  assert.equal(saved.entries.filter((e) => e.text.includes('기증')).length, 6)
  await click('정원')
  await p.locator('.museum-key').waitFor()
  await snap('back')
  assert.deepEqual(errors, [])
  console.log('all galleries and return passed')
} catch (e) {
  console.log(errors.slice(0, 4), (await p.locator('body').innerText()).slice(-300))
  await snap('error')
  throw e
} finally {
  await b.close()
  s.httpServer.close()
}
