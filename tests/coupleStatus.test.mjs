import test from 'node:test'
import assert from 'node:assert/strict'
import { bondProgress, coupleDay, partnerStatus } from '../src/coupleStatus.ts'

test('커플 친밀도는 하트 세 개마다 레벨이 오르고 마지막 단계에서 유지된다', () => {
  assert.equal(bondProgress(0).remaining, 3)
  assert.equal(bondProgress(2).filled, 2)
  assert.equal(bondProgress(3).level, 2)
  assert.equal(bondProgress(3).filled, 0)
  assert.equal(bondProgress(12).remaining, 0)
  assert.equal(bondProgress(99).level, 5)
})
test('기념일 나무의 시작일을 한국 날짜 기준 첫날로 계산한다', () => {
  const now = Date.parse('2026-12-15T15:00:00Z')
  assert.equal(coupleDay(undefined, now), null)
  assert.equal(coupleDay('2026-12-17', now), null)
  assert.equal(coupleDay('2026-12-16', now), 1)
  assert.equal(coupleDay('2026-12-15', now), 2)
})
test('접속이 끊기면 마지막으로 본 활동을 현재 상태로 표시하지 않는다', () => {
  const pair = { online: true, partnerWalking: true }
  assert.equal(partnerStatus(pair, false), '산책 중')
  assert.equal(partnerStatus(pair, true), '연결 확인 중')
  assert.equal(partnerStatus({ ...pair, online: false }, false), '오프라인')
})
