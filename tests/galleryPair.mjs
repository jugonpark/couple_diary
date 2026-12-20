import { beside, gardenStart } from '../src/garden/garden.ts'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
process.env.DIARY_TEST = '1'
const s = await preview({ preview: { port: 4396, host: '127.0.0.1' } })
const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
})
const url = s.resolvedUrls.local[0]
const pages = []
try {
  const api = await browser.newContext()
  const post = async (data) =>
    (await api.request.post(url + 'api/pair', { data, headers: { Origin: new URL(url).origin } })).json()
  const { token } = await post({ action: 'create', role: 0 })
  const { invite } = await post({ token, action: 'sync' })
  const b = await post({ action: 'join', code: invite })
  await post({ token, action: 'sync', gardening: true })
  for (let bed = 0; bed < 6; bed++) {
    await post({ token, action: 'gardenMove', point: beside(bed, ...gardenStart()) })
    await post({ token, action: 'gardenLife', change: { type: 'observe', bed } })
  }
  for (const t of [token, b.token]) {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } })
    pages.push(p)
    p.setDefaultTimeout(17000)
    p.on('pageerror', (e) => console.log(e.message))
    await p.addInitScript((key) => localStorage.setItem('our-trip-pair', key), t)
    await p.goto(url + '#travel')
    const click = (name) => p.getByRole('button', { name, exact: true }).click()
    await p.waitForTimeout(1900)
    for (const name of ['전체 메뉴', '다이어리', '둘만의 정원', '자연 박물관', '3D 박물관 입장'])
      await click(name)
  }
  const see = (i, text) => pages[i].locator('.gallery-top small').filter({ hasText: text }).waitFor()
  await Promise.all([see(0, '대형 수족관'), see(1, '대형 수족관')])
  await pages[1].getByRole('button', { name: '식물원', exact: true }).click()
  await see(0, '식물원')
  await see(1, '대형 수족관')
  for (const [i, p] of pages.entries()) {
    await p.getByRole('button', { name: '기증실 · ' + 3 * i + '종' }).click()
    for (let n = 1; n <= 3; n++) {
      await p.locator('.donation article button').first().click()
      await p.getByText('함께 기증한 생물 ' + (3 * i + n) + '종').waitFor()
    }
    await p.getByRole('button', { name: '기증실 닫기' }).click()
  }
  await pages[0].getByRole('button', { name: '반딧불이 정원', exact: true }).click()
  await see(1, '반딧불이 정원')
  await pages[1].getByRole('button', { name: '반딧불이 정원', exact: true }).click()
  await see(0, '반딧불이 정원')
  await pages[0].waitForTimeout(2200)
  await pages[0].screenshot({ path: '.artifacts/mobile/gallery-together.png' })
  await pages[1].getByRole('button', { name: '정원', exact: true }).click()
  await see(0, '기다리는 중')
  console.log('paired admission, independent walking, and departure passed')
} catch (e) {
  for (const [i, p] of pages.entries()) {
    console.log((await p.locator('body').innerText()).slice(-270))
    await p.screenshot({ path: '.artifacts/mobile/galleryPair' + i + '.png' })
  }
  console.log(e.message.slice(0, 360))
  process.exitCode = 1
} finally {
  await browser.close()
  s.httpServer.close()
}
