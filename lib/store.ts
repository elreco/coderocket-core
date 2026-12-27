import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { scenario, type Flow } from '../engine'
import { ensure } from './base'

export type Mode = 'local' | 'telegram'
export type Bot = {
  id: string
  rev: number
  draft: Flow
  live: number | null
  mode: Mode
  running: number
  username: string | null
  offset: number
  identity: string | null
}
export class Store {
  readonly db: DatabaseSync
  constructor(folder = process.env.CORE_DATA || 'data') {
    if (folder !== ':memory:') mkdirSync(folder, { recursive: true, mode: 0o700 })
    this.db = new DatabaseSync(folder === ':memory:' ? folder : resolve(folder, 'core.sqlite'))
    this.db.exec(`
      PRAGMA journal_mode=WAL;
      PRAGMA synchronous=FULL;
      PRAGMA foreign_keys=ON;
      PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS bots(
        id TEXT PRIMARY KEY, rev INTEGER NOT NULL, live INTEGER, mode TEXT NOT NULL DEFAULT 'local',
        running INTEGER NOT NULL DEFAULT 0, username TEXT, identity TEXT UNIQUE, offset INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS history(
        bot TEXT REFERENCES bots(id), rev INTEGER, body TEXT NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY(bot,rev)
      );
      CREATE TABLE IF NOT EXISTS audience(
        bot TEXT, mode TEXT, chat TEXT, memory TEXT NOT NULL, PRIMARY KEY(bot,mode,chat)
      );
      CREATE TABLE IF NOT EXISTS events(
        bot TEXT, mode TEXT, ticket TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(bot,mode,ticket)
      );
      CREATE TABLE IF NOT EXISTS outbox(
        id INTEGER PRIMARY KEY, bot TEXT, mode TEXT, rev INTEGER, chat TEXT, body TEXT, tries INTEGER DEFAULT 0,
        due INTEGER DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS pending ON outbox(bot,mode,due);
      CREATE TABLE IF NOT EXISTS logs(id INTEGER PRIMARY KEY, bot TEXT, kind TEXT, detail TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP);
      CREATE INDEX IF NOT EXISTS recent ON logs(bot,id);
      CREATE TABLE IF NOT EXISTS records(id INTEGER PRIMARY KEY, bot TEXT, mode TEXT, chat TEXT, kind TEXT, value TEXT, dedup TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(bot,mode,dedup));
      CREATE TABLE IF NOT EXISTS orders(bot TEXT, chat TEXT, charge TEXT, step TEXT, amount INTEGER, expires INTEGER, status TEXT, PRIMARY KEY(bot,charge));
    `)
  }
  get(sql: string, ...args: SQLInputValue[]) {
    return this.db.prepare(sql).get(...args)
  }
  all(sql: string, ...args: SQLInputValue[]) {
    return this.db.prepare(sql).all(...args)
  }
  exec(sql: string, ...args: SQLInputValue[]) {
    return this.db.prepare(sql).run(...args)
  }
  transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      this.db.exec('COMMIT')
      return result
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }
  log(bot: string, kind: string, detail = '') {
    this.exec('INSERT INTO logs(bot,kind,detail) VALUES (?,?,?)', bot, kind, detail.slice(0, 4096))
    this.exec(
      'DELETE FROM logs WHERE bot=? AND id<=(SELECT id FROM logs WHERE bot=? ORDER BY id DESC LIMIT 1 OFFSET 1000)',
      bot,
      bot,
    )
  }
  list() {
    return this.all(
      "SELECT id,bots.rev,live,mode,running,username,json_extract(body,'$.name') as name FROM bots JOIN history ON bot=id AND history.rev=bots.rev ORDER BY bots.rowid DESC",
    )
  }
  bot(id: string): Bot {
    const row = this.get('SELECT * FROM bots WHERE id=?', id)
    ensure(row, 'not_found', 404)
    return { ...row, draft: this.flow(id, Number(row.rev)) } as Bot
  }
  flow(id: string, rev: number): Flow {
    const row = this.get('SELECT body FROM history WHERE bot=? AND rev=?', id, rev)
    ensure(row, 'version', 404)
    return scenario.parse(JSON.parse(String(row.body)))
  }
  save(flow: Flow, id: string = crypto.randomUUID(), expected = 0): Bot {
    const json = JSON.stringify(scenario.parse(flow))
    return this.transaction(() => {
      if (expected === 0)
        ensure(this.exec('INSERT OR IGNORE INTO bots(id,rev) VALUES (?,1)', id).changes, 'conflict', 409)
      else
        ensure(
          this.exec('UPDATE bots SET rev=rev+1 WHERE id=? AND rev=?', id, expected).changes,
          'conflict',
          409,
        )
      this.exec('INSERT INTO history(bot,rev,body) VALUES(?,?,?)', id, expected + 1, json)
      this.log(id, 'saved', 'v' + (expected + 1))
      return this.bot(id)
    })
  }
  detail(id: string) {
    const b = this.bot(id)
    return {
      ...b,
      history: this.all('SELECT rev,created FROM history WHERE bot=? ORDER BY rev DESC', id),
      logs: this.all(
        'SELECT id,kind,detail,created FROM logs WHERE bot=? ORDER BY id DESC LIMIT 100',
        id,
      ),
      records: this.all('SELECT * FROM records WHERE bot=? ORDER BY id DESC LIMIT 100', id),
      orders: this.all('SELECT * FROM orders WHERE bot=? ORDER BY rowid DESC LIMIT 100', id),
    }
  }
  start(id: string, rev: number, identity?: { id: number; username: string }) {
    const b = this.bot(id)
    ensure(b.rev === rev, 'conflict', 409)
    const mode = identity ? 'telegram' : 'local'
    if (identity) {
      ensure(!b.identity || b.identity === String(identity.id), 'identity')
      ensure(
        !this.get('SELECT id FROM bots WHERE identity=? AND id<>?', String(identity.id), id),
        'in_use',
      )
    }
    this.transaction(() => {
      this.exec(
        'UPDATE bots SET live=?,running=1,mode=?,identity=coalesce(?,identity),username=coalesce(?,username) WHERE id=?',
        rev,
        mode,
        identity ? String(identity.id) : null,
        identity?.username ?? null,
        id,
      )
      this.log(id, 'started', mode + ' · v' + rev)
    })
  }
  pause(id: string) {
    this.exec('UPDATE bots SET running=0 WHERE id=?', id)
    this.log(id, 'paused')
  }
  close() {
    this.db.close()
  }
}
