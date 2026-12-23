import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'

process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4331, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const errors = []
try {
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } })
    page.setDefaultTimeout(10000)
    page.on('pageerror', (e) => errors.push(e.message))
    const menu = page.locator('#trip-menu')
    const tapMenu = async () => {
      await page.locator(width<=760?'[aria-label=전체\\ 메뉴]':'.more-key').click()
      await menu.waitFor()
    }
    const dialog = page.locator('dialog[open]').first()
    const button = (root, name) => root.getByRole('button', { name, exact: true })
    async function inspect(selector, state) {
      const bad = await page.locator(selector).evaluate((root) => {
        const controls = [...root.querySelectorAll('button,input')].filter((e) =>
          e.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
        )
        const issues = []
        const name = (e) => e.ariaLabel || e.innerText || e.className
        for (const [i, a] of controls.entries()) {
          const r = a.getBoundingClientRect()
          for (const b of controls.slice(i + 1)) {
            const q = b.getBoundingClientRect()
            if (
              Math.min(r.right, q.right) > Math.max(r.left, q.left) + 0.5 &&
              Math.min(r.bottom, q.bottom) > Math.max(r.top, q.top) + 0.5
            )
              issues.push(name(a) + ' / ' + name(b))
          }
        }
        return issues
      })
      if (bad.length) errors.push([width, state, bad])
    }
    await page.goto(server.resolvedUrls.local[0])
    await page.waitForSelector('.house-tabs [data-motion]',{state:'attached'})
    await inspect('dialog[open]', 'home')
    if(width<=760){
      await button(dialog,'집 앞으로 외출').click()
      await inspect('dialog[open]','yard')
      await button(dialog,'내 집으로').click()
    }else{
      await button(dialog, '외출').click()
      await page.waitForSelector('.life-map')
      await inspect('dialog[open]', 'map')
      await button(dialog, '외출').click()
    }
    await tapMenu()
    await inspect('#trip-menu', 'home-menu')
    await page.screenshot({ path: '.artifacts/home-menu-' + width + '.png' })
    await button(menu, '사진첩').click()
    await page.waitForSelector('dialog[aria-label="사진첩"][open]')
    await button(dialog, '닫기').first().click()
    await page.waitForSelector('dialog[aria-label="둘만의 집"][open]')
    await button(dialog,width<=760?'여행 떠나기':'닫기').first().click()
    if (width<=760) await button(page, '공원').click()
    await dialog.waitFor({ state: 'hidden' })
    await page.waitForSelector('.hud-shell')
    await inspect('.hud-shell', 'travel')
    for (const label of [
      '다이어리',
      '사진첩',
      '산책 수첩',
      '함께한 하루',
      '마음 성장일지',
      '우리 대화',
      '협동 요리',
      '벤치 사진',
      '꽃바구니',
      '캐릭터 바꾸기',
      '별빛 잡화점',
      '기념일 선물',
      '소포함',
      '풍경 설정',
      '우리 집 바로가기',
    ]) {
      await tapMenu()
      await inspect('#trip-menu', label)
      await button(menu, label).click()
      await dialog.waitFor()
      const title = await dialog.getAttribute('aria-label')
      const expected = { '우리 집 바로가기': '둘만의 집', '풍경 설정': '여행 안내' }[label] ?? label
      if (label === '협동 요리') await page.waitForSelector('dialog [class*=camp-]')
      else assert.equal(title, expected)
      if (title === '둘만의 집') await page.waitForSelector('.house-tabs',{state:'attached'})
      await button(dialog,width<=760&&title==='둘만의 집'?'여행 떠나기':'닫기').first().click()
      if (width<=760&&title==='둘만의 집') await button(page, '공원').click()
      await dialog.waitFor({ state: 'hidden' })
    }
    await tapMenu()
    await button(menu, '교감 동작').click()
    await page.waitForSelector('#moments:popover-open')
    await page.keyboard.press('Escape')
    await tapMenu()
    await button(menu, '정원').click()
    await page.waitForSelector('.garden-hud')
    await inspect('.garden-hud', 'garden')
    await button(page, '정원 나가기').click()
    await page.locator('.characters button').first().click()
    await page.waitForSelector('#care:popover-open')
    await page.keyboard.press('Escape')
    await page.close()
    console.log(width, '15 dialogs, moments, garden and character click', errors)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
