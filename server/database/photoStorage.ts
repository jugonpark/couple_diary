import { mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { HttpError } from '../accounts.ts'
import { dirname, join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'

const DATA_URL_PREFIX = 'data:image/webp;base64,'
const FILE_KEY_PREFIX = 'file:'
const SAFE_KEY = /^[a-zA-Z0-9_-]+\.webp$/

export type PhotoStorage = {
  save(image: string | null | undefined): string | null
  read(stored: string | null | undefined): Buffer | null
  remove(stored: string | null | undefined): 'removed' | 'missing' | 'failed'
  uploadsDir: string | null
}

// 240000 characters including the data URL prefix, as in validEntry.
export const maxPhotoBytes = 179982
function decode(image: string) {
  const invalid = new HttpError('올바른 WebP 사진을 선택해 주세요.')
  if (!image.startsWith(DATA_URL_PREFIX)) throw invalid
  if (image.length > 240000) throw new HttpError('사진 한 장의 용량을 줄여 주세요.', 413)
  const payload = image.slice(DATA_URL_PREFIX.length)
  const data = Buffer.from(payload, 'base64')
  if (
    data.length < 20 ||
    data.length > maxPhotoBytes ||
    data.toString('base64') !== payload ||
    data.toString('latin1', 0, 4) !== 'RIFF' ||
    data.readUInt32LE(4) !== data.length - 8 ||
    data.toString('latin1', 8, 12) !== 'WEBP'
  )
    throw invalid
  let frame = false
  for (let pos = 12; pos < data.length;) {
    if (pos + 8 > data.length) throw invalid
    const tag = data.toString('latin1', pos, pos + 4)
    const size = data.readUInt32LE(pos + 4)
    pos += 8
    if (pos + size + (size % 2) > data.length) throw invalid
    if (tag === 'VP8 ' || tag === 'VP8L') {
      if (
        frame ||
        (tag === 'VP8 '
          ? size <= 10 || data.readUIntLE(pos + 3, 3) !== 0x2a019d
          : size <= 5 || data[pos] !== 0x2f)
      )
        throw invalid
      frame = true
    } else if (!['VP8X', 'ALPH', 'ICCP', 'EXIF', 'XMP '].includes(tag)) throw invalid
    pos += size + (size % 2)
  }
  if (!frame) throw invalid
  return data
}

export function createPhotoStorage(dbFile: string, customDir?: string, inlineBytes = 0): PhotoStorage {
  const isMemory = dbFile === ':memory:' && !customDir
  const uploadsDir = isMemory ? null : resolve(customDir ?? join(dirname(resolve(dbFile)), 'uploads'))
  const memoryStore = new Map<string, Buffer>()

  const budget = Number(process.env.DIARY_PHOTO_BUDGET_BYTES ?? 100 * 1024 * 1024)
  if (!Number.isSafeInteger(budget) || budget < 0) throw Error('사진 저장 용량 설정을 확인해 주세요.')
  // One server owns this directory. No await between reservation and write.
  let used = inlineBytes
  if (uploadsDir) {
    mkdirSync(uploadsDir, { recursive: true })
    for (const name of readdirSync(uploadsDir)) {
      if (SAFE_KEY.test(name)) used += statSync(join(uploadsDir, name)).size
    }
  }

  function save(image: string | null | undefined): string | null {
    if (!image) return null
    const raw = decode(image)
    if (used + raw.length > budget)
      throw new HttpError(
        '서버 사진 저장 공간이 부족해요. 기존 사진은 유지됩니다. 운영자에게 문의해 주세요.',
        413,
      )
    const filename = `${randomUUID()}.webp`
    if (uploadsDir) {
      writeFileSync(join(uploadsDir, filename), raw, { flag: 'wx', mode: 0o600 })
    } else {
      memoryStore.set(filename, raw)
    }
    used += raw.length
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

  function remove(stored: string | null | undefined): ReturnType<PhotoStorage['remove']> {
    if (stored?.startsWith(DATA_URL_PREFIX)) {
      used -= Buffer.from(stored.slice(DATA_URL_PREFIX.length), 'base64').length
      return 'removed'
    }
    if (!stored || !stored.startsWith(FILE_KEY_PREFIX)) return 'missing'
    const filename = stored.slice(FILE_KEY_PREFIX.length)
    if (!SAFE_KEY.test(filename)) return 'failed'
    if (uploadsDir) {
      try {
        const size = statSync(join(uploadsDir, filename)).size
        unlinkSync(join(uploadsDir, filename))
        used -= size
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code
        if (code === 'ENOENT') return 'missing'
        console.warn('photo removal failed', code && /^E[A-Z]+$/.test(code) ? code : 'IO')
        return 'failed'
      }
    } else {
      if (!memoryStore.has(filename)) return 'missing'
      used -= memoryStore.get(filename)!.length
      memoryStore.delete(filename)
    }
    return 'removed'
  }

  return { save, read, remove, uploadsDir }
}
