import test from 'node:test'
import assert from 'node:assert/strict'
import {
  canWalk,
  decodeStep,
  encodeStep,
  isPointFree,
  resolveRoleLocation,
  resolveSpawn,
  INDOOR_Z_LIMIT,
} from '../src/home/homeZone.ts'
import { walkTo } from '../src/home/houseWalk.ts'
import { newHome, changeHome } from '../src/home/home.ts'
import { initialYard, yardStop } from '../src/home/yard.ts'

test('canWalk enforces strict indoor/outdoor boundary at z = 3.25 and expanded room/yard limits', () => {
  assert.equal(canWalk('indoor', 'living', { x: 0, z: INDOOR_Z_LIMIT }, false), true)
  assert.equal(canWalk('indoor', 'living', { x: 8, z: 0 }, false), true)
  assert.equal(canWalk('indoor', 'living', { x: 8.3, z: 0 }, false), false)
  assert.equal(canWalk('indoor', 'living', { x: 0, z: 3.26 }, false), false)
  assert.equal(canWalk('outdoor', 'living', { x: 0, z: 3.25 }, false), false)
  assert.equal(canWalk('outdoor', 'living', { x: 0, z: 3.5 }, false), true)
  assert.equal(canWalk('outdoor', 'living', { x: 0.68, z: 5.25 }, false), true)
  assert.equal(canWalk('outdoor', 'living', { x: 2.2, z: 5.25 }, false), false)
  assert.equal(canWalk('outdoor', 'living', { x: 6.5, z: 5.25 }, false), true)
  assert.equal(canWalk('outdoor', 'living', { x: -10.5, z: 0 }, false), true)
  assert.equal(canWalk('outdoor', 'living', { x: 10.5, z: -2.5 }, false), true)
  assert.equal(canWalk('outdoor', 'living', { x: -10.5, z: -7.5 }, false), false)
  assert.equal(canWalk('outdoor', 'living', { x: 13.5, z: 10 }, false), true)
  assert.equal(canWalk('outdoor', 'living', { x: -13.5, z: 10 }, false), true)
  assert.equal(canWalk('outdoor', 'living', { x: 16.5, z: 10 }, false), false)
  assert.equal(canWalk('outdoor', 'living', { x: 0, z: 17.75 }, false), true)
  assert.equal(canWalk('outdoor', 'living', { x: 0, z: 20.5 }, false), true)
  assert.equal(canWalk('outdoor', 'living', { x: 0, z: 20.6 }, false), false)
  assert.equal(canWalk('indoor', 'bedroom', { x: 0, z: 0 }, false), false)
  assert.equal(canWalk('indoor', 'bedroom', { x: 0, z: 0 }, true), true)
  assert.equal(canWalk('outdoor', 'bedroom', { x: 0, z: 6 }, true), false)
  assert.equal(canWalk('indoor', 'living', { x: Number.NaN, z: 0 }, true), false)
  assert.equal(canWalk('outdoor', 'living', { x: 0, z: Number.POSITIVE_INFINITY }, true), false)
})

test('encodeStep and decodeStep preserve schema compatibility and legacy yard steps', () => {
  const outStep = encodeStep({ zone: 'outdoor', room: 'living', x: -0.5, z: 5.25 })
  assert.deepEqual(outStep, { type: 'step', room: 'living', x: -0.5, z: 5.25 })
  assert.deepEqual(decodeStep(outStep, false), { zone: 'outdoor', room: 'living', x: -0.5, z: 5.25 })

  const inStep = encodeStep({ zone: 'indoor', room: 'bedroom', x: -1.5, z: 1.25 })
  assert.deepEqual(decodeStep(inStep, true), { zone: 'indoor', room: 'bedroom', x: -1.5, z: 1.25 })
  assert.equal(decodeStep(inStep, false), null)
  assert.equal(decodeStep({ room: 'living', x: Number.NaN, z: 0 }, true), null)
  assert.equal(decodeStep({ room: 'kitchen', x: 0, z: 5 }, true), null)
})

