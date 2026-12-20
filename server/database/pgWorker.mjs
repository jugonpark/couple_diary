import { workerData } from 'node:worker_threads'
import pg from 'pg'
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

const { config, port } = workerData
pg.types.setTypeParser(20, (value) => {
  const n = Number(value)
  if (!Number.isSafeInteger(n)) throw Error('integer range')
  return n
})
let client
let retryAt = 0
let delay = 250

function startLocal() {
  const bin = process.env.PG_BIN || (process.platform === 'win32' ? 'C:/Program Files/PostgreSQL/18/bin' : '')
  const run = (name, ...args) =>
    spawnSync(bin ? resolve(bin, name) : name, ['-D', 'pg18', ...args], {
      cwd: config.localDir,
      windowsHide: true,
      encoding: 'utf8',
      timeout: 9000,
      // A detached postgres on Windows can keep pg_ctl's pipes open.
      stdio: name === 'pg_ctl' ? 'ignore' : 'pipe',
    })
  if (run('pg_ctl', 'status').status !== 3) return false
  const port = run('postgres', '-C', 'port')
  if (port.status !== 0 || port.stdout.trim() !== String(config.port)) return false
  const start = run('pg_ctl', 'start', '-l', 'pg18.log', '-o', '-h 127.0.0.1', '-w', '-t', '8')
  return start.status === 0 || run('pg_ctl', 'status').status === 0
}

async function open() {
  const next = new pg.Client({ ...config, connectionTimeoutMillis: 4000, statement_timeout: 9000 })
  const lost = () => {
    if (client === next) client = undefined
  }
  next.on('error', lost)
  next.on('end', lost)
  try {
    await next.connect()
    client = next
    delay = 250
  } catch (error) {
    void next.end().catch(() => {})
    throw error
  }
}

async function connect() {
  if (Date.now() < retryAt) throw Error('reconnecting')
  try {
    await open().catch((error) => {
      if (error.code !== 'ECONNREFUSED' || !config.localDir || !startLocal()) throw error
      return open()
    })
  } catch (error) {
    retryAt = Date.now() + delay
    delay = Math.min(5000, delay * 2)
    throw error
  }
}
// PostgreSQL folds unquoted labels, but the game's DTOs use camelCase.
const names = new Map(
  'flowerId bloomAt pickedBy updatedAt recipeId dishName ingredientsUsed cookedBy cookedAt tableSlotIndex onTable'
    .split(' ')
    .map((k) => [k.toLowerCase(), k]),
)
port.on('message', async ({ sql, args, flag, inTransaction }) => {
  try {
    if (!client) {
      // A lost session already rolled back. Never replay SQL or resume midway.
      if (sql === 'ROLLBACK') {
        port.postMessage({ rows: [], changes: 0 })
        return
      }
      if (inTransaction) throw Error('transaction lost')
      await connect()
    }
    const result = await client.query(sql, args)
    for (const row of result.rows) {
      for (const key of Object.keys(row)) {
        if (names.has(key)) {
          row[names.get(key)] = row[key]
          delete row[key]
        }
      }
    }
    port.postMessage({ rows: result.rows, changes: result.rowCount })
  } catch (error) {
    if (client && (sql === 'ROLLBACK' || !error.code || /^(08|57P0[123]|E)/.test(error.code))) {
      void client.end().catch(() => {})
      client = undefined
    }
    port.postMessage({ error: error.code || 'connection', position: error.position })
  } finally {
    Atomics.store(flag, 0, 1)
    Atomics.notify(flag, 0)
  }
})
