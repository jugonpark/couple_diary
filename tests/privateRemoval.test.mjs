import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { createPairService } from '../server/pair.ts'
import { createPhotoStorage } from '../server/database/photoStorage.ts'
import { personalSpace } from '../server/personalSpace.ts'
import { image } from './betaFixtures.mjs'

test('private photo removal: I/O failure, duplicate, restart, live references and missing files', t => {
  const root=fs.mkdtempSync(join(tmpdir(),'diary-cleanup-'))
  const path=join(root,'pair.sqlite')
  createPairService(path).close()
  const db=new DatabaseSync(path)
  const store=createPhotoStorage(path)
  const handle=personalSpace(db,store,db.prepare('SELECT 1'))
  const user={id:'fake-account',member:null}
  const send=(action,entry)=>({userId:user.id,action,entry,requestId:crypto.randomUUID()})
  const create=()=>{
    const {id}=handle(user,send('createPrivate',{day:'2026.12.20',kind:'사진',text:'secret title',time:'',image}))
    const key=db.prepare('SELECT image FROM entries WHERE id=?').get(id).image
    return {key,request:send('deletePrivate',{id,version:0})}
  }
  const logs=[]
  t.mock.method(console,'warn',(...args)=>logs.push(args.join(' ')))
  const unlink=fs.unlinkSync
  let fail=true
  const mock=t.mock.method(fs,'unlinkSync',file=>{
    if(fail && file.endsWith('.webp')) throw Object.assign(Error('private path '+file),{code:'EACCES'})
    return unlink(file)
  })
  syncBuiltinESMExports()
  t.after(()=>{
    mock.mock.restore()
    syncBuiltinESMExports()
    db.close()
    fs.rmSync(root,{recursive:true,force:true})
  })
  const a=create(), b=create(), c=create(), shared=create()
  const bytes=store.read(shared.key)
  assert.equal(handle(user,a.request).cleanupPending,true)
  assert(!db.prepare('SELECT id FROM entries WHERE id=?').get(a.request.entry.id))
  assert.deepEqual(store.read(a.key),bytes)
  assert.equal(handle(user,b.request).cleanupPending,true)
  assert.equal(handle(user,c.request).cleanupPending,true)
  assert(logs.some(line=>line.includes('EACCES')))
  assert(!logs.join(' ').includes(root) && !logs.join(' ').includes(a.key.slice(5)))
  assert(!logs.join(' ').includes(user.id) && !logs.join(' ').includes('secret title'))
  db.prepare("INSERT INTO entries(id,visibility,image) VALUES('other','shared',?)").run(c.key)
  fail=false
  assert.equal(handle(user,a.request).cleanupPending,false)
  assert.equal(store.read(a.key),null)
  createPairService(path).close()
  assert.equal(store.read(b.key),null)
  assert.deepEqual(store.read(c.key),bytes)
  assert.deepEqual(store.read(shared.key),bytes)
  assert.equal(handle(user,c.request).cleanupPending,false)
  assert.deepEqual(store.read(c.key),bytes)
  const missing=create()
  unlink(join(store.uploadsDir,missing.key.slice(5)))
  const count=logs.length
  assert.equal(handle(user,missing.request).cleanupPending,false)
  assert.equal(logs.length,count)
})