test('resolveRoleLocation prioritizes valid step, then active furniture room, then living', () => {
  const base = newHome()
  assert.deepEqual(resolveRoleLocation(base, 0), { zone: 'indoor', room: 'living' })

  const withYardStep = { ...base, steps: { 0: { room: 'living', x: 0, z: 6.2 } } }
  assert.deepEqual(resolveRoleLocation(withYardStep, 0), { zone: 'outdoor', room: 'living' })

  const expanded = changeHome(base, { type: 'expand' }, 0, 1000).home
  const sleeping = { ...expanded, activities: ['bed', 'auto'] }
  assert.deepEqual(resolveRoleLocation(sleeping, 0), { zone: 'indoor', room: 'bedroom' })

  const raining = { ...expanded, activities: ['rain', 'auto'] }
  assert.deepEqual(resolveRoleLocation(raining, 0), { zone: 'indoor', room: 'living' })

  // Watching TV must resolve to whichever room currently holds the sofa (windowSeat), e.g. bedroom!
  const sofaInBedroom = {
    ...expanded,
    places: (expanded.places ?? []).map((p) => (p.item === 'windowSeat' ? { ...p, room: 'bedroom' } : p)),
    activities: ['tv', 'tv'],
  }
  assert.deepEqual(resolveRoleLocation(sofaInBedroom, 0), { zone: 'indoor', room: 'bedroom' })
  assert.deepEqual(resolveRoleLocation(sofaInBedroom, 1), { zone: 'indoor', room: 'bedroom' })
})

test('resolveSpawn avoids rotated furniture, initial mailbox, active yard props, and partner overlap', () => {
  const home = newHome()
  // Initial mailbox (1.69, 4.57) must not block outdoor spawn at (±0.5, 5.25)
  const out0 = resolveSpawn({ zone: 'outdoor', room: 'living' }, 0, home)
  assert.ok(out0)
  assert.equal(out0.zone, 'outdoor')
  assert.equal(out0.z, 5.25)

  // Simultaneous partner arrival picks separate non-overlapping spot
  const out1 = resolveSpawn({ zone: 'outdoor', room: 'living' }, 1, home, { otherPoint: out0 })
  assert.ok(out1)
  assert.ok(Math.hypot(out1.x - out0.x, out1.z - out0.z) >= 0.48)

  // Rotated furniture blocking primary indoor door spawn triggers deterministic safe grid fallback
  const blocked = {
    ...home,
    places: [
      { item: 'bed', room: 'living', x: 0, z: 2.5, turn: 1 },
    ],
  }
  const safeIn = resolveSpawn({ zone: 'indoor', room: 'living' }, 0, blocked)
  assert.ok(safeIn)
  assert.equal(safeIn.zone, 'indoor')
  assert.equal(isPointFree({ zone: 'indoor', room: 'living' }, safeIn, blocked), true)

  // Mailbox initial spot itself stays outside central walkway
  assert.deepEqual(initialYard[1], { x: 1.69, z: 4.57, turn: 0 })
})

test('walkTo isolates indoor and outdoor pathfinding so characters never cross z = 3.25', () => {
  const goalOut = { item: 'stove', room: 'living', x: 0, z: 10, turn: 0 }
  const indoorRoute = walkTo([], goalOut, [0, 2.5], 1, true, 'indoor')
  assert.ok(indoorRoute.length > 0)
  for (const [, z] of indoorRoute) {
    assert.ok(z <= INDOOR_Z_LIMIT, `indoor route leaked past 3.25: ${z}`)
  }

  const goalIn = { item: 'stove', room: 'living', x: 0, z: 0, turn: 0 }
  const outdoorRoute = walkTo([], goalIn, [0, 6], 1, true, 'outdoor')
  assert.ok(outdoorRoute.length > 0)
  for (const [, z] of outdoorRoute) {
    assert.ok(z > INDOOR_Z_LIMIT, `outdoor route leaked into indoor: ${z}`)
  }

  // Yard stops (꽃길, 소풍 언덕, 선착장) stay reachable in outdoor zone
  assert.equal(yardStop(-6, 9), 0)
  assert.equal(yardStop(5.5, 10), 1)
  assert.equal(yardStop(0, 19.5), 2)
})

