
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
process.env.DIARY_TEST='1'
const out=process.env.DIARY_PREVIEW_OUT || 'dist'
const shots=process.env.DIARY_REVIEW_SHOTS || '.artifacts/dot-ux-review'
await mkdir(shots,{recursive:true})
const browser = await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']})
const server=await preview({configLoader:'runner',build:{outDir:out},preview:{host:'127.0.0.1',port:4411,strictPort:true}})
const url=server.resolvedUrls.local[0]+'#travel'
const errors=[]
async function page(width,height,hour,reducedMotion='no-preference'){
  const p=await browser.newPage({viewport:{width,height},hasTouch:width<800,reducedMotion})
  p.setDefaultTimeout(18000)
  p.on('pageerror', e=>errors.push(e.message))
  p.on('console', m=>{if(m.text().includes('Shader Error')||m.text().includes('WebGL context lost'))errors.push(m.text())})
  if (hour != null) await p.clock.setFixedTime(new Date(2026,4,16,hour,0))
  await p.goto(url)
  await p.waitForSelector('main.stage0')
  await p.waitForSelector('[data-renderer=paper]',{state:'attached'})
  return p
}
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
async function stage(p,name,index){
  await p.locator('.space-top').getByRole('button',{name,exact:true}).click()
  await p.waitForSelector('main.stage'+index)
  assert.equal(await p.locator('.space-top').getByRole('button',{name,exact:true}).getAttribute('aria-pressed'),'true')
}
async function snap(p,name){
  await p.waitForTimeout(400)
  await p.screenshot({path:shots+'/'+name+'.png',timeout:15000})
}
try{
  const mobile=await page(390,844,12)
  await snap(mobile,'park-day-390')
  await stage(mobile,'한강',1)
  assert.equal(await mobile.locator('main').getAttribute('data-period'),'day')
  await snap(mobile,'river-day-390')
  await stage(mobile,'바닷가',2)
  await snap(mobile,'beach-day-390')
  await mobile.close()
  for(const [h,period] of [[18,'dusk'],[21,'night']]){
    const p=await page(390,844,h,period==='night'?'reduce':'no-preference')
    await stage(p,'한강',1)
    assert.equal(await p.locator('main').getAttribute('data-period'),period)
    await snap(p,'river-'+period+'-390')
    await p.close()
  }
  console.log('Three destinations at 390 px; river day, dusk and reduced-motion night passed')
  const p=await page(320,640,12)
  await p.getByRole('button',{name:/^(내 )?다이어리$/}).click()
  const scope=p.getByText('나만 볼 수 있어요',{exact:true})
  const text=p.getByRole('textbox',{name:'기록 내용'})
  await text.waitFor()
  assert.ok((await scope.boundingBox()).y<(await text.boundingBox()).y)
  const d=p.getByRole('dialog')
  assert.ok(await d.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
  await snap(p,'diary-320')
  await click(p,'달력으로 이동')
  await click(p,'오늘')
  await text.fill('검수용으로 남긴 한 줄')
  await click(p,'내 달력에 저장')
  await p.locator('.entries').getByText('검수용으로 남긴 한 줄',{exact:true}).waitFor()
  await p.close()
  console.log('320 px diary scope position, overflow, calendar navigation and save passed')
  const desktop=await page(1360,860,12)
  await click(desktop,'메뉴')
  await click(desktop,'직접 이동')
  const player=desktop.locator('.characters button[data-pilot="1"]')
  await player.waitFor({state:'attached'})
  await desktop.waitForFunction(()=>!document.querySelector(':popover-open'))
  const position=()=>desktop.locator('.characters button').evaluateAll(([a,b])=>a.getBoundingClientRect().x-b.getBoundingClientRect().x)
  const start=await position()
  await desktop.keyboard.down('a')
  try {
    await desktop.waitForFunction(x=>{
      const [a,b]=document.querySelectorAll('.characters button')
      return a?.dataset.motion==='walk' && b && a.getBoundingClientRect().x-b.getBoundingClientRect().x<x-4
    },start)
  } finally { await desktop.keyboard.up('a') }
  await desktop.waitForFunction(()=>document.querySelector('.characters button[data-pilot="1"]')?.dataset.motion==='idle')
  assert.ok(await position()<start-4)
  await desktop.close()
  console.log('Desktop keyboard walk, relative movement and idle recovery passed')
  assert.deepEqual(errors,[])
  console.log('No JavaScript errors or shader errors in the preview')
}finally{
  await browser.close()
  server.httpServer.close()
}
