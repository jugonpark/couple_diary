import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { record } from '../server/operationLog.ts'

export type Role = 'admin' | 'viewer'
export const base = '.diary/admin'
const ticket = (dir: string, code: string) =>
  join(dir, createHash('sha256').update(code).digest('hex') + '.ticket')

export function issue(dir: string, role: string = 'admin') {
  if (role !== 'admin' && role !== 'viewer') throw Error('admin 또는 viewer를 지정하세요.')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  for (const name of readdirSync(dir)) {
    if (!/^[a-f0-9]{64}\.ticket$/.test(name)) continue
    const path = join(dir, name)
    try {
      if (JSON.parse(readFileSync(path, 'utf8')).until <= Date.now()) unlinkSync(path)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
  const code = randomBytes(24).toString('base64url')
  const id = randomBytes(5).toString('hex')
  record(dir, 'issue', role + '-' + id, 'local', 200)
  writeFileSync(ticket(dir, code), JSON.stringify({ role, id, until: Date.now() + 300000 }), {
    flag: 'wx',
    mode: 0o600,
  })
  return code
}

export function redeem(dir: string, code: string, now: number): { role: Role; id: string } | null {
  if (!/^[\w-]{32}$/.test(code)) return null
  const path = ticket(dir, code)
  if (!existsSync(path)) return null
  const { role, id, until } = JSON.parse(readFileSync(path, 'utf8'))
  unlinkSync(path)
  return (role === 'admin' || role === 'viewer') && until > now ? { role, id } : null
}

if (import.meta.main) {
  console.log('http://127.0.0.3:5176/  5분간 유효한 일회용 로그인 코드')
  console.log(issue(base, process.argv[2]))
}
