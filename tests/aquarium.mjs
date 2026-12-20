import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { newHome, changeHome } from '../src/home/home.ts'
import { suggestSpot } from '../src/shop/interior.ts'
import assert from 'node:assert/strict'
process.env.DIARY_TEST = '1'
const s = await preview({ preview: { port: 4393, host: '127.0.0.1' } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
p.setDefaultTimeout(15000)
p.on('pageerror', (e) => console.log(e.message))
const click = (name) => p.getByRole('button', { name, exact: true }).click()
const snap = async (name) => p.screenshot({ path: '.artifacts/mobile/' + name + '.png' })
try {
  const home = changeHome(
    newHome(),
    { type: 'place', spot: suggestSpot('aquarium', 'living', newHome()), revision: 0 },
    0,
    0,
    ['aquarium'],
  ).home
  // Keep wandering characters away from the tank hit area during the tap.
  home.activities = ['bed', 'bed']
  home.marks = { '0-3': 1, '1-3': 1, '0-4': 1 }
  home.rare = { '1-3-rare': 1 }
  await p.addInitScript((h) => {
    if (!localStorage.getItem('our-trip-notes'))
      localStorage.setItem('our-trip-notes', JSON.stringify({ entries: [], house: h }))
  }, home)
  await p.goto(s.resolvedUrls.local[0])
  await p.waitForTimeout(2500)
  await snap('tank-start')

  await p.touchscreen.tap(214, 441)
  await p.waitForTimeout(1800)
  await snap('tank-use')
  await click('어항 관리')
  await p.getByRole('button', { name: '넣기' }).last().click()
  await p.getByText('헤엄치는 중', { exact: false }).waitFor()
  await p.waitForTimeout(600)
  await click('은어 이름 짓기')
  await p.getByLabel('물고기 이름').fill('반짝이')
  await p.locator('.tank-book form button').click()
  await p.locator('.tank-book').getByText('반짝이',{exact:false}).waitFor()
  await p.locator('.tank-edit summary').click()
  await click('수초')
  await click('가운데')
  await click('산호')
  await click('오른쪽')
  await click('진주조개')
  await snap('tank')
  await p.locator('.tank-book button[aria-label="닫기"]').click()
  await click('먹이 주기')
  await p.getByText('오늘 완료').waitFor()
  await snap('tank-fed')
  await p.reload()
  await p.waitForTimeout(1300)
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('our-trip-notes')).house)
  assert.deepEqual(saved.tank, ['1-3-rare'])
  assert.equal(saved.fish.meals, 1)
  assert.equal(saved.fishNames['1-3-rare'],'반짝이')
  assert.deepEqual(saved.decorTank,[1,2,3])
  await click('여행 떠나기')
  await click('한강')
  await p.waitForSelector('main.stage1')
  await click('산책 수첩')
  await click('생물 도감')
  await p.locator('.nature-book').getByText(/4\/33/).waitFor()
  await p.waitForTimeout(700)
  await snap('nature')
} catch (e) {
  await snap('tank-error')
  console.log((await p.locator('body').innerText()).slice(-400))
  throw e
} finally {
  await browser.close()
  s.httpServer.close()
}
