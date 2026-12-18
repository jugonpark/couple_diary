import { mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'

const DATA_URL_PREFIX = 'data:image/webp;base64,'
const FILE_KEY_PREFIX = 'file:'
const SAFE_KEY = /^[a-zA-Z0-9_-]+\.webp$/

export type PhotoStorage = {
  save(image: string | null | undefined): string | null
  read(stored: string | null | undefined): Buffer | null
  remove(stored: string | null | undefined): void
  uploadsDir: string | null
}

export function createPhotoStorage(dbFile: string, customDir?: string): PhotoStorage {
  const isMemory = dbFile === ':memory:' && !customDir
  const uploadsDir = isMemory ? null : resolve(customDir ?? join(dirname(resolve(dbFile)), 'uploads'))
  const memoryStore = new Map<string, Buffer>()

  if (uploadsDir) {
    mkdirSync(uploadsDir, { recursive: true })
  }

  function save(image: string | null | undefined): string | null {
    if (!image) return null
    if (image.startsWith(FILE_KEY_PREFIX)) {
      const name = image.slice(FILE_KEY_PREFIX.length)
      if (!SAFE_KEY.test(name)) throw Error('사진 파일 형식을 확인해 주세요.')
      return image
    }
    if (!image.startsWith(DATA_URL_PREFIX)) return image
    const raw = Buffer.from(image.slice(DATA_URL_PREFIX.length), 'base64')
    const filename = `${randomUUID()}.webp`
    if (uploadsDir) {
      writeFileSync(join(uploadsDir, filename), raw)
    } else {
      memoryStore.set(filename, raw)
    }
    return FILE_KEY_PREFIX + filename
  }

  function read(stored: string | null | undefined): Buffer | null {
    if (!stored || typeof stored !== 'string') return null
    if (stored.startsWith(DATA_URL_PREFIX)) {
      return Buffer.from(stored.slice(DATA_URL_PREFIX.length), 'base64')
    }
    if (stored.startsWith(FILE_KEY_PREFIX)) {
      const filename = stored.slice(FILE_KEY_PREFIX.length)
      if (!SAFE_KEY.test(filename)) return null
      if (uploadsDir) {
        try {
          return readFileSync(join(uploadsDir, filename))
        } catch {
          return null
        }
      }
      return memoryStore.get(filename) ?? null
    }
    return null
  }

  function remove(stored: string | null | undefined): void {
    if (!stored || !stored.startsWith(FILE_KEY_PREFIX)) return
    const filename = stored.slice(FILE_KEY_PREFIX.length)
    if (!SAFE_KEY.test(filename)) return
    if (uploadsDir) {
      try {
        unlinkSync(join(uploadsDir, filename))
      } catch {
        // Ignore already-deleted files
      }
    } else {
      memoryStore.delete(filename)
    }
  }

  return { save, read, remove, uploadsDir }
}
