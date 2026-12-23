import { validProfile, type Profile } from '../src/pair.ts'
import type { GameDB } from './database/postgres.ts'

export const characterSlot = '__lastCharacterV1'

// Called inside the leave transaction, before the seat is detached.
export function rememberCharacter(db: GameDB, id: string, member: string, room: string) {
  const seat = db.prepare('SELECT first,second,role FROM rooms WHERE id=?').get(room)
  const firstRole = Number(seat?.role)
  const role = seat?.first === member ? firstRole : seat?.second === member ? 1 - firstRole : null
  if (role === null) return
  const profile = db
    .prepare('SELECT species,nickname,personality FROM profiles WHERE room=? AND member=?')
    .get(room, role) as Profile | undefined
  if (!validProfile(profile)) return
  db.prepare('INSERT INTO user_spaces(owner_id) VALUES(?) ON CONFLICT(owner_id) DO NOTHING').run(id)
  const raw = db.prepare('SELECT home_data FROM user_spaces WHERE owner_id=?').get(id)!.home_data as string
  const fields = JSON.parse(raw)
  if (!fields || typeof fields !== 'object' || Array.isArray(fields))
    throw Error('개인 공간을 확인해 주세요.')
  const next = JSON.stringify({ ...fields, [characterSlot]: { role, profile } })
  if (
    !db.prepare('UPDATE user_spaces SET home_data=? WHERE owner_id=? AND home_data=?').run(next, id, raw)
      .changes
  )
    throw Error('개인 공간이 바뀌었어요. 다시 시도해 주세요.')
}
