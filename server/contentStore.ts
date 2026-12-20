import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { fields, validate, type Edition } from '../src/content.ts'
export type Revision = Edition & { at: number; actor: string; restored?: number }
const initial: Revision = { version: 0, values: {}, at: 0, actor: '기본값' }
export function history(root: string): Revision[] {
  const file = join(root, 'content.json')
  if (!existsSync(file)) return [initial]
  const list = JSON.parse(readFileSync(file, 'utf8'))
  if (!Array.isArray(list) || !list.length || !Number.isSafeInteger(list[0].version))
    throw Error('콘텐츠 기록을 읽을 수 없습니다.')
  return list
}
export function current(root: string): Edition {
  const { version, values } = history(root)[0]
  return { version, values: validate(values) }
}
export function editor(root: string) {
  return { fields, history: history(root) }
}
export function publish(
  root: string,
  input: { version: number; values?: unknown; restore?: number },
  actor: string,
) {
  const list = history(root)
  if (input.version !== list[0].version) throw Error('다른 변경이 먼저 적용됐습니다. 다시 불러오세요.')
  const { restore } = input
  const values = validate(
    restore === undefined ? input.values : list.find((v) => v.version === restore)?.values,
  )
  const changed = fields.filter((f) => values[f.key] !== list[0].values[f.key])
  const keys = changed.map((f) => f.key)
  const prices = changed
    .filter((f) => f.key.endsWith('.price'))
    .map((f) => f.key + ' ' + (list[0].values[f.key] ?? f.value) + ' → ' + (values[f.key] ?? f.value))
  if (!changed.length) throw Error('변경 사항이 없습니다.')
  const next: Revision = { values, version: input.version + 1, actor, at: Date.now(), restored: restore }
  mkdirSync(root, { recursive: true })
  const file = join(root, 'content.json')
  const tmp = file + '.' + randomUUID()
  writeFileSync(tmp, JSON.stringify([next, ...list.slice(0, 19)]), { flag: 'wx', mode: 0o600, flush: true })
  renameSync(tmp, file)
  return { ...next, keys, prices }
}
