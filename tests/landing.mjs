import { chromium } from 'playwright-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
process.env.DIARY_TEST = '1'
await mkdir('.artifacts', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 4307, strictPort: true } })
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage()
  p.setDefaultTimeout(18000)
  await p.goto(server.resolvedUrls.local[0] + '?tools#travel')
  await p.waitForSelector('[data-renderer=paper]')
  const issues = []
  p.on('pageerror', (e) => issues.push(e.message))
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
    [360, 680],
    [768, 800],
    [1280, 800],
    [1024, 700],
    [320, 700],
  ]) {
    await p.setViewportSize({ width, height })
    await p.evaluate(() => window.scrollTo(0, 0))
    const inspect = async (state) => {
      await p.waitForTimeout(270)
      const report = await p.evaluate(() => {
        const panel = document.querySelector('dialog[open],:popover-open,.camp-menu-panel,.tests-panel')
        const controls = [...(panel || document).querySelectorAll('button,input')].filter(
          (e) =>
            !e.closest('.characters,.camp-world-hints') &&
            e.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
        )
        const bad = []
        for (const [i, a] of controls.entries())
          for (const b of controls.slice(i + 1)) {
            const r = a.getBoundingClientRect(),
              q = b.getBoundingClientRect()
            if (
              Math.min(r.right, q.right) - Math.max(r.left, q.left) > 2 &&
              Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 2
            )
              bad.push('overlap ' + (a.innerText || a.className) + ' / ' + (b.innerText || b.className))
          }
        for (const e of controls) {
          const r = e.getBoundingClientRect(),
            x = r.x + r.width / 2,
            y = r.y + r.height / 2
          const key = e.getAttribute('aria-label') || e.innerText || e.className
          if (r.left < -0.5 || r.right > innerWidth + 0.5) bad.push(key + ' outside')
          if (y >= innerHeight || y < 0 || e.disabled) continue
          const t = document.elementFromPoint(x, y)
          if (!e.contains(t) && !e.closest('.items') && (!panel || y < panel.getBoundingClientRect().bottom))
            bad.push(key + ' covered by ' + t?.closest('button,div')?.className)
        }
        return bad
      })
      if (report.length) issues.push([width, state, report])
      if ([390, 768, 1280].includes(width))
        await p.screenshot({ path: '.artifacts/landing' + width + state + '.png' })
    }
    await inspect('')
    const mobile=width<=760
    const tap = async(selector) => {
      if(mobile){
       if(selector==='.more-key')return click('전체 메뉴')
       if(selector==='.diary-launch')return click('내 다이어리')
       if(selector==='.moment-launch')await p.keyboard.press('Escape')
       const routes={'.moment-launch':'교감 동작','.routine-key':'오늘의 루틴','.pair-key':'커플 공간','.location':'풍경 설정'}
       if(routes[selector]){await click('전체 메뉴');return click(routes[selector])}
      }
      return p.locator(selector).click()
    }
    const click = (name) => p.getByRole('button', { name, exact: true }).click()
    assert.equal(await p.locator('#routine:visible').count(), 0)
    await tap('.routine-key')
    await inspect('routine')
    await tap('.more-key')
    await p.waitForSelector('#routine', { state: 'hidden' })
    await inspect('more')
    await tap('.zoom button:last-child')
    await tap('.zoom button:nth-child(2)')
    await tap('.tests-toggle')
    await inspect('tools')
    await tap('.camp-menu-trigger')
    await p.waitForSelector('.camp-menu-panel')
    await p.waitForSelector('.tests-panel', { state: 'hidden' })
    await inspect('food')
    await tap('.moment-launch')
    await p.waitForSelector('#moments:popover-open')
    await p.waitForSelector('#trip-menu', { state: 'hidden' })
    await inspect('moments')
    await p.keyboard.press('Escape')
    await tap('.more-key')
    await click('직접 이동')
    if(mobile)await click('이동 방향과 주변 행동 선택')
    await p.waitForSelector('.near-actions')
    await inspect('move')
    await tap('.drive button:nth-of-type(2)')
    if(mobile)await click('이동 방향과 주변 행동 선택')
    await inspect('switch')
    await tap('.drive button:last-child')
    if (width === 390 || width === 1280) {
      for (const selector of ['.house-launch', '.diary-launch', '.photo-key', '.location', '.pair-key']) {
        if (['.house-launch', '.photo-key'].includes(selector)) await tap('.more-key')
        await tap(selector)
        await p.waitForSelector('dialog[open]')
        await inspect(selector.slice(1))
        await p.keyboard.press('Escape')
        await p.waitForSelector('dialog[open]', { state: 'hidden' })
      }
      await tap('.location')
      await click('계절 가을')
      await click('날씨 비')
      await click('닫기')
      await p.waitForSelector('main[data-season=가을][data-weather=비]')
      await inspect('rain')
      await tap('.more-key')
      await tap('.plaza-key')
      await p.waitForSelector('[data-near=festival]',{state:'attached'})
      if(mobile)await click('이동 방향과 주변 행동 선택')
      await p.waitForTimeout(700)
      await inspect('plaza')
      await tap('[data-near=festival]')
      await p.waitForSelector('[data-action=dance]')
      await p.reload()
      await p.waitForSelector('[data-renderer=paper]')
    }
    console.log(width, 'checked')
  }
  await p.setViewportSize({ width: 1280, height: 800 })
  for (const [index, season, weather, action] of [
    [1, '여름', '흐림', 'wave'],
    [2, '겨울', '눈', 'kiss'],
    [0, '봄', '맑음', 'dance'],
  ]) {
    await p.locator('.more-key').click()
    await p.locator('.tests-toggle').click()
    await p.locator('.tests-stages button').nth(index).click()
    await p.keyboard.press('Escape')
    await p.waitForSelector('main.stage' + index)
    await p.locator('.location').click()
    for (const name of ['계절 ' + season, '날씨 ' + weather, '낮', '닫기'])
      await p.getByRole('button', { name, exact: true }).click()
    await p.waitForSelector('main[data-season=' + season + '][data-weather=' + weather + ']')
    await p.waitForTimeout(900)
    await p.screenshot({ path: '.artifacts/season-' + index + '.png' })
    await p.locator('.more-key').click()
    await p.locator('.plaza-key').click()
    await p.waitForSelector('[data-near=festival]')
    await p.locator('[data-near=festival]').click()
    await p.waitForSelector('[data-action=' + action + ']')
    console.log(season, weather, action)
    await p.reload()
    await p.waitForSelector('[data-renderer=paper]')
  }
  assert.deepEqual(issues, [])
} finally {
  await b.close()
  await server.close()
}
