import { preview } from 'vite'
import { chromium } from 'playwright-core'
process.env.DIARY_TEST = '1'
const s = await preview({ preview: { port: 4395, host: '127.0.0.1' } })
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
  for (const t of [token, b.token]) {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } })
    pages.push(p)
    p.setDefaultTimeout(17000)
    p.on('pageerror', (e) => console.log(e.message))
    await p.addInitScript((key) => localStorage.setItem('our-trip-pair', key), t)
    await p.goto(url + '#travel')
    const click = (name) => p.getByRole('button', { name, exact: true }).click()
    await click('전체 메뉴')
    await click('함께 산책')
    await p.waitForTimeout(1300)
    await click('메뉴')
    await click('산책 수첩')
    await p.locator('.hunt-tabs button').last().click()
    await p.locator('.island-hunt button').filter({ hasText: '연못 낚시' }).first().click()
    await click('연못 낚시')
    await p.locator('.pier').waitFor()
    console.log('at pier', pages.length)
  }
  const button = (i, label) => pages[i].locator('.pier section button').filter({ hasText: label })
  await button(0, '전설 낚시 제안').click()
  await button(1, '함께 잡기').click()
  await Promise.all([0, 1].map((i) => button(i, '힘껏 당기기').click()))
  await Promise.all(
    pages.map((p) => p.locator('.pier section').filter({ hasText: '둘이 잡았어요' }).waitFor()),
  )
  await pages[0].screenshot({ path: '.artifacts/mobile/legend-win.png' })
  console.log('paired catch passed')
} catch (e) {
  for (const [i, p] of pages.entries()) {
    console.log((await p.locator('body').innerText()).slice(-270))
    await p.screenshot({ path: '.artifacts/mobile/duo' + i + '.png' })
  }
  console.log(e.message.slice(0, 360))
  process.exitCode = 1
} finally {
  await browser.close()
  s.httpServer.close()
}
