import test from 'node:test'
import assert from 'node:assert/strict'
import { grow } from '../src/growth.ts'
import { invitation } from '../src/remember.ts'
import { species, defaultProfile } from '../src/pair.ts'
const day = '2026.12.14'
const entry = { kind: '일기', day, text: '캠핑장에서 모닥불을 봤어', author: 0, id: '1', time: '' }
const bear = defaultProfile('bear')
test('취향에 맞는 캠핑 일기는 성장에 따라 행동이 달라지고 힘든 날에는 위로한다', () => {
  const late = grow(bear, [entry], day, 10, [])
  assert.equal(invitation(entry, bear, grow(bear, [entry], day, 0, []), 0, 0).action, 'talk')
  assert.equal(invitation(entry, bear, late, 0, 0).action, 'hug')
  assert.equal(invitation({ ...entry, text: '캠핑장에서 힘들었어' }, bear, late, 0, 0).topic, '위로')
})
test('같은 추억이 캐릭터마다 다르게 쌓이고 각자 좋아하는 요리가 있다', () => {
  const all = species.map((s) => grow(defaultProfile(s), [entry], day, 2, []))
  assert.deepEqual(
    all.map((g) => g.points),
    [4, 3, 3, 3],
  )
  assert.equal(new Set(all.map((g) => g.recipe.id)).size, 4)
  assert.equal(new Set(all.map((g) => g.voice)).size, 4)
  assert.equal(all[0].action, 'sleep')
  assert.equal(
    grow(bear, [], day, 2, [{ recipeId: all[0].recipe.id }, { recipeId: all[1].recipe.id }]).points,
    4,
  )
})
test('미래와 약속 제외, 삭제와 성격 변경 반영, 성장 한도와 단계별 행동', () => {
  const later = [
    { ...entry, day: '2099.01.01' },
    { ...entry, kind: '약속' },
  ]
  const first = grow(bear, later, day, 0, [])
  assert.equal(first.source, undefined)
  assert.equal(first.points, 0)
  assert.notEqual(grow({ ...bear, personality: '활발한' }, [], day, 0, []).voice, first.voice)
  const stages = [0, 4, 12, 25, 180].map((n) => grow(bear, [], day, n, []))
  assert.deepEqual(
    stages.map((g) => g.action),
    ['talk', 'sleep', 'hug', 'kiss', 'kiss'],
  )
  assert.equal(stages.at(-1).progress, 1)
})
