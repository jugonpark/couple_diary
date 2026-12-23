import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { withGuestPostgres } from './guestPostgres.mjs'
import { Postgres } from '../server/database/postgres.ts'
import { starStore } from '../server/stars.ts'

await withGuestPostgres(async ({ client, file }) => {
  await client.query('CREATE SCHEMA legacy; SET search_path TO legacy; CREATE ROLE diary_app')
  const old = readFileSync('server/database/postgres.sql', 'utf8')
    .split('\n')
    .filter((line) => !/^CREATE TABLE star_(wallets|entries)\(/.test(line))
    .join('\n')
  await client.query(old)
  await client.query(`
    INSERT INTO accounts(id,name,password,recovery,member) VALUES('owner','original','test','test','seat'),('local','browser','test','test',NULL);
    INSERT INTO rooms(id,first,second,role,stage) VALUES('oldRoom','seat','second',0,0);
    INSERT INTO wardrobes VALUES('oldRoom',0,240,3,1);
    INSERT INTO garden_goods VALUES('oldRoom',0,'pinwheel');
    INSERT INTO furniture_goods VALUES('oldRoom',0,'lamp');
    INSERT INTO purchase_offsets VALUES('oldRoom',0,-5);
    INSERT INTO parcels(id,room,sender,item,price,paper,ribbon,letter,sent,opened)
    VALUES('in','oldRoom',1,'straw',90,'mint','honey','',0,1),('out','oldRoom',0,'round',50,'sky','berry','',1,NULL);
    INSERT INTO user_spaces(owner_id,home_data) VALUES('owner','{"__personalProgressV1":{"value":{"xp":17}}}');
  `)
  const sql = readFileSync('server/database/upgradeStars.sql', 'utf8')
  await client.query(sql)
  await client.query("INSERT INTO accounts(id,name,password,recovery) VALUES('new','later','test','test')")
  await client.query(sql)
  const db = new Postgres({ ...JSON.parse(readFileSync(file)), options: '-c search_path=legacy' })
  try {
    const store = starStore(db)
    const account = { id: 'owner', member: 'seat' }
    const value = store.account(account)
    // 240 - (50+90) - (50-90) - 10 - 10 + 5
    assert.equal(value.stars, 125)
    assert.equal(value.legacyXp, 0)
    assert.equal(value.inventory, 3)
    assert.deepEqual(value.gardenItems, ['pinwheel'])
    assert.deepEqual(value.furniture, ['lamp'])
    assert.equal(value.canImport, false)
    assert.equal(store.account({ id: 'local' }).canImport, false)
    const snapshot = {
      stars: 125,
      inventory: 3,
      outfits: [1, 0],
      owned: true,
      wearing: [true, false],
      gardenItems: ['pinwheel'],
      furniture: ['lamp'],
      purchaseOffset: -5,
      giftCost: value.giftCost,
    }
    const local = { id:'local' }
    const before = store.account(local)
    // Reproduce a pre-update wallet that still has the obsolete browser-import flag.
    await client.query(`UPDATE star_wallets SET data=jsonb_set(data::jsonb,'{canImport}','true')::text WHERE owner='local'`)
    assert.throws(()=>store.handle(local,{action:'importLegacyStars',legacy:snapshot}))
    assert.deepEqual(store.account(local),before)
    assert.equal((await client.query("SELECT count(*) FROM star_entries WHERE reason='browser-import'")).rows[0].count,'0')
    const verify = (legacy) => store.handle(account, { action: 'importLegacyStars', legacy })
    assert.deepEqual(verify(snapshot), value)
    assert.deepEqual(verify(snapshot), value)
    for (const edit of [
      { stars: 126 },
      { inventory: 7 },
      { purchaseOffset: -6 },
      { giftCost: 0 },
      { furniture: ['mirror'] },
      { gardenItems: [] },
    ]) {
      assert.throws(() => verify({ ...snapshot, ...edit }))
    }
    assert.deepEqual(store.account(account), value)
    assert.equal(store.account({ id: 'new' }).canImport, false)
    assert.deepEqual(store.account(account), value)
    assert.equal(
      (await client.query("SELECT COUNT(*) FROM star_entries WHERE receipt='legacy'")).rows[0].count,
      '1',
    )
    assert.equal((await client.query('SELECT count(*) FROM parcels')).rows[0].count, '2')
    assert.equal(
      (
        await client.query(
          "SELECT has_table_privilege('diary_app','legacy.star_wallets','UPDATE') AS allowed",
        )
      ).rows[0].allowed,
      true,
    )
    console.log(
      'old schema upgrade twice, role grant, prior XP, purchased and gifted items, discount and history passed',
    )
  } finally {
    db.close()
  }
})
