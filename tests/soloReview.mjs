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
}}],preview:{host:'127.0.0.1',port:4469,strictPort:true}})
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
    await page.screenshot({path:'setup-'+width+'.png'})
    await setup.locator('fieldset button').nth(1).click()
    await setup.getByRole('textbox',{name:'닉네임'}).fill('별여행')
    if(width===1366)await setup.getByRole('textbox').press('Enter')
    else await setup.getByRole('button',{name:'내 집으로 시작'}).click()
    const home=page.getByRole('dialog',{name:'내 집',exact:true})
    await home.locator('.house-view').waitFor()
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('our-trip-cast-v1'))[0].nickname),'별여행')
    await page.reload()
    await home.locator('.house-view').waitFor()
    assert.equal(await setup.count(),0)
    await page.screenshot({path:'home-'+width+'.png'})
    const button=name=>click(page,name)
    const couple=page.getByRole('dialog',{name:'커플 집',exact:true})
    const menu=async (from,to)=>{
      await click(from,'메뉴')
      await click(page.locator('#trip-menu'),to)
    }
    const back=async()=>{
      await click(page.getByRole('dialog',{name:'다이어리',exact:true}),'닫기')
      await home.locator('.house-view').waitFor()
    }
    const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('our-trip-notes')))
    const entry='private-only-'+width
    const diary=async()=>{
      await click(home,width===390?'내 다이어리':'다이어리')
      await page.getByLabel('기록 내용').waitFor()
      assert.equal(await page.getByRole('button',{name:'내 달력',exact:true}).getAttribute('aria-pressed'),'true')
    }
    await diary()
    await page.getByLabel('기록 내용').fill(entry)
    await button('내 달력에 저장')
    await page.locator('.entries').getByText(entry,{exact:true}).waitFor()
    await back()
    console.log(width,'private diary stored')
    await click(home,width===390?'집 앞으로 외출':'마당으로')
    await button('마당 꾸미기')
    await button('나무 벤치')
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('our-trip-notes'))?.house?.yardRevision>0)
    await page.screenshot({path:'yard-'+width+'.png'})
    await button('접기')
    await button(width===390?'내 집으로':'집으로')
    await home.locator('[data-space="home"]').waitFor()
    const yard=(await read()).house.yard
    assert.ok(yard&4)
    console.log(width,'private yard stored')
    await menu(home,'커플 집')
    await page.getByRole('textbox',{name:'초대 코드'}).waitFor()
    await button('둘만의 방 만들기')
    const invite=page.locator('.invite code')
    const code=await invite.innerText()
    await back()
    await menu(home,'커플 집')
    assert.equal(await invite.innerText(),code)
    console.log(width,'invitation pending')
    const peer=await browser.newContext()
    const {token}=await post(peer.request,'pair',{action:'join',code})
    await page.locator('.invite').waitFor({state:'hidden'})
    await back()
    await menu(home,'커플 집')
    await couple.locator('.house-view').waitFor()
    await page.screenshot({path:'couple-'+width+'.png'})
    const checkShared=async()=>{
      const state=await post(peer.request,'pair',{action:'sync',token})
      assert.ok(!JSON.stringify(state).includes(entry))
      assert.equal(state.house.yard??3,3)
      assert.ok(!state.spaces?.guestRoom)
      assert.ok(!state.spaces?.published)
      assert.equal((await client.query('SELECT count(*) n FROM entries WHERE text=$1',[entry])).rows[0].n,'0')
    }
    await checkShared()
    await menu(couple,'내 집')
    await home.locator('.house-view').waitFor()
    await page.reload()
    await home.locator('.house-view').waitFor()
    await diary()
    await page.locator('.entries').getByText(entry,{exact:true}).waitFor()
    await page.getByLabel('기록 내용').fill(entry+'-after')
    await button('내 달력에 저장')
    await page.locator('.entries').getByText(entry+'-after',{exact:true}).waitFor()
    await back()
    assert.equal((await read()).house.yard,yard)
    await checkShared()
    await peer.close()
    console.log(width,'private after linking and reload; peer has no private entries, yard or publication')
    const user=await browser.newPage({viewport:{width,height:900}})
    const name='solo'+width,password='Example-Test-552!'
    await post(user.request,'account',{action:'register',name,password,betaKey:betaKey(name)})
    await user.goto(origin)
    await user.getByRole('dialog',{name:'내 집',exact:true}).locator('.house-view').waitFor()
    assert.equal(await user.getByRole('region',{name:'내 캐릭터와 닉네임을 정해 주세요'}).count(),0)
    await user.evaluate(()=>sessionStorage.setItem('trip-return','pair'))
    await user.reload()
    await user.getByRole('textbox',{name:'초대 코드'}).waitFor()
    await user.close()
    console.log(width,'existing account and login return passed')
    await page.close()
    console.log(width + ': setup, persisted nickname, personal home, couple invite menu passed')
  }
  assert.deepEqual(errors,[])
} catch(e){
  if(active&&!active.isClosed())await active.screenshot({path:'failure.png'})
  throw e
} finally {
  await browser.close()
  svc.close()
  await server.close()
}

})
