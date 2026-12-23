import { chromium } from 'playwright-core'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { image, betaKey, invites } from './betaFixtures.mjs'
import { dateKey } from '../src/game.ts'
import { postgresOnline } from './postgresOnline.mjs'

const root = await mkdtemp(join(tmpdir(),'solo-calendar-'))
const fixture = process.env.DIARY_TEST_OWNER ? await postgresOnline(root) : null
const origin = 'http://127.0.0.1:4386'
const name = 'calendar01'
const env = {...process.env, DATA_DIR:root, HOST:'127.0.0.1', PORT:'4386', PUBLIC_ORIGIN:'',
  DIARY_BETA_INVITES:invites(name)}
delete env.DIARY_PG_CONFIG
delete env.DIARY_LOCAL_TLS_DIR
const app = spawn(process.execPath,['server/start.ts'],{env,windowsHide:true,stdio:['ignore','pipe','inherit']})
let browser
try {
  await Promise.race([once(app.stdout,'data'),once(app,'exit').then(()=>{throw Error('startup failed')})])
  await mkdir('.artifacts',{recursive:true})
  browser = await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--disable-renderer-backgrounding']})
  const errors = []
  async function device(width,action) {
    const page = await browser.newPage({viewport:{width,height:844}})
    page.setDefaultTimeout(20000)
    page.on('pageerror',e=>errors.push(e.message))
    const res = await page.request.post(origin+'/api/account',{headers:{origin},
      data:{name,password:'synthetic-password-123',action,betaKey:betaKey(name)}})
    assert.equal(res.status(),200)
    const {user} = await res.json()
    const key = 'user:'+user.id+':our-trip-notes'
    const legacy = JSON.stringify([
      {id:'old-note',kind:'일기',day:dateKey(Date.now()),text:'기기에서만',time:'',author:0},
      {id:'old-photo',kind:'사진',day:dateKey(Date.now()),text:'사진 원본',time:'',author:0,image},
    ])
    if (action==='register') await page.addInitScript(({key,legacy})=>{
      if (!localStorage.getItem(key)) localStorage.setItem(key,legacy)
    },{key,legacy})
    await page.goto(origin+'/#travel')
    if (width<800) {
      await page.getByRole('button',{name:'전체 메뉴',exact:true}).click()
      await page.getByRole('button',{name:'커플 공간',exact:true}).click()
      await page.getByRole('button',{name:'내 달력',exact:true}).click()
    } else await page.getByRole('button',{name:/^(내 )?다이어리$/}).click()
    await page.getByText('나만 보기 · 내 계정에 저장').waitFor()
    return {page,key,legacy,user}
  }
  const a = await device(390,'register')
  const b = await device(1366,'login')
  const read = async () => (await b.page.request.post(origin+'/api/space',{
    headers:{origin},data:{action:'syncPrivate',userId:b.user.id}})).json()
  assert.deepEqual((await read()).entries,[])
  await a.page.getByLabel('기록 내용').fill('나의 개인 기록')
  await a.page.getByRole('button',{name:'내 달력에 저장'}).click()
  await a.page.locator('.entries').getByText('나의 개인 기록',{exact:true}).waitFor()
  for (const id of ['old-photo','old-note']) {
    const row = a.page.locator('[data-entry="'+id+'"]')
    a.page.once('dialog',d=>d.accept())
    await row.getByText('내 계정에 복사',{exact:true}).click()
    await row.getByText('내 계정에 복사했어요').waitFor()
  }
  assert.equal((await read()).entries.length,3)
  await b.page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await b.page.locator('.entries').getByText('나의 개인 기록',{exact:true}).waitFor()
  await b.page.locator('.entries img').evaluate(im=>im.decode())
  assert.equal(await a.page.evaluate(k=>localStorage.getItem(k),a.key),a.legacy)
  assert.equal(await b.page.evaluate(k=>localStorage.getItem(k),b.key),null)
  for (const {page} of [a,b]) {
    const width=page.viewportSize().width
    await page.screenshot({path:'.artifacts/private-'+width+'.png'})
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  assert.deepEqual(errors,[])
  const record = (await read()).entries.find(e=>e.text==='나의 개인 기록')
  const row = a.page.locator('[data-entry="'+record.id+'"]')
  await row.getByLabel('기록 수정').click()
  const draft = a.page.getByLabel('기록 내용')
  await draft.fill('보존할 초안')
  const focus = () => a.page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  const change = async (action,entry) => {
    const res = await b.page.request.post(origin+'/api/space',{headers:{origin},
      data:{action,userId:b.user.id,entry,requestId:crypto.randomUUID()}})
    assert.equal(res.status(),200)
  }
  await change('updatePrivate',{...record,text:'다른 기기의 수정'})
  await focus()
  await a.page.getByText('다른 기기에서 수정한 글이에요').waitFor()
  await a.page.getByText('내 초안을 유지하고 다시 편집').click()
  const deleted = a.page.getByRole('button',{name:'새 비공개 일기로 저장'})
  await a.page.route('**/api/space',route=>route.abort())
  await change('deletePrivate',{...record,version:1})
  await focus()
  await a.page.getByText(/계정 기록을 갱신하지 못했어요/).waitFor()
  assert.equal(await deleted.count(),0)
  await a.page.unroute('**/api/space')
  await focus()
  await row.waitFor({state:'detached'})
  assert.equal(await draft.inputValue(),'보존할 초안')
  assert.equal(await deleted.count(),1)
  await draft.press('Control+Enter')
  assert.equal((await read()).entries.length,2)
  await a.page.screenshot({path:'.artifacts/deleted-draft.png'})
  await deleted.click()
  await a.page.locator('.entries').getByText('보존할 초안',{exact:true}).waitFor()
  const after=(await read()).entries
  assert.equal(after.length,3)
  assert(!after.some(e=>e.id===record.id))
  assert.equal(after.find(e=>e.text==='보존할 초안').visibility,'private')
  assert.deepEqual(errors,[])
  console.log('remote edit, offline, confirmed remote deletion and explicit new private copy passed')
  console.log('solo: no implicit upload, explicit note/photo copy, original bytes, cross-device refresh passed')
} finally {
  await browser?.close()
  if (app.exitCode===null) { const exit=once(app,'exit'); app.kill(); await exit }
  await fixture?.close()
  await rm(root,{recursive:true,force:true})
}
