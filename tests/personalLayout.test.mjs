import { test } from 'node:test'
import assert from 'node:assert/strict'
import { changeHome, newHome } from '../src/home/home.ts'
import { positions } from '../src/shop/interior.ts'
import { initialYard, partitionYardPropsForTier, validateYardProps, yardDecorTierAt, yardPoint } from '../src/home/yard.ts'
import { yardCatalog } from '../src/shop/yardCatalog.ts'
import { snapshotLayout, applyLayout, yardPlan, interior } from '../src/home/personalLayout.ts'
import { publicRoom, guestHome } from '../src/spaces.ts'

test('private placement excludes personal data and cannot grant furniture',()=>{
  const local = {...newHome(),messages:[{text:'local'}],yard:1,marks:{local:3}}
  const lamp={item:'lamp',room:'living',x:0,z:0,turn:2}
  const value=snapshotLayout({...local,places:[...positions(local),lamp],theme:'mint'},'home')
  assert.deepEqual(Object.keys(value).sort(),['expanded','layout','places','theme'])
  const snapshot={home:{version:3,value},yard:null}
  assert.throws(()=>applyLayout(local,'home',snapshot,[]),/보유/)
  const next=applyLayout(local,'home',snapshot,['lamp'])
  assert.equal(next.yard,1)
  assert.equal(next.messages,local.messages)
  assert.equal(next.marks,local.marks)
  assert.equal(next.theme,'mint')
  assert.equal(local.theme,'peach')
  assert.equal(next.places.at(-1).item,'lamp')
})

test('yard restore preserves home and rejects malformed coordinates',()=>{
  const home={...newHome(),theme:'violet',revision:4,yardRevision:9}
  const value=snapshotLayout({...home,yard:9,yardSpots:initialYard},'yard')
  const saved={home:null,yard:{version:3,value}}
  const next=applyLayout(home,'yard',saved,[])
  assert.equal(next.theme,'violet')
  assert.equal(next.revision,4)
  assert.equal(next.yardRevision,10)
  assert.equal(next.yard,9)
  assert.deepEqual(next.yardSpots,initialYard)
  value.yardSpots[0].turn=88
  assert.throws(()=>applyLayout(home,'yard',saved,[]),/회전/)
})

