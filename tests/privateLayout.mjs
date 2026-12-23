import { chromium } from 'playwright-core'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { betaKey, invites } from './betaFixtures.mjs'
import { newHome } from '../src/home/home.ts'

const root=await mkdtemp(join(tmpdir(),'layout-synthetic-'))
const origin='http://127.0.0.1:4391'
const name='mocklayout'
const env={...process.env,HOST:'127.0.0.1',PORT:'4391',DATA_DIR:root,PUBLIC_ORIGIN:'',DIARY_BETA_INVITES:invites(name)}
delete env.DIARY_PG_CONFIG
delete env.DIARY_LOCAL_TLS_DIR
let browser, app
async function start(){
  app=spawn(process.execPath,['server/start.ts'],{env,windowsHide:true,stdio:['ignore','pipe','inherit']})
  await Promise.race([once(app.stdout,'data'),once(app,'exit').then(()=>{throw Error('start failed')})])
}
async function stop(){
  if(app && app.exitCode===null && !app.signalCode){const exit=once(app,'exit');app.kill();await exit}
}
const errors=[]
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
const answer=(p,accept=true)=>p.once('dialog',d=>accept?d.accept():d.dismiss())
try {
  await start()
  await mkdir('.artifacts',{recursive:true})
  browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
  async function open(width,action,house) {
    const p=await browser.newPage({viewport:{width,height:844}})
    p.setDefaultTimeout(16000)
    p.on('pageerror',e=>errors.push(e.message))
    const result=await p.request.post(origin+'/api/account',{headers:{origin},data:{action,name,password:'mock-layout-2026!',betaKey:betaKey(name)}})
    assert.equal(result.status(),200)
    const {user}=await result.json()
    const key='user:'+user.id+':our-trip-notes'
    if(house) await p.addInitScript(({key,house})=>{
      if(!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({house,entries:[]}))
    },{key,house})
    await p.goto(origin+'/#travel')
    if(width<800) {await click(p,'전체 메뉴'); await click(p,'커플 공간')}
    else {await p.getByRole('button',{name:/^(내 )?다이어리$/}).click();await click(p,'둘이 쓰기')}
    await p.getByText('내 집 · 마당 배치 관리',{exact:true}).click()
    const panel=p.locator('.personal-backup').filter({hasText:'내 집 · 마당 배치 관리'})
    const wait=text=>panel.getByRole('status').filter({hasText:text}).waitFor()
    await wait('계정 배치를 확인했어요')
    const local=()=>p.evaluate(key=>JSON.parse(localStorage.getItem(key))?.house,key)
    const read=async()=> (await p.request.post(origin+'/api/space',{headers:{origin},data:{action:'readLayouts',userId:user.id}})).json()
    return {p,panel,local,read,wait}
  }
  const home={...newHome(),theme:'mint',yard:3,messages:[{text:'private'}]}
  ;[home.layout[0],home.layout[1]]=[home.layout[1],home.layout[0]]
  const a=await open(390,'register',home)
  const b=await open(1366,'login',{...newHome(),theme:'violet',yard:12})
  assert.deepEqual(await a.read(),{home:null,yard:null})
  answer(a.p,false)
  await click(a.p,'내 집 계정 저장')
  assert.equal((await a.read()).home,null)
  answer(a.p)
  await click(a.p,'내 집 계정 저장')
  await a.wait('내 집 배치를 내 계정에 저장했어요')
  answer(b.p)
  await click(b.p,'마당 계정 저장')
  await b.wait('마당 배치를 내 계정에 저장했어요')
  answer(b.p)
  await click(b.p,'내 집 계정 저장')
  await b.wait('다른 기기에서 배치가 바뀌었어요')
  assert.equal((await b.local()).theme,'violet')
  assert.equal((await b.read()).home.value.theme,'mint')
  answer(a.p)
  await click(a.p,'마당 계정 저장')
  await a.wait('다른 기기에서 배치가 바뀌었어요')
  assert.equal((await a.local()).yard,3)
  await a.panel.scrollIntoViewIfNeeded()
  await a.p.screenshot({path:'.artifacts/layout-conflict-390.png'})
  await click(b.p,'계정 배치 다시 확인')
  await b.wait('계정 배치를 확인했어요')
  answer(b.p,false)
  await click(b.p,'내 집 불러오기')
  await b.p.getByRole('button',{name:'내 집 불러오기'}).waitFor()
  assert.equal((await b.local()).theme,'violet')
  await b.panel.scrollIntoViewIfNeeded()
  await b.p.screenshot({path:'.artifacts/layout-1366.png'})
  await a.p.close()
  await b.p.close()
  await stop()
  await start()
  const c=await open(390,'login')
  assert.equal(await c.local(),undefined)
  for(const part of ['내 집','마당']){
    answer(c.p)
    await click(c.p,part+' 불러오기')
    await c.wait(part+' 배치를 이 기기에 불러왔어요')
  }
  const restored=await c.local()
  assert.equal(restored.theme,'mint')
  assert.deepEqual(restored.layout,home.layout)
  assert.equal(restored.yard,12)
  assert.equal(restored.messages,undefined)
  await c.panel.scrollIntoViewIfNeeded()
  assert(await c.p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await c.p.screenshot({path:'.artifacts/layout-restored-390.png'})
  assert.deepEqual(errors,[])
  console.log('no implicit save, cancellation, cross-section merge, stale home/yard, restart and new session restore passed')
} finally {
  await browser?.close()
  await stop()
  await rm(root,{recursive:true,force:true})
}
