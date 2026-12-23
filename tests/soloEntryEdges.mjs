import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
process.env.DIARY_TEST = '1'
import {withGuestPostgres} from './guestPostgres.mjs'
import {createPairService} from '../server/pair.ts'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {betaKey,invites} from './betaFixtures.mjs'
delete process.env.PUBLIC_ORIGIN
process.env.DIARY_BETA_INVITES=invites('solo390','solo1366')
await withGuestPostgres(async({file,dir,client})=>{
const svc=createPairService(join(dir,'synthetic'),{postgres:JSON.parse(readFileSync(file))})
const server=await preview({configFile:false,plugins:[{name:'synthetic',configurePreviewServer(s){
  s.middlewares.use(svc.handle)
  svc.attach(s.httpServer)
}}],preview:{host:'127.0.0.1',port:4471,strictPort:true}})
const browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const origin=server.resolvedUrls.local[0].slice(0,-1)
const post=async(request,path,data)=>{
  const r=await request.post(origin+'/api/'+path,{headers:{origin},data})
  const result=await r.json()
  assert.equal(r.status(),200,result.error)
  return result
}
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
const errors=[]
let active
try {
  for (const width of [390,1366]) {
    const page = await browser.newPage({viewport:{width,height:900}})
    active=page
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(18000)
    await page.goto(server.resolvedUrls.local[0])
    const setup = page.getByRole('region',{name:'내 캐릭터와 닉네임을 정해 주세요',exact:true})
    await setup.waitFor({timeout:20000})
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    const field=setup.getByRole('textbox',{name:'닉네임 입력'})
    const submit=setup.getByRole('button',{name:'내 집으로 시작'})
    await page.keyboard.press('Tab')
    assert.equal(await setup.getByRole('button',{name:'곰',exact:true}).evaluate(b=>b===document.activeElement),true)
    await page.keyboard.press('Tab')
    await page.keyboard.press('Space')
    assert.equal(await setup.getByRole('button',{name:'라쿤'}).getAttribute('aria-pressed'),'true')
    await field.fill('  ')
    assert(await submit.isDisabled())
    await field.fill('1234567890123')
    assert(await submit.isDisabled())
    await field.blur()
    await setup.getByRole('alert').waitFor()
    assert.equal(await field.getAttribute('aria-invalid'),'true')
    await field.fill('봄날')
    await field.evaluate(el=>{
      el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}))
      el.form.requestSubmit()
    })
    assert.equal(await page.evaluate(()=>localStorage.getItem('our-trip-cast-v1')),null)
    await field.evaluate(el=>{
      el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'봄날'}))
      const original=Storage.prototype.setItem
      Storage.prototype.setItem=function(k,v){
        if(k==='our-trip-cast-v1')throw new DOMException('synthetic','QuotaExceededError')
        return original.call(this,k,v)
      }
      window.restoreStorage=()=>{Storage.prototype.setItem=original}
    })
    await field.press('Enter')
    await setup.getByRole('alert').waitFor()
    assert.equal(await field.inputValue(),'봄날')
    assert.equal(await setup.getByRole('button',{name:'라쿤'}).getAttribute('aria-pressed'),'true')
    await page.screenshot({path:'error-'+width+'.png'})
    await page.evaluate(()=>window.restoreStorage())
    await field.press('Enter')
    await page.getByRole('dialog',{name:'내 집',exact:true}).locator('.house-view').waitFor()
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('our-trip-cast-v1'))[0].nickname),'봄날')
    await page.close()
    console.log(width,'composition, quota rejection, keyboard retry passed')
    const legacy=await browser.newPage({viewport:{width,height:900}})
    active=legacy
    await legacy.addInitScript(()=>localStorage.setItem('our-trip-cast-v1',JSON.stringify(['cat','bear'])))
    await legacy.goto(origin)
    await legacy.getByRole('dialog',{name:'내 집',exact:true}).locator('.house-view').waitFor()
    assert.deepEqual(await legacy.evaluate(()=>JSON.parse(localStorage.getItem('our-trip-cast-v1'))),['cat','bear'])
    assert.equal(await legacy.getByRole('region',{name:'내 캐릭터와 닉네임을 정해 주세요'}).count(),0)
    await legacy.close()
    const travel=await browser.newPage({viewport:{width,height:900}})
    active=travel
    await travel.goto(origin+'/#travel')
    await travel.locator('main canvas').first().waitFor({state:'attached'})
    assert.equal(await travel.getByRole('region',{name:'내 캐릭터와 닉네임을 정해 주세요'}).count(),0)
    assert.equal(await travel.getByRole('dialog',{name:'내 집',exact:true}).count(),0)
    await travel.close()
    console.log(width,'old cast retained and direct travel passed')
  }
  assert.deepEqual(errors,[])
} catch(e){
  if(active&&!active.isClosed())await active.screenshot({path:'edge-failure.png'})
  throw e
} finally {
  await browser.close()
  svc.close()
  await server.close()
}

})
