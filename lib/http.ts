import { miniHeaders, miniPage } from './mini'
import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { ensure, hash, Problem } from './base'
import { incoming, type Runtime } from './runtime'

export async function json(req: IncomingMessage) {
  ensure(
    req.method === 'POST' && req.headers['content-type']?.split(';')[0] === 'application/json',
    'method',
    405,
  )
  let n = 0
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    n += chunk.length
    ensure(n <= 300000, 'size', 413)
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new Problem('json')
  }
}
export function reply(res: ServerResponse, data: unknown, status = 200) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
  res.end(JSON.stringify(data))
}
export function fail(res: ServerResponse, e: unknown) {
  if (e instanceof Error && e.message === 'unsupported') return reply(res, { error: 'unsupported' }, 422)
  if (e instanceof Problem) reply(res, { error: e.message }, e.status)
  else if (e instanceof z.ZodError) reply(res, { error: 'validation' }, 400)
  else reply(res, { error: 'unavailable' }, 500)
}
export async function hook(req: IncomingMessage, rt: Runtime, id: string) {
  const key = process.env.INBOUND_SECRET
  ensure(
    key &&
      key.length >= 32 &&
      timingSafeEqual(
        Buffer.from(hash('Bearer ' + key)),
        Buffer.from(hash(req.headers.authorization || '')),
      ),
    'forbidden',
    403,
  )
  const ev = incoming.parse(await json(req))
  ensure(ev.type !== 'message', 'event')
  const bot = rt.store.bot(id)
  ensure(bot.live, 'inactive')
  const flow = rt.store.flow(id, bot.live)
  ensure(
    flow.steps.some(
      (s) =>
        s.key === ev.key &&
        ((ev.type === 'hook' && s.kind === 'hook') ||
          (ev.type === 'price' && ['price', 'stock', 'crypto'].includes(s.kind)) ||
          (ev.type === 'rss' && ['rss', 'summary'].includes(s.kind))),
    ),
    'event',
  )
  return { count: rt.event(id, ev, bot.mode) }
}
export function hostMini(rt: Runtime, only?: string) {
  const windows = new Map<string, { n: number; until: number }>()
  return async (req: IncomingMessage, res: ServerResponse) => {
    try {
      const id = req.url?.match(/^\/api\/mini\/(exported|[a-f0-9-]{36})$/)?.[1]
      ensure(id && (only ? id === only : z.uuid().safeParse(id).success), 'not_found', 404)
      if (req.method === 'GET') {
        const nonce = randomBytes(16).toString('hex')
        res.writeHead(200, miniHeaders(nonce))
        res.end(miniPage(nonce))
        return
      }
      ensure(process.env.MINI_ORIGIN && req.headers.origin === process.env.MINI_ORIGIN, 'origin', 403)
      const now = Date.now(),
        period = windows.get(id)
      if (!period || period.until <= now) {
        if (windows.size >= 500) for (const [k, v] of windows) if (v.until <= now) windows.delete(k)
        ensure(windows.size < 500, 'rate', 429)
        windows.set(id, { n: 1, until: now + 60000 })
      } else ensure(++period.n <= 300, 'rate', 429)
      reply(res, await rt.mini(id, await json(req)))
    } catch (e) {
      fail(res, e)
    }
  }
}