test('furniture activity clears manual step so character moves to furniture seat instead of entrance door', () => {
  const base = newHome()
  const atDoor = changeHome(base, { type: 'step', room: 'living', x: -0.5, z: 2.95 }, 0, 1000).home
  assert.equal(atDoor.steps?.[0]?.z, 2.95)
  const onSofa = changeHome(atDoor, { type: 'act', value: 'windowSeat' }, 0, 2000).home
  assert.equal(onSofa.activities[0], 'windowSeat')
  assert.equal(onSofa.steps?.[0], undefined)
  assert.deepEqual(resolveRoleLocation(onSofa, 0), { zone: 'indoor', room: 'living' })
})

test('room move followed by furniture activity in another room preserves activity and resolves to target room', () => {
  const expanded = changeHome(newHome(), { type: 'expand' }, 0, 1000).home
  const inBedroom = changeHome(expanded, { type: 'step', room: 'bedroom', x: 3.6, z: 0.12 }, 0, 2000).home
  assert.deepEqual(resolveRoleLocation(inBedroom, 0), { zone: 'indoor', room: 'bedroom' })
  // Activate sofa (located in living) after stepping into bedroom: activity must persist and resolve to living!
  const onSofa = changeHome(inBedroom, { type: 'act', value: 'windowSeat' }, 0, 3000).home
  assert.equal(onSofa.activities[0], 'windowSeat')
  assert.equal(onSofa.steps?.[0], undefined)
  assert.deepEqual(resolveRoleLocation(onSofa, 0), { zone: 'indoor', room: 'living' })
  // Activate bed (located in bedroom) after stepping into kitchen: activity must persist and resolve to bedroom!
  const inKitchen = changeHome(onSofa, { type: 'step', room: 'kitchen', x: -3.6, z: 0.12 }, 0, 4000).home
  const onBed = changeHome(inKitchen, { type: 'act', value: 'bed' }, 0, 5000).home
  assert.equal(onBed.activities[0], 'bed')
  assert.equal(onBed.steps?.[0], undefined)
  assert.deepEqual(resolveRoleLocation(onBed, 0), { zone: 'indoor', room: 'bedroom' })
})

test('room-to-room door transitions spawn right inside the connected door of the destination room', () => {
  const expanded = changeHome(newHome(), { type: 'expand' }, 0, 1000).home
  const toBed = resolveSpawn({ zone: 'indoor', room: 'bedroom' }, 0, expanded, { fromRoom: 'living' })
  assert.ok(toBed && toBed.x > 6 && Math.abs(toBed.z + 0.28) < 0.5)
  const toKitchen = resolveSpawn({ zone: 'indoor', room: 'kitchen' }, 0, expanded, { fromRoom: 'living' })
  assert.ok(toKitchen && toKitchen.x < -6 && Math.abs(toKitchen.z + 0.28) < 0.5)
  const bedToLiving = resolveSpawn({ zone: 'indoor', room: 'living' }, 0, expanded, { fromRoom: 'bedroom' })
  assert.ok(bedToLiving && bedToLiving.x < -6 && Math.abs(bedToLiving.z + 0.28) < 0.5)
  const kitToLiving = resolveSpawn({ zone: 'indoor', room: 'living' }, 0, expanded, { fromRoom: 'kitchen' })
  assert.ok(kitToLiving && kitToLiving.x > 6 && Math.abs(kitToLiving.z + 0.28) < 0.5)
})

test('server changeHome rejects outdoor side-lawn coordinates for bedroom and kitchen', () => {
  const expanded = changeHome(newHome(), { type: 'expand' }, 0, 1000).home
  // Outdoor northwest/northeast side lawn is valid ONLY in living (outdoor), NEVER in bedroom/kitchen!
  assert.throws(() => changeHome(expanded, { type: 'step', room: 'bedroom', x: -10.5, z: 0 }, 0, 2000))
  assert.throws(() => changeHome(expanded, { type: 'step', room: 'kitchen', x: 10.5, z: -2.5 }, 0, 2000))
  assert.throws(() => changeHome(expanded, { type: 'step', room: 'bedroom', x: 10.5, z: 5.25 }, 0, 2000))
  // Valid outdoor side-lawn step in living resolves to outdoor zone
  const outside = changeHome(expanded, { type: 'step', room: 'living', x: -10.5, z: 0 }, 0, 3000).home
  assert.deepEqual(resolveRoleLocation(outside, 0), { zone: 'outdoor', room: 'living' })
})
