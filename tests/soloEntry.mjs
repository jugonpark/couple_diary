import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
process.env.DIARY_TEST = '1'
const server = await preview({preview:{host:'127.0.0.1',port:4469,strictPort:true}})
const browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try {
  for (const width of [390,1366]) {
    const page = await browser.newPage({viewport:{width,height:900}})
    await page.goto(server.resolvedUrls.local[0])
    const setup = page.getByRole('region',{name:'내 캐릭터와 닉네임을 정해 주세요',exact:true})
    await setup.waitFor({timeout:20000})
    await setup.locator('fieldset button').nth(1).click()
    await setup.getByRole('textbox',{name:'닉네임'}).fill('별여행')
    await setup.getByRole('button',{name:'내 집으로 시작'}).click()
    const home=page.getByRole('dialog',{name:'내 집',exact:true})
    await home.locator('.house-view').waitFor()
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('our-trip-cast-v1'))[0].nickname),'별여행')
    await page.reload()
    await home.locator('.house-view').waitFor()
    assert.equal(await setup.count(),0)
    await home.getByRole('button',{name:'메뉴',exact:true}).click()
    await page.getByRole('button',{name:'커플 집',exact:true}).click()
    await page.getByRole('textbox',{name:'초대 코드'}).waitFor()
    await page.close()
    console.log(width + ': setup, persisted nickname, personal home, couple invite menu passed')
  }
} finally {
  await browser.close()
  await server.close()
}
