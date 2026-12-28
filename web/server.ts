import { hostMini } from '../lib/http'
import { profile } from '../lib/profile'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { z } from 'zod'
import { localBuild, scenario } from '../engine'
import { Store } from '../lib/store'
import { Runtime } from '../lib/runtime'
import { containsCredential } from '../lib/credentials'
import { archive } from '../lib/archive'
import { localAI, community, tokenFor } from '../lib/extensions'
import { ensure, Problem } from '../lib/base'
import { fail, hook, json, reply } from '../lib/http'

process.umask(0o077)
const store = new Store()
const rt = new Runtime(store)
const templates = community()
const plugins = [...rt.plugins.entries.values()].map(({ name, command, description }) => ({
  name,
  command,
  description,
}))
const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
}
const version = z.number().int().positive()
function info(id: string) {
  return { ...store.detail(id), telegramConfigured: !!tokenFor(id) }
}
async function actions(raw: unknown) {
  const x = z.record(z.string(), z.unknown()).parse(raw)
  if (['generate', 'create', 'save'].includes(String(x.action)))
    ensure(!containsCredential([x.prompt, x.flow]), 'credential')
  switch (x.action) {
    case 'list':
      return { bots: store.list(), templates, plugins, providers: localAI.providers() }
    case 'generate': {
      const prompt = z.string().trim().min(1).max(4000).parse(x.prompt)
      const locale = z.enum(['en', 'fr']).parse(x.locale)
      const flow = scenario.optional().parse(x.flow)
      const provider = z.string().parse(x.provider)
      if (x.advice && flow) return localAI.advise(prompt, flow, provider, x.stats)
      return provider === 'Local'
        ? localBuild(prompt, locale, flow)
        : localAI.generate(prompt, locale, provider, flow)
    }
    case 'create': {
      const flow = scenario.parse(x.flow)
      rt.plugins.referenced(flow)
      return info(store.save(flow).id)
    }
  }
  const id = z.uuid().parse(x.id)
  const bot = store.bot(id)
  switch (x.action) {
    case 'people':
    case 'contact':
    case 'saveContact':
    case 'statusChange':
    case 'humanReply':
    case 'forget':
      return rt.customers(id, x)
    case 'profile':
      return profile(tokenFor(id), x.request)
    case 'detail':
      break
    case 'save': {
      const flow = scenario.parse(x.flow)
      rt.plugins.referenced(flow)
      store.save(flow, id, version.parse(x.rev))
      break
    }
    case 'restore':
      store.save(store.flow(id, version.parse(x.version)), id, version.parse(x.rev))
      break
    case 'duplicate':
      return info(store.save({ ...bot.draft, name: (bot.draft.name + ' · Copy').slice(0, 60) }).id)
    case 'start':
      await rt.start(id, version.parse(x.rev), z.enum(['local', 'telegram']).parse(x.mode))
      break
    case 'pause':
      store.pause(id)
      break
    case 'event':
      return rt.local(id, x.event)
    case 'orders':
      return store.orders(
        id,
        z.number().int().nonnegative().parse(x.offset),
        z
          .string()
          .regex(/^\d{1,20}$/)
          .optional()
          .parse(x.chat),
      )
    case 'confirmRefund':
    case 'refund':
    case 'cancel':
      await rt.order(
        id,
        z.string().min(1).parse(x.charge),
        x.action !== 'cancel',
        x.action === 'confirmRefund',
      )
      break
    default:
      throw new Problem('action')
  }
  return info(id)
}
async function handle(req: IncomingMessage, res: ServerResponse) {
  res.setHeader(
    'content-security-policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'; object-src 'none'; base-uri 'none'",
  )
  res.setHeader('x-content-type-options', 'nosniff')
  res.setHeader('referrer-policy', 'no-referrer')
  res.setHeader('cache-control', 'no-store')
  const host = req.headers.host || ''
  ensure(/^(127\.0\.0\.1|localhost|\[::1\])(:[0-9]{1,5})?$/.test(host), 'host', 403)
  const url = new URL(req.url || '/', 'http://' + host)
  const path = url.pathname
  if (path === '/health') return reply(res, { ok: store.get('SELECT 1 as ok')?.ok === 1 })
  if (path.startsWith('/hooks/')) return reply(res, await hook(req, rt, z.uuid().parse(path.slice(7))))
  ensure(!req.headers.origin || req.headers.origin === 'http://' + host, 'origin', 403)
  ensure(
    !req.headers['sec-fetch-site'] || ['none', 'same-origin'].includes(req.headers['sec-fetch-site']),
    'origin',
    403,
  )
  if (path === '/api/app') return reply(res, await actions(await json(req)))
  ensure(req.method === 'GET', 'method', 405)
  if (path === '/api/export') {
    const bot = store.bot(z.uuid().parse(url.searchParams.get('id')))
    ensure(bot.rev === Number(url.searchParams.get('rev')), 'conflict', 409)
    const zip = await archive(bot.draft, process.cwd(), rt.plugins)
    res.writeHead(200, {
      'content-type': 'application/zip',
      'content-disposition': 'attachment; filename="coderocket-bot.zip"',
    })
    return res.end(zip)
  }
  const file =
    path === '/demo'
      ? 'lab/en.html'
      : path === '/fr/demo'
        ? 'lab/fr.html'
        : ['/', '/fr', '/fr/'].includes(path)
          ? 'index.html'
          : path.slice(1)
  const mime = contentTypes[extname(file)]
  ensure(/^(?:(?:brands|lab)\/)?[\w.-]+$/.test(file) && mime, 'not_found', 404)
  const bytes = await readFile('dist/' + file).catch(() => {
    throw new Problem('not_found', 404)
  })
  res.writeHead(200, { 'content-type': mime })
  res.end(bytes)
}
const miniHost = process.env.MINI_ORIGIN
  ? createServer(hostMini(rt)).listen(3220, process.env.CORE_BIND || '127.0.0.1')
  : undefined
const server = createServer((req, res) => {
  handle(req, res).catch((e) => fail(res, e))
})
server.listen(3218, process.env.CORE_BIND || '127.0.0.1', () =>
  console.log('CodeRocket Core · local studio ready'),
)
const tick = setInterval(() => rt.tick(), 500)
const clean = setInterval(
  () => store.exec("DELETE FROM events WHERE created<datetime('now','-30 days')"),
  3600000,
)
function stop() {
  miniHost?.close()
  clearInterval(tick)
  clearInterval(clean)
  server.close(() => {
    store.close()
    process.exit(0)
  })
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
