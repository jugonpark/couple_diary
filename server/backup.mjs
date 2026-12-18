import { DatabaseSync, backup } from 'node:sqlite'
import { mkdirSync, mkdtempSync, readFileSync, lstatSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(process.env.DATA_DIR || '.diary')
const source = new DatabaseSync(resolve(root, 'pair.sqlite'), { readOnly: true })
const backups = resolve(root, 'backups')
mkdirSync(backups, { recursive: true, mode: 0o700 })
const path = resolve(mkdtempSync(resolve(backups, 'snapshot-')), 'pair.sqlite')
try {
  await backup(source, path)
} finally {
  source.close()
}
const copy = new DatabaseSync(path)
try {
  if (copy.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sessions'").get()) {
    copy.exec('PRAGMA secure_delete=ON; DELETE FROM sessions; VACUUM')
  }
  // Keep the documented single-file restore, including file-backed WebP entries.
  if (copy.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='entries'").get()) {
    const images = copy.prepare("SELECT DISTINCT image FROM entries WHERE image GLOB 'file:*'").all()
    const embed = copy.prepare('UPDATE entries SET image=? WHERE image=?')
    copy.exec('BEGIN')
    for (const {image} of images) {
      if (!/^file:[a-zA-Z0-9_-]+\.webp$/.test(image)) throw Error('잘못된 사진 경로')
      const photo = resolve(root, 'uploads', image.slice(5))
      if (!lstatSync(photo).isFile()) throw Error('사진 파일을 확인해 주세요.')
      embed.run('data:image/webp;base64,' + readFileSync(photo).toString('base64'), image)
    }
    copy.exec('COMMIT')
  }
  if (copy.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw Error('백업 검증 실패')
  console.log(path)
} finally {
  copy.close()
}