test('islandTier cannot be spoofed via layout save or restore and yardProps enforces unique id & ownership', () => {
  const baseYard = {
    yard: 3,
    yardSpots: initialYard,
    yardProps: [{ id: 'p-1', item: 'woodenBench', owner: 'personal', x: -5.2, z: 12.2, turn: 1 }],
  }
  assert.throws(() => yardPlan({ ...baseYard, islandTier: 3 }), /섬 확장 단계/)
  // yardProps: null and yardInventory: null must be rejected (only explicit [] clears)
  assert.throws(() => yardPlan({ ...baseYard, yardProps: null }), /마당 배치 소품 목록/)
  assert.throws(() => yardPlan({ ...baseYard, yardInventory: null }), /마당 보관함/)
  // Interior projection strips islandTier so restored homes can still save indoor layouts cleanly
  const cleanHome = interior({ ...newHome(), islandTier: 3, theme: 'mint' })
  assert.equal(cleanHome.theme, 'mint')
  assert.equal('islandTier' in cleanHome, false)
  // Unregistered catalog item and higher-tier item rejected on Tier 1
  assert.throws(
    () =>
      yardPlan({
        ...baseYard,
        yardProps: [{ id: 'bad-id', item: 'unknownMagicProp', owner: 'personal', x: -5.2, z: 12.2, turn: 0 }],
      }),
    /등록되지 않은/,
  )
  assert.throws(
    () =>
      yardPlan({
        ...baseYard,
        yardProps: [{ id: 't3-tent', item: 'campTent', owner: 'personal', x: -5.2, z: 12.2, turn: 0 }],
      }),
    /3단계/,
  )
  // Rotation-aware footprint collision: two woodenBenches (w=1.4, d=0.65) at dx=1.15 collide at turn=0, fit at turn=1!
  assert.throws(
    () =>
      validateYardProps(
        [
          { id: 'b-1', item: 'woodenBench', owner: 'personal', x: -6.0, z: 12.4, turn: 0 },
          { id: 'b-2', item: 'woodenBench', owner: 'personal', x: -4.85, z: 12.4, turn: 0 },
        ],
        { tier: 1, expectedOwner: 'personal' },
      ),
    /거리를 두어/,
  )
  assert.equal(
    validateYardProps(
      [
        { id: 'b-1', item: 'woodenBench', owner: 'personal', x: -6.0, z: 12.4, turn: 1 },
        { id: 'b-2', item: 'woodenBench', owner: 'personal', x: -4.85, z: 12.4, turn: 1 },
      ],
      { tier: 1, expectedOwner: 'personal' },
    ).length,
    2,
  )
  // Full-footprint protected walkway check: bench (w=1.4) at x=1.45 extends to x=0.75 (<1.05 walkway) -> REJECTED at turn=0, ALLOWED at turn=1!
  assert.throws(
    () =>
      validateYardProps(
        [{ id: 'walk-encroach', item: 'woodenBench', owner: 'personal', x: 1.45, z: 12.4, turn: 0 }],
        { tier: 1, expectedOwner: 'personal' },
      ),
    /길과 나무를 피해/,
  )
  assert.equal(
    validateYardProps(
      [{ id: 'walk-clear', item: 'woodenBench', owner: 'personal', x: 1.45, z: 12.4, turn: 1 }],
      { tier: 1, expectedOwner: 'personal' },
    ).length,
    1,
  )
  // Duplicate id rejected
  assert.throws(
    () =>
      yardPlan({
        ...baseYard,
        yardProps: [
          { id: 'dup', item: 'woodenBench', owner: 'personal', x: -5.2, z: 12.2, turn: 0 },
          { id: 'dup', item: 'stoneLantern', owner: 'personal', x: -3.2, z: 12.5, turn: 0 },
        ],
      }),
    /이미 배치된/,
  )
  // Mismatched ownership rejected in personal space
  assert.throws(
    () =>
      yardPlan({
        ...baseYard,
        yardProps: [{ id: 'p-2', item: 'woodenBench', owner: 'shared', x: -5.2, z: 12.2, turn: 0 }],
      }),
    /소유권/,
  )
  // Exceeding tier-1 limit (6) rejected
  const seven = Array.from({ length: 7 }, (_, i) => ({
    id: 'prop-' + i,
    item: 'stoneLantern',
    owner: 'personal',
    x: -7.5 + (i % 4) * 1.6,
    z: 12.5 + Math.floor(i / 4) * 1.6,
    turn: 0,
  }))
  assert.throws(() => validateYardProps(seven, { tier: 1, expectedOwner: 'personal' }), /최대 6개/)
  assert.equal(validateYardProps(seven, { tier: 2, expectedOwner: 'personal' }).length, 7)

  // Public visit strips owner and uses server-authoritative tier
  const pub = publicRoom({ ...newHome(), ...baseYard, islandTier: 3 }, 1)
  assert.equal(pub.islandTier, 1)
  assert.equal(pub.yardProps.length, 1)
  assert.equal('owner' in pub.yardProps[0], false)
  assert.equal('yardInventory' in pub, false)
  const guest = guestHome(pub)
  assert.equal(guest.islandTier, 1)
  assert.equal(guest.yardProps.length, 1)

  // Shared house changeHome rejects unowned IDs, enforces 'shared' ownership, stows on remove, re-places from inventory, and checks revision
  assert.throws(
    () =>
      changeHome(
        newHome(),
        { type: 'yardProp', op: 'place', prop: { id: 'unowned-mint', item: 'woodenBench', x: -5.2, z: 12.2, turn: 0 }, revision: 0 },
        0,
        1000,
        [],
        true,
      ),
    /보유한 마당 소품만/,
  )
  const ownedSharedHome = {
    ...newHome(),
    yardInventory: [{ id: 's-1', item: 'woodenBench', owner: 'shared' }],
  }
  const first = changeHome(
    ownedSharedHome,
    { type: 'yardProp', op: 'place', prop: { id: 's-1', item: 'woodenBench', x: -5.2, z: 12.2, turn: 0 }, revision: 0 },
    0,
    1000,
    [],
    true,
  ).home
  assert.equal(first.yardProps[0].owner, 'shared')
  assert.equal(first.yardRevision, 1)
  assert.throws(
    () =>
      changeHome(
        first,
        { type: 'yardProp', op: 'place', prop: { id: 's-1', item: 'woodenBench', x: 5.2, z: 12.2, turn: 0 }, revision: 1 },
        1,
        2000,
        [],
        true,
      ),
    /이미 배치된/,
  )
  assert.throws(
    () =>
      changeHome(
        first,
        { type: 'yardProp', op: 'remove', id: 's-1', revision: 0 },
        1,
        2000,
        [],
        true,
      ),
    /마당이 바뀌었어요/,
  )
  // Legacy starter prop cannot be moved on top of an existing yardProp
  assert.throws(
    () =>
      changeHome(
        first,
        { type: 'yard', index: 0, spot: { x: -5.2, z: 12.2, turn: 0 }, revision: 1 },
        0,
        2100,
        [],
        true,
      ),
    /거리를 두어/,
  )
  // Move command cannot mutate item type of an existing yardProp
  assert.throws(
    () =>
      changeHome(
        first,
        { type: 'yardProp', op: 'move', prop: { id: 's-1', item: 'stoneLantern', x: -4.2, z: 13.0, turn: 1 }, revision: 1 },
        0,
        2200,
        [],
        true,
      ),
    /종류/,
  )
  // Moving with the same item type succeeds
  const moved = changeHome(
    first,
    { type: 'yardProp', op: 'move', prop: { id: 's-1', item: 'woodenBench', x: -4.2, z: 13.0, turn: 2 }, revision: 1 },
    0,
    2300,
    [],
    true,
  ).home
  assert.equal(moved.yardProps[0].item, 'woodenBench')
  assert.equal(moved.yardProps[0].x, -4.2)
  assert.equal(moved.yardProps[0].turn, 2)

  // Stowing (remove) preserves item in yardInventory, and re-placing moves it back out without duplication
  const stowed = changeHome(
    moved,
    { type: 'yardProp', op: 'remove', id: 's-1', revision: 2 },
    0,
    2400,
    [],
    true,
  ).home
  assert.equal(stowed.yardProps.length, 0)
  assert.deepEqual(stowed.yardInventory, [{ id: 's-1', item: 'woodenBench', owner: 'shared' }])
  const replaced = changeHome(
    stowed,
    { type: 'yardProp', op: 'place', prop: { id: 's-1', item: 'woodenBench', x: -5.0, z: 12.6, turn: 1 }, revision: 3 },
    0,
    2500,
    [],
    true,
  ).home
  assert.equal(replaced.yardProps.length, 1)
  assert.equal(replaced.yardProps[0].id, 's-1')
  assert.equal(replaced.yardInventory.length, 0)
})

