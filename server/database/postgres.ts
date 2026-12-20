import { Worker, MessageChannel, receiveMessageOnPort } from 'node:worker_threads'
import { existsSync, lstatSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { DatabaseSync, SQLInputValue, SQLOutputValue } from 'node:sqlite'
import type { ClientConfig } from 'pg'

export type GameDB = DatabaseSync | Postgres
type Row = Record<string, SQLOutputValue>

export function databaseConfig(dir: string): ClientConfig | undefined {
  const path = process.env.DIARY_PG_CONFIG || resolve(dir, 'postgres.json')
  if (!process.env.DIARY_PG_CONFIG && !existsSync(path) && !existsSync(resolve(dir, 'pg18'))) return
  const config = JSON.parse(readFileSync(path, 'utf8'))
  if (!config?.database || !config.user || !config.host) throw Error('PostgreSQL 설정을 확인하세요.')
  const local =
    !process.env.DIARY_PG_CONFIG &&
    config.host === '127.0.0.1' &&
    Number.isInteger(config.port) &&
    config.port > 1023 &&
    config.port <= 65535 &&
    config.port !== 5432 &&
    lstatSync(resolve(dir, 'pg18'), { throwIfNoEntry: false })?.isDirectory()
  return { ...config, localDir: local ? resolve(dir) : undefined }
}

// The game mutates live room state synchronously. Serialize commands on one
// pinned connection, including BEGIN..COMMIT, until the game loop is async.
export class Postgres {
  readonly postgres = true
  isTransaction = false
  private channel?: MessageChannel
  private worker?: Worker
  private config: ClientConfig
  private stopped = false

  constructor(config: ClientConfig) {
    this.config = config
    try {
      this.query('SELECT 1 FROM rooms LIMIT 0')
    } catch (error) {
      this.close()
      throw error
    }
  }

  private query(sql: string, args: SQLInputValue[] = []) {
    if (this.stopped) throw Error('PostgreSQL connection closed')
    if (!this.channel) {
      if (this.isTransaction) throw Error('PostgreSQL 거래 연결이 끊겼어요.')
      const channel = new MessageChannel()
      const port = channel.port2
      this.worker = new Worker(resolve('server/database/pgWorker.mjs'), {
        workerData: { config: this.config, port },
        transferList: [port],
        execArgv: [],
      })
      this.worker.unref()
      this.channel = channel
    }
    const flag = new Int32Array(new SharedArrayBuffer(4))
    const port = this.channel.port1
    port.postMessage({ sql, args, flag, inTransaction: this.isTransaction })
    if (Atomics.wait(flag, 0, 0, 15000) === 'timed-out') {
      this.resetWorker()
      throw Error('PostgreSQL 응답 시간 초과')
    }
    const result = receiveMessageOnPort(port)?.message
    if (!result || result.error) {
      console.error('PostgreSQL:', result?.error, result?.position)
      throw Error('PostgreSQL 요청 실패 (' + (result?.error || 'connection') + ')')
    }
    return result as { rows: Row[]; changes: number }
  }

  prepare(sql: string) {
    let index = 0
    const statement = sql.replace(/\?/g, () => '$' + ++index)
    return {
      get: (...args: SQLInputValue[]): Row | undefined => this.query(statement, args).rows[0],
      all: (...args: SQLInputValue[]) => this.query(statement, args).rows,
      run: (...args: SQLInputValue[]) => this.query(statement, args),
    }
  }

  exec(command: string) {
    const sql = command === 'BEGIN IMMEDIATE' ? 'BEGIN' : command
    if (sql === 'ROLLBACK') {
      try {
        if (this.channel && this.isTransaction) this.query(sql)
      } finally {
        this.isTransaction = false
      }
      return
    }
    this.query(sql)
    if (sql === 'BEGIN') this.isTransaction = true
    else if (sql === 'COMMIT') this.isTransaction = false
  }

  private resetWorker() {
    this.channel?.port1.close()
    void this.worker?.terminate()
    this.channel = undefined
    this.worker = undefined
  }

  close() {
    if (this.stopped) return
    this.stopped = true
    this.resetWorker()
  }
}
