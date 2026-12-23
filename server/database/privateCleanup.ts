import { readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PhotoStorage } from './photoStorage.ts'
import type { GameDB } from './postgres.ts'

// Persist the intent before COMMIT. A rollback leaves a referenced file, never a deletion permit.
const marker = /^\.remove-([a-f0-9]{64})\.job$/
const key = /^file:[a-zA-Z0-9_-]+\.webp$/
const pathFor = (dir: string, job: string) => join(dir, '.remove-' + job + '.job')

export function stageRemoval(photos: PhotoStorage, job: string, image: string | null) {
  if (!photos.uploadsDir || !image?.startsWith('file:')) return
  if (!key.test(image)) throw Error('사진 저장 키를 확인해 주세요.')
  try {
    writeFileSync(pathFor(photos.uploadsDir,job), image, { mode:0o600, flush:true })
  } catch {
    throw Error('사진 정리 요청을 저장할 수 없어요. 다시 시도해 주세요.')
  }
}

export function finishRemoval(db: GameDB, photos: PhotoStorage, job: string, image?: string | null) {
  const path = photos.uploadsDir && pathFor(photos.uploadsDir,job)
  try {
    if (path && !image?.startsWith('data:')) {
      try {
        image = readFileSync(path,'utf8')
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return false
        throw e
      }
      if (!key.test(image)) throw Error()
    }
    if (!image) return false
    if (db.isTransaction) throw Error()
    const referenced = db.prepare('SELECT 1 FROM entries WHERE image=? LIMIT 1').get(image)
    if (!referenced && photos.remove(image) === 'failed') throw Error()
    if (path && key.test(image)) unlinkSync(path)
    return false
  } catch {
    console.warn('private photo cleanup pending', job.slice(0,12))
    return true
  }
}

export function retryRemovals(db: GameDB, photos: PhotoStorage) {
  if (!photos.uploadsDir) return
  try {
    for (const name of readdirSync(photos.uploadsDir)) {
      const match = marker.exec(name)
      if (match) finishRemoval(db,photos,match[1])
    }
  } catch {
    console.warn('private photo cleanup scan failed')
  }
}