test('3-stage island zones keep movement open while gating decoratable areas by tier', () => {
  // Movement remains open across all outer/coastal lawns even at Tier 1
  assert.equal(yardPoint(-11.2, 11.2), true)
  assert.equal(yardPoint(-4.8, 17.2), true)
  assert.equal(yardPoint(-10.5, 0), true)

  // Decoratable zone tiers match 1/2/3 boundaries while protecting walkways & pier
  assert.equal(yardDecorTierAt(0, 10), null)
  assert.equal(yardDecorTierAt(-6, 9), null)
  assert.equal(yardDecorTierAt(-5.4, 12.6), 1)
  assert.equal(yardDecorTierAt(-11.2, 11.2), 2)
  assert.equal(yardDecorTierAt(11.2, 11.2), 2)
  assert.equal(yardDecorTierAt(-4.8, 17.2), 3)
  assert.equal(yardDecorTierAt(-10.5, 0), 3)

  const tier2Prop = [{ id: 'garden-bed-1', item: 'herbPlanter', owner: 'personal', x: -11.2, z: 11.2, turn: 0 }]
  const tier3DeckProp = [{ id: 'camp-chair-1', item: 'beachLounger', owner: 'personal', x: -4.8, z: 17.2, turn: 0 }]
  const tier3NorthProp = [{ id: 'north-lamp-1', item: 'stoneLantern', owner: 'personal', x: -10.5, z: 0, turn: 0 }]

  // Tier 1 rejects Tier 2 and Tier 3 placements
  assert.throws(() => validateYardProps(tier2Prop, { tier: 1, expectedOwner: 'personal' }), /2단계/)
  assert.throws(() => validateYardProps(tier3DeckProp, { tier: 1, expectedOwner: 'personal' }), /3단계/)
  assert.throws(() => validateYardProps(tier3NorthProp, { tier: 1, expectedOwner: 'personal' }), /3단계/)

  // Tier 2 allows Tier 2 placement, still rejects Tier 3
  assert.equal(validateYardProps(tier2Prop, { tier: 2, expectedOwner: 'personal' }).length, 1)
  assert.throws(() => validateYardProps(tier3DeckProp, { tier: 2, expectedOwner: 'personal' }), /3단계/)

  // Tier 3 unlocks south deck/camping and north coastal side lawns
  assert.equal(validateYardProps(tier3DeckProp, { tier: 3, expectedOwner: 'personal' }).length, 1)
  assert.equal(validateYardProps(tier3NorthProp, { tier: 3, expectedOwner: 'personal' }).length, 1)
})

