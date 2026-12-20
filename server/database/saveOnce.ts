import { digest } from '../accounts.ts'
import type { GameDB } from './postgres.ts'
import type { PhotoStorage } from './photoStorage.ts'
import type { RequestData } from '../../src/pair.ts'

type Save = RequestData & { visibility?: 'private' | 'shared' }

// Only a committed request counts. A retry returns the current room snapshot.
export function saveOnce(
  db: GameDB,
  photos: PhotoStorage,
  room: string,
  actor: string,
  input: Save,
  apply: (save: PhotoStorage['save']) => void,
) {
  const { requestId, action, entry, id, visibility, eventId, space } = input
  if (requestId !== undefined && (typeof requestId !== 'string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(requestId)))
    throw Error('저장 요청 번호를 확인해 주세요.')
  withPhotoTransaction(db, photos, (save) => {
    let fresh = true
    if (requestId) {
      const fingerprint = digest(JSON.stringify([room, actor, action, id, visibility, eventId, entry, space]))
      fresh = !!db
        .prepare('INSERT INTO save_receipts(request_id,fingerprint) VALUES(?,?) ON CONFLICT DO NOTHING')
        .run(requestId, fingerprint).changes
      if (
        !fresh &&
        db.prepare('SELECT fingerprint FROM save_receipts WHERE request_id=?').get(requestId)?.fingerprint !==
          fingerprint
      )
        throw Error('기존 저장 요청과 내용이 달라요. 다시 확인해 주세요.')
    }
    if (fresh) apply(save)
  })
}

export function withPhotoTransaction<T>(
  db: GameDB,
  photos: PhotoStorage,
  apply: (save: PhotoStorage['save']) => T,
) {
  let created: string | null = null
  let committing = false
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = apply((image) => {
      if (created) throw Error('한 번에 사진 한 장만 저장할 수 있어요.')
      created = photos.save(image)
      return created
    })
    committing = true
    db.exec('COMMIT')
    return result
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK')
    // If COMMIT lost its response the original may already reference this file.
    if (created && !committing) photos.remove(created)
    throw error
  }
}
