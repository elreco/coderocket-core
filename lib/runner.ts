import { hostMini } from './http'
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { createServer } from 'node:http'
import { scenario } from '../engine'
import { Store } from './store'
import { Runtime } from './runtime'
import { hook, reply, fail } from './http'
import { Plugins } from './extensions'
import { Problem } from './base'

async function main() {
  const flow = scenario.parse(JSON.parse(readFileSync('bot.json', 'utf8')))
  const plugins = new Plugins()
  plugins.referenced(flow)
  if (process.argv.includes('--check')) {
    console.log('Valid bot configuration')
    return
  }
  const id = 'exported'
  const store = new Store()
  const rt = new Runtime(store, plugins)
  const existing = store.get('SELECT id FROM bots WHERE id=?', id) ? store.bot(id) : undefined
  const bot =
    existing && JSON.stringify(existing.draft) === JSON.stringify(flow)
      ? existing
      : store.save(flow, id, existing?.rev)
  if (process.argv.includes('--local')) {
    await rt.start(id, bot.rev, 'local')
    await rt.flush(id)
    for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
      if (!line.trim()) continue
      try {
        console.log(JSON.stringify(await rt.local(id, JSON.parse(line))))
      } catch {
        console.log(JSON.stringify({ error: 'invalid_event' }))
      }
    }
    store.close()
    return
  }
  await rt.start(id, bot.rev, 'telegram')
  console.log('Running @' + store.bot(id).username)
  if (flow.mini) createServer(hostMini(rt, id)).listen(3220, process.env.CORE_BIND || '127.0.0.1')
  if (process.env.INBOUND_SECRET) {
    createServer(async (req, res) => {
      if (req.url !== '/events') return reply(res, { error: 'not_found' }, 404)
      try {
        reply(res, await hook(req, rt, id))
      } catch (e) {
        fail(res, e)
      }
    }).listen(3219, process.env.CORE_BIND || '127.0.0.1')
  }
  rt.tick()
  setInterval(() => rt.tick(), 500)
}
main().catch((e) => {
  console.error(
    'Bot startup failed',
    e instanceof Problem ? e.message : 'Check bot.json, .env and storage',
  )
  process.exitCode = 1
})