test('yardCatalog defines tiered props and locked-zone migration stows props cleanly into yardInventory', () => {
  assert.equal(yardCatalog.length, 9)
  assert.equal(new Set(yardCatalog.map((c) => c.id)).size, 9)
  assert.ok(yardCatalog.some((c) => c.tier === 1) && yardCatalog.some((c) => c.tier === 2) && yardCatalog.some((c) => c.tier === 3))

  const mixed = [
    { id: 'ok-t1', item: 'woodenBench', owner: 'personal', x: -5.4, z: 12.6, turn: 0 },
    { id: 'locked-t2', item: 'herbPlanter', owner: 'personal', x: -11.2, z: 11.2, turn: 0 },
    { id: 'locked-t3', item: 'campTent', owner: 'personal', x: -4.8, z: 17.2, turn: 0 },
  ]
  const { active, stowed } = partitionYardPropsForTier(mixed, 1)
  assert.equal(active.length, 1)
  assert.equal(active[0].id, 'ok-t1')
  assert.equal(stowed.length, 2)

  // applyLayout on Tier 1 keeps active props AND preserves locked-zone props in yardInventory (survives re-snapshot!)
  const restored = applyLayout(
    newHome(),
    'yard',
    {
      home: null,
      yard: { version: 4, value: { yard: 3, yardSpots: initialYard, yardProps: mixed } },
      islandTier: 1,
    },
    [],
  )
  assert.equal(restored.islandTier, 1)
  assert.equal(restored.yardProps.length, 1)
  assert.equal(restored.yardProps[0].id, 'ok-t1')
  assert.equal(restored.yardInventory.length, 2)
  assert.deepEqual(
    restored.yardInventory.map((s) => s.id).sort(),
    ['locked-t2', 'locked-t3'],
  )
  // Re-snapshotting after restore preserves yardInventory cleanly without data loss
  const resaved = snapshotLayout(restored, 'yard')
  assert.equal(resaved.yardInventory.length, 2)
})
