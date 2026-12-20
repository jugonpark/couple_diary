import test from 'node:test'
import assert from 'node:assert/strict'
import { thought, suggest } from '../src/remember.ts'
import { defaultProfiles } from '../src/pair.ts'
import { mailPrefix } from '../src/garden/gardenVisit.ts'

const [a, b] = defaultProfiles()
const day = '2026.01.01'
const entry = { id: 'first', text: '오늘 너무 피곤했어', day, kind: '일기', author: 0, time: '12:00' }
test('편지는 본문 위주로 읽고 힘든 마음에는 위로를 우선한다', () => {
  const reply = thought({ ...entry, text: mailPrefix + '사랑\n힘들었는데 고마워' }, b)
  assert.equal(reply.action, 'hug')
  assert.equal(reply.topic, '위로')
  assert.equal(thought({ ...entry, text: '고마워' }, a).action, 'hold')
  assert.equal(thought({ ...entry, text: '드디어 합격했어' }, b).action, 'dance')
  assert.equal(thought({ ...entry, text: '분수 앞에서', kind: '사진' }, a).topic, '분수 앞 사진')
})
test('미래 기록과 약속을 건너뛰고 원본이 없어지면 새 데이트를 제안한다', () => {
  const list = [
    { ...entry, day: '2099.01.01' },
    { ...entry, kind: '약속' },
  ]
  assert.equal(suggest(list, day, b, 0, 0).memory, undefined)
  assert.equal(suggest([...list, entry], day, b, 0, 0).memory, entry)
  assert.equal(suggest([entry], day, b, 1, 0).memory, undefined)
  assert.equal(suggest([entry, { ...entry, id: 'second' }], day, b, 1, 0).memory.id, 'second')
  assert.equal(suggest([], day, b, 0, 0).action, 'walk')
})
