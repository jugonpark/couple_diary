import { preview } from 'vite'
import { chromium } from 'playwright-core'
process.env.DIARY_TEST = '1'
const s = await preview({ preview: { host: '127.0.0.1', port: 4391 } })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  p.on('pageerror', (e) => console.log('error', e.message))
  await p.goto(s.resolvedUrls.local[0])
  const click = (name) => p.getByRole('button', { name, exact: true }).click({ timeout: 15000 })
  await click('여행 떠나기')
  await click('한강')
  await p.waitForSelector('main.stage1')
  await p.waitForTimeout(1800)
  await click('산책 수첩')
  await p.locator('.hunt-tabs button').last().click()
  p.setDefaultTimeout(18000)
  try {
    for (const [i, name] of ['한강 낚시', '분홍 조개터', '하얀 조개터', '금빛 조개터', '반딧불 나루'].entries()) {
      console.log('walk', name)
      await p.locator('.island-hunt button').filter({ hasText: name }).first().click()
      await p.locator('.quest-key[aria-label="' + name + '"]').waitFor()
      await p.waitForTimeout(850)
      await p.screenshot({ path: '.artifacts/mobile/hunt' + i + '.png' })
      await p.locator('.quest-key').first().click()
      const button = p.locator('.island-hunt button[data-ready=true]').first()
      if (i === 0) {
        await button.click()
        await button.filter({ hasText: '낚아채기' }).waitFor()
        await p.screenshot({ path: '.artifacts/mobile/hunt-bite.png' })
      }
      await button.click()
      await p.locator('.hunt-note').filter({ hasText: '별 조각' }).waitFor()
      if (i === 0) {
        await p.locator('.pier > button').click()
        await p.locator('.pier > button').filter({ hasText: '낚아채기' }).waitFor()
        await p.screenshot({ path: '.artifacts/mobile/season-bite.png' })
        await p.locator('.pier > button').click()
        await p
          .locator('.pier')
          .getByText(/내 도감에 있어요/)
          .waitFor()
      }
      console.log('done', name)
    }
    await p.locator('.hunt-tabs').filter({ hasText: '5/5' }).waitFor()
    await p.screenshot({ path: '.artifacts/mobile/hunt-end.png' })
  } catch (e) {
    console.log((await p.locator('body').innerText()).slice(-500))
    throw e
  }
} finally {
  await b.close()
  s.httpServer.close()
}
