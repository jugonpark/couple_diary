import {newHome} from '../src/home/home.ts'
import {publicRoom} from '../src/spaces.ts'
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
process.env.DIARY_BETA_INVITES=invites('guestvisit','hostvisit')
await withGuestPostgres(async({file,dir,client})=>{
const svc=createPairService(join(dir,'synthetic'),{postgres:JSON.parse(readFileSync(file))})
const server=await preview({configFile:false,plugins:[{name:'synthetic',configurePreviewServer(s){
  s.middlewares.use(svc.handle)
  svc.attach(s.httpServer)
}}],preview:{host:'127.0.0.1',port:4472,strictPort:true}})
const browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
const origin=server.resolvedUrls.local[0].slice(0,-1)
const post=async(request,path,data)=>{
  const r=await request.post(origin+'/api/'+path,{headers:{origin},data})
  const result=await r.json()
  assert.equal(r.status(),200,result.error)
  return result
}
const btn=(p,name)=>p.getByRole('button',{name,exact:true})
const click=(p,name)=>btn(p,name).click()
const errors=[]
const password='Example-Test-552!'
let active
try {
  for(const width of [390,1366]){
    const make=async name=>{
      const p=await browser.newPage({viewport:{width,height:900}})
      p.setDefaultTimeout(22000)
      p.on('pageerror',e=>errors.push(e.message))
      const {user}=await post(p.request,'account',{action:width===390?'register':'login',name,password,betaKey:betaKey(name)})
      assert(!user.room)
      const pair=async(data,status=200)=>{
        const r=await p.request.post(origin+'/api/pair',{headers:{origin},data:{userId:user.id,room:user.room,...data}})
        const result=await r.json()
        assert.equal(r.status(),status,result.error)
        return result
      }
      return {p,user,pair,leave:()=>post(p.request,'account',{action:'leave',userId:user.id,room:user.room,name,password})}
    }
    const a=await make('guestvisit'),b=await make('hostvisit')
    const home=p=>p.getByRole('dialog',{name:'내 집',exact:true})
    const enter=async p=>{
      await p.goto(origin)
      await home(p).locator('[data-space=home]').waitFor()
    }
    const menu=p=>click(home(p),'메뉴')
    const target=btn(a.p,'상대 집에 놀러가기')
    const denied=async reason=>{
      await a.p.locator('#visit-note').filter({hasText:reason}).waitFor()
      assert(await target.isDisabled())
    }
    const visit=()=>a.p.locator('[data-space=partner-home]')
    const checkDock=async()=>{
      const bounds=await visit().locator('.space-dock button').evaluateAll(buttons=>buttons.map(b=>{
        const {left,right,bottom,height}=b.getBoundingClientRect()
        return left>=0 && right<=innerWidth && bottom<=innerHeight && height>=44 && b.scrollWidth<=b.clientWidth+1
      }))
      assert.deepEqual(bounds,[true,true,true])
    }
    const stepIn=async()=>{
      await target.click()
      await visit().waitFor()
      await a.p.waitForFunction(()=>document.querySelector('[data-space=partner-home] .house-tabs button')?.dataset.motion)
      assert.equal(await visit().locator('.house-panel,.house-nav,.house-place,.photo,.shop,[role=alert]').count(),0)
      for(const label of ['집 꾸미기','마당 꾸미기','내 다이어리','가구 상점','보관함에 넣기','배치를 저장'])
        assert.equal(await btn(a.p,label).count(),0)
      assert.equal(await visit().getByText('편집 불가').count(),1)
      assert(await btn(a.p,'내 집으로 돌아가기').isVisible())
      await checkDock()
    }
    const homeAgain=async()=>{
      await home(a.p).locator('[data-space=home]').waitFor()
      assert.equal(await visit().count(),0)
    }
    active=a.p
    await enter(a.p)
    await menu(a.p)
    await denied('커플로 연결')
    const {room}=await a.pair({action:'create',role:0})
    a.user.room=room
    const {invite}=await a.pair({action:'sync'})
    await enter(a.p)
    const message='상대가 집 공개를 잠시 닫아 내 집으로 돌아왔어요.'
    const notice=home(a.p).getByRole('status').filter({hasText:message})
    await a.p.evaluate(text=>{
      window.returnCount=0
      new MutationObserver(changes=>{
        for(const change of changes)for(const node of change.addedNodes)
          if(node.textContent===text)window.returnCount++
      }).observe(document.body,{childList:true,subtree:true})
    },message)
    const count=async n=>assert.equal(await a.p.evaluate(()=>window.returnCount),n)
    await menu(a.p)
    await denied('초대를 수락')
    const checkVisit=(status)=>a.pair({action:'space',space:{kind:'visit'}},status)
    await checkVisit(400)
    await b.pair({action:'join',code:invite})
    b.user.room=room
    const nickname='가나다라마바사아자차카타'
    const state=await b.pair({action:'sync'})
    await b.pair({action:'profile',profile:{...state.profiles[state.role],nickname}})
    await denied('공개하지')
    await checkVisit(400)
    console.log(width,'unlinked, invitation pending and private states passed')
    await enter(b.p)
    active=b.p
    if(width===390)await click(home(b.p),'집 꾸미기')
    else {
      await menu(b.p)
      await b.p.locator('.partner-visit summary').click()
    }
    await click(b.p,'내 집 공개하기')
    await btn(b.p,'공개 취소').waitFor()
    active=a.p
    await a.p.locator('#visit-note').filter({hasText:'공개한 집과 마당'}).waitFor()
    await a.p.screenshot({animations:'disabled',path:'partner-menu-'+width+'.png'})
    await stepIn()
    await a.p.screenshot({path:'partner-house-'+width+'.png'})
    const title=visit().locator('.space-name')
    assert((await title.textContent()).includes(nickname+'의 집'))
    assert((await title.innerText()).includes('방문 중'))
    const fits=await title.evaluate(el=>{
      const name=el.querySelector('bdi'),suffix=name.nextElementSibling
      const rect=suffix.getBoundingClientRect()
      return [el.scrollWidth<=el.clientWidth && el.scrollHeight<=el.clientHeight,
        getComputedStyle(name).textOverflow==='ellipsis', name.scrollWidth>name.clientWidth,
        rect.right<=el.getBoundingClientRect().right && rect.left>=name.getBoundingClientRect().right-1,
        suffix.innerText==='의 집' && suffix.scrollWidth<=suffix.clientWidth,
        document.documentElement.scrollWidth<=innerWidth]
    })
    assert.deepEqual(fits,[true,true,width===390,true,true,true])
    console.log(width,'header',await title.evaluate(el=>[el.clientWidth,el.scrollWidth,el.clientHeight,el.scrollHeight]))
    await click(a.p,'마당 보기')
    await visit().filter({has:a.p.locator('button:has-text("실내 보기")')}).waitFor()
    await a.p.screenshot({path:'partner-yard-'+width+'.png'})
    await checkDock()
    await click(a.p,'실내 보기')
    await btn(a.p,'마당 보기').waitFor()
    await click(a.p,'내 집으로 돌아가기')
    await homeAgain()
    await menu(a.p)
    await stepIn()
    await a.p.keyboard.press('Escape')
    await homeAgain()
    await menu(a.p)
    await stepIn()
    await count(0)
    let failed=false
    const disconnect=route=>{
      if(route.request().postDataJSON()?.action==='sync'){
        failed=true
        return route.abort()
      }
      return route.continue()
    }
    await a.p.route('**/api/pair',disconnect)
    await homeAgain()
    assert(failed)
    await menu(a.p)
    await denied('연결을 확인')
    await count(0)
    await a.p.unroute('**/api/pair',disconnect)
    await a.p.locator('#visit-note').filter({hasText:'공개한 집과 마당'}).waitFor()
    await stepIn()
    await count(0)
    console.log(width,'voluntary return, Escape, transient sync failure and reconnect: no false notice')
    await click(b.p,'공개 취소')
    await homeAgain()
    await notice.waitFor()
    await count(1)
    assert.equal(await notice.getAttribute('aria-live'),'polite')
    assert.equal(await notice.getAttribute('aria-atomic'),'true')
    assert(await notice.evaluate(el=>{
      const rect=el.getBoundingClientRect()
      const title=document.querySelector('.book-title')?.getBoundingClientRect()
      return rect.left>=0 && rect.right<=innerWidth && (!title || rect.top>=title.bottom)
    }))
    await a.p.screenshot({path:'return-'+width+'.png'})
    await notice.waitFor({state:'hidden'})
    await count(1)
    console.log(width,'single polite return notice displayed then cleared')
    await menu(a.p)
    await denied('공개하지')
    await checkVisit(400)
    console.log(width,'consent, read-only visit, yard, return, revocation and blocked re-entry passed')
    const view={...newHome(),yard:7,messages:[{text:'private'}],entries:['secret'],photo:'not-for-visitors',stars:1999,pinkStars:13}
    await b.pair({action:'space',space:{kind:'publish',view}})
    const shared=(await checkVisit(200)).spaces.guestRoom
    assert.deepEqual(shared,JSON.parse(JSON.stringify(publicRoom(view))))
    assert.equal(shared.yard,7)
    assert(!Object.keys(shared).some(k=>!['places','theme','yard','yardSpots','layout','expanded'].includes(k)))
    const snapshot=async()=> (await client.query('select home_data from user_spaces where owner_id=$1',[b.user.id])).rows[0].home_data
    const before=await snapshot()
    await a.pair({action:'space',space:{kind:'publish',ownerId:b.user.id,view:newHome()}},400)
    await a.pair({action:'space',space:{kind:'remove'}},400)
    await stepIn()
    assert.equal(await snapshot(),before)
    await b.leave()
    await b.p.close()
    await homeAgain()
    await menu(a.p)
    await denied('커플로 연결')
    await checkVisit(400)
    await count(1)
    await a.leave()
    await a.p.close()
    console.log(width,'allowlist, owner isolation, relationship ended, open visit closed and re-entry blocked')
  }
  assert.deepEqual(errors,[])
} catch(e){
  if(active&&!active.isClosed()){
    console.log((await active.locator('body').innerText()).slice(-350))
    await active.screenshot({path:'visit-failure.png'})
  }
  throw e
} finally {
  await browser.close()
  svc.close()
  await server.close()
}
})
