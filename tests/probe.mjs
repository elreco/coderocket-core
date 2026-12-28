import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { unzipSync, strFromU8 } from 'fflate'
const url = 'http://127.0.0.1:3218'
assert.ok(
  Object.values(networkInterfaces())
    .flat()
    .every((a) => a.internal),
)
// Allow a slow cold start on a memory-constrained Docker host.
for (let n = 0; n < 180; n++) {
  if (
    await fetch(url + '/health')
      .then((r) => r.ok)
      .catch(() => false)
  )
    break
  await delay(250)
}
const call = (action, args = {}, origin = url) =>
  fetch(url + '/api/app', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ action, ...args }),
  })
async function api(action, args) {
  const r = await call(action, args)
  const data = await r.json()
  assert.equal(r.status, 200, action + ' ' + JSON.stringify(data.error))
  return data
}
const start = { type: 'message', text: '/start' }
const price = (value) => ({ type: 'price', key: 'BTC', value })
const initial = await api('list')
if (process.argv.includes('--restart')) {
  assert.equal(initial.bots.length, 1)
  const { id, live } = initial.bots[0]
  assert.equal(live, 3)
  assert.equal((await api('event', { id, event: price(79000) })).count, 0)
  console.log('PASS persisted state after restart')
  process.exit(0)
}
assert.equal(initial.bots.length, 0)
assert.deepEqual(initial.providers, ['Local'])
assert.equal((await call('list', {}, 'https://example.org')).status, 403)
assert.equal((await fetch(url + '/.env')).status, 404)
for (const page of ['/', '/fr', '/main.js', '/main.css'])
  assert.equal((await fetch(url + page)).status, 200)
for (const name of ['openai.svg', 'claude.svg', 'sheets.png', 'discord.svg', 'make.png', 'n8n.svg']) {
  const logo = await fetch(url + '/brands/' + name)
  assert.equal(logo.status, 200)
  assert.equal(logo.headers.get('content-type'), name.endsWith('.png') ? 'image/png' : 'image/svg+xml')
  assert.ok((await logo.arrayBuffer()).byteLength > 100)
}
const flow = await api('generate', { provider: 'Local', prompt: 'BTC above 70000', locale: 'en' })
const { id } = await api('create', { flow })
assert.equal(flow.steps[0].amount, 70000)
const event = (e) => api('event', { id, event: e })
await api('start', { id, rev: 1, mode: 'local' })
await event(start)
const first = await event(price(71000))
assert.equal(first.count, 1)
assert.ok(first.messages[0].includes('71000'))
assert.deepEqual(await event(price(72000)), { count: 0, messages: [] })
const changed = await api('generate', { provider: 'Local', prompt: 'above 85000', locale: 'en', flow })
assert.equal(changed.steps[0].amount, 85000)
await api('save', { id, rev: 1, flow: changed })
assert.equal((await call('save', { id, rev: 1, flow })).status, 409)
await api('start', { id, rev: 2, mode: 'local' })
assert.equal((await event(price(78000))).count, 0)
const restored = await api('restore', { id, rev: 2, version: 1 })
assert.equal(restored.rev, 3)
assert.equal(restored.live, 2)
assert.deepEqual(restored.draft, flow)
await api('start', { id, rev: 3, mode: 'local' })
assert.equal((await event(price(78000))).count, 1)
assert.equal((await event(price(78000))).count, 0)
assert.equal((await fetch(url + '/hooks/' + id, { method: 'POST' })).status, 403)
assert.equal((await fetch(url + '/api/export?id=' + id + '&rev=1')).status, 409)
const r = await fetch(url + '/api/export?id=' + id + '&rev=3')
assert.equal(r.status, 200)
const files = unzipSync(new Uint8Array(await r.arrayBuffer()))
assert.deepEqual(JSON.parse(strFromU8(files['bot.json'])), flow)
assert.ok(!files['.env'] && files['engine/LICENSE'] && files['Dockerfile'])
mkdirSync('/tmp/standalone', { recursive: true })
for (const [path, data] of Object.entries(files)) {
  assert.match(path, /^[\w.\/-]+$/)
  assert.ok(!path.includes('..') && !path.startsWith('/') && !/^(server|db|ui|web|data)\//.test(path))
  assert.doesNotMatch(
    strFromU8(data),
    /coderocket\.app|STRIPE_SECRET_KEY|DATABASE_URL|OPENAI_MONTHLY_USD_CENTS/,
  )
  const target = '/tmp/standalone/' + path
  mkdirSync(target.slice(0, target.lastIndexOf('/')), { recursive: true })
  writeFileSync(target, data)
}
console.log(
  'PASS fresh database, local HTTP, one notification',
  first.messages[0],
  ', duplicate suppressed, 70000 → 85000 → 70000, ' + Object.keys(files).length + ' export files',
)
