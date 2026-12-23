import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { request } from 'node:https'
import { tmpdir } from 'node:os'
import pg from 'pg'
import { WebSocket } from 'ws'
import { postgresOnline } from './postgresOnline.mjs'
import { betaKey, invites, image } from './betaFixtures.mjs'

const ca = readFileSync(resolve(process.env.DIARY_LOCAL_TLS_DIR, 'cert.pem'))
const origin = 'https://127.0.0.1:18443'
const dir = mkdtempSync(resolve(tmpdir(), 'diary-https-'))
const names = ['test_aa','test_bb','test_cc','test_dd']
const password = randomUUID()
const fixture = await postgresOnline(dir)
let app
async function stop() {
  if (!app || app.exitCode !== null || app.signalCode) return
  const done = once(app,'exit')
  app.kill()
  await done
}
async function start(data) {
  app = spawn(process.execPath, ['server/start.ts'], {
    windowsHide:true, stdio:['ignore','pipe','inherit'],
    env:{...process.env, HOST:'127.0.0.1', PORT:'18443', PUBLIC_ORIGIN:origin,
      DATA_DIR:data, DIARY_PG_CONFIG:resolve(data,'postgres.json'), DIARY_BETA_INVITES:invites(...names)},
  })
  await Promise.race([once(app.stdout,'data'),once(app,'exit').then(()=>{throw Error('startup failed')})])
  assert.equal((await send('/healthz')).toString(),'ok')
}
function send(path, body, cookie='', status=200) {
  return new Promise((ok,fail)=>{
    const req = request(origin+path, {ca,method:body?'POST':'GET',
      headers:{origin,cookie,'content-type':'application/json'},timeout:20000}, res=>{
      const chunks = []
      res.on('data',chunk=>chunks.push(chunk))
      res.on('error',fail)
      res.on('end',()=>{
        try {
          assert.equal(res.statusCode,status, path+' '+body?.action+' HTTP '+res.statusCode)
          const bytes = Buffer.concat(chunks)
          if (!body || status!==200) return ok(bytes)
          const header = res.headers['set-cookie']?.[0]
          if (header) assert.match(header,/HttpOnly; SameSite=Strict; Max-Age=2592000; Secure/)
          ok({...JSON.parse(bytes),cookie:header?.split(';')[0]})
        } catch (e) { fail(e) }
      })
    })
    req.on('timeout',()=>req.destroy(Error('timeout')))
    req.on('error',fail)
    req.end(body && JSON.stringify(body))
  })
}
async function account(i,action='login') {
  const name = names[i]
  const {user,cookie} = await send('/api/account',{action,name,password,betaKey:betaKey(name)})
  assert(cookie && user.id)
  return {...user,cookie}
}
async function pair(u,action='sync',fields={},status=200) {
  const value = await send('/api/pair',{userId:u.id,room:u.room,action,...fields},u.cookie,status)
  if(value.linked) u.room=value.room
  return value
}
const pick = (u,pick)=>pair(u,'souvenirPick',{spotId:'beach',pick})
async function check(data) {
  const a=await account(0), b=await account(1), c=await account(2), d=await account(3)
  const ws=new WebSocket(origin.replace('https:', 'wss:')+'/api/live', {
    ca, origin, headers:{cookie:b.cookie}, handshakeTimeout:10000,
  })
  try {
    await once(ws,'message',{signal:AbortSignal.timeout(15000)})
    console.log('WSS: authenticated room message received')
  } finally { ws.terminate() }
  const first=await pair(a), second=await pair(b), other=await pair(c)
  for (const [state,viewer] of [[first,a],[second,b]]) {
    assert.deepEqual(state.souvenirs.map(x=>x.resultId),['sea-glass+mini-lighthouse'])
    assert.equal(state.entries.filter(x=>x.text==='shared-test').length,1)
    const photo=state.entries.find(x=>x.kind==='사진' && x.text==='photo-test')
    assert.deepEqual(await send(photo.image,null,viewer.cookie),Buffer.from(image.split(',')[1],'base64'))
    await send(photo.image,null,c.cookie,404)
    await send(photo.image,null,'',404)
  }
  assert(!second.entries.some(x=>x.text==='private-test'))
  assert(first.entries.some(x=>x.text==='private-test'))
  const mine = await send('/api/space',{action:'syncPrivate',userId:a.id},a.cookie)
  const cloud = mine.entries.find(e=>e.text==='account-photo')
  assert.equal(cloud.visibility,'private')
  assert.deepEqual(await send(cloud.image,null,a.cookie),Buffer.from(image.split(',')[1],'base64'))
  await send(cloud.image,null,b.cookie,403)
  assert.equal((await send('/api/space',{action:'syncPrivate',userId:b.id},b.cookie)).entries.length,0)
  console.log('private account photo: exact bytes and same-room denial passed')
  assert.equal(other.entries.length,0)
  assert.deepEqual(other.souvenirs.map(x=>x.resultId),['star-sand+cork-letter'])
  assert.deepEqual((await pair(d)).souvenirs.map(x=>x.resultId),['star-sand+cork-letter'])
  await pair(c,'sync',{room:a.room,userId:a.id},401)
  const db=new pg.Client(JSON.parse(readFileSync(resolve(data,'postgres.json'),'utf8')))
  await db.connect()
  try {
    const rows=await db.query("SELECT result_id FROM shared_souvenirs WHERE spot_id='beach' ORDER BY result_id")
    assert.deepEqual(rows.rows.map(x=>x.result_id),['sea-glass+mini-lighthouse','star-sand+cork-letter'])
  } finally { await db.end() }
}
try {
  await start(dir)
  await send('/api/account',{action:'register',name:names[0],password,betaKey:'wrong-key'},'',403)
  const users=[]
  for (const i of names.keys()) users.push(await account(i,'register'))
  const [a,b,c,d]=users
  for (const [left,right] of [[a,b],[c,d]]) {
    await pair(left,'create',{role:0})
    await pair(right,'join',{code:(await pair(left)).invite})
  }
  console.log('HTTPS: invalid signup rejected, four accounts linked in two rooms')
  const entry={kind:'일기',text:'shared-test',time:'',day:'2026.12.20'}
  const write={entry,requestId:randomUUID()}
  await pair(a,'write',write)
  await pair(a,'write',write)
  await send('/api/space',{action:'writePrivateEntry',entry:{...entry,text:'private-test'},requestId:randomUUID()},a.cookie)
  await send('/api/space',{action:'createPrivate',userId:a.id,
    entry:{...entry,kind:'사진',image,text:'account-photo'},requestId:randomUUID()},a.cookie)
  await pair(a,'copyEntry',{entry:{...entry,id:'abc',kind:'사진',text:'photo-test',image}})
  await pick(a,'sea-glass')
  await pick(c,'star-sand')
  await stop()
  await start(dir)
  const later=await account(1)
  await pick(later,'mini-lighthouse')
  await pick(later,'mini-lighthouse')
  await pick(await account(3),'cork-letter')
  await stop()
  await start(dir)
  await check(dir)
  console.log('restart: delayed contributions, retry, private entry, photo bytes and room isolation passed')
  await stop()
  const dump=execFileSync(process.execPath,['server/backup.mjs'],{windowsHide:true,encoding:'utf8',
    env:{...process.env,DATA_DIR:dir,DIARY_PG_CONFIG:resolve(dir,'postgres.json')}}).trim()
  await fixture.restore(dump,false)
  await start(dirname(dump))
  await check(dirname(dump))
  console.log('pg_restore: re-login, both results, text, photo bytes and access checks passed')
} finally {
  await stop()
  await fixture.close()
  rmSync(dir,{recursive:true,force:true})
}
