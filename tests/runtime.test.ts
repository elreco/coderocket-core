import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { strFromU8, unzipSync } from 'fflate'
import { localBuild, run, scenario, template, kinds, block } from '../engine'
import { archive } from '../lib/archive'
import { Store } from '../lib/store'
import { Runtime } from '../lib/runtime'
import { localAI, community, Plugins } from '../lib/extensions'
import { checkURL } from '../lib/connect'

test('all built-in and community flows validate in isolation', () => {
  for (const locale of ['en', 'fr'] as const)
    for (const kind of kinds) scenario.parse(template(kind, locale))
  assert.ok(community().length >= 2)
  const flow = template('crypto', 'en')
  assert.throws(() => scenario.parse({ ...flow, steps: [...flow.steps, ...flow.steps] }))
  assert.throws(() => checkURL('http://localhost'))
})
test('real SQLite restart, crossing, draft, restoration, conflict, isolation and pause', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'core-'))
  let db = new Store(folder)
  try {
    let rt = new Runtime(db)
    const flow = localBuild('BTC above 70000', 'en')
    const { id } = db.save(flow)
    const other = db.save(flow)
    await rt.start(id, 1, 'local')
    await rt.start(other.id, 1, 'local')
    const push = (value: number) => rt.local(id, { type: 'price', key: 'BTC', value })
    await rt.local(id, { type: 'message', text: '/start' })
    const high = await push(71000)
    assert.equal(high.count, 1)
    assert.match(high.messages[0], /71000/)
    assert.equal(
      db.detail(other.id).logs.some((r) => r.kind === 'notification'),
      false,
    )
    db.close()
    db = new Store(folder)
    rt = new Runtime(db)
    assert.equal((await push(72000)).count, 0)
    db.save(localBuild('above 85000', 'en', flow), id, 1)
    assert.throws(() => db.save(flow, id, 1), /conflict/)
    assert.equal(db.bot(id).live, 1)
    await rt.start(id, 2, 'local')
    assert.equal((await push(80000)).count, 0)
    db.save(db.flow(id, 1), id, 2)
    assert.equal(db.bot(id).rev, 3)
    assert.equal(db.bot(id).live, 2)
    await rt.start(id, 3, 'local')
    assert.equal((await push(80000)).count, 1)
    assert.equal((await push(81000)).count, 0)
    db.pause(id)
    await assert.rejects(push(99999), /inactive/)
  } finally {
    db.close()
    rmSync(folder, { recursive: true, force: true })
  }
})
test('ingestion deduplicates replayed IDs, including nonadjacent redelivery', async () => {
  const db = new Store(':memory:'),
    rt = new Runtime(db)
  const f = template('hook', 'en'),
    b = db.save(f)
  await rt.start(b.id, 1, 'local')
  await rt.local(b.id, { type: 'message', text: '/start' })
  const send = (id: string) =>
    rt.local(b.id, { type: 'hook', key: f.steps[0].key, text: 'received', id })
  assert.equal((await send('a')).count, 1)
  assert.equal((await send('b')).count, 1)
  assert.equal((await send('a')).count, 0)
  db.close()
})
test('isolated plugins run without host globals and only referenced code is exported', async () => {
  const plugins = new Plugins(),
    flow = template('script', 'en')
  flow.steps[0].text = 'plugin:uppercase'
  assert.equal(await plugins.evaluate(flow.steps[0].text, 'hello'), 'HELLO')
  assert.equal(await plugins.evaluate('typeof process + typeof fetch', ''), 'undefinedundefined')
  await assert.rejects(plugins.evaluate('(()=>{while(true){}})()', ''))
  assert.throws(() =>
    plugins.referenced({ ...flow, steps: [{ ...flow.steps[0], text: 'plugin:../.env' }] }),
  )
  const files = unzipSync(await archive(flow, process.cwd(), plugins))
  assert.ok(files['plugins/uppercase.json'])
  assert.ok(files['engine/LICENSE'])
  assert.ok(!files['.env'])
  assert.ok(Object.keys(files).every((p) => !p.includes('..') && !p.startsWith('server/')))
  assert.doesNotMatch(strFromU8(files['package-lock.json']), /stripe|workspace:|file:|@coderocket/)
})
test('BYOK generation uses the operator key, rejects untrusted script output (mock HTTP)', async (t) => {
  const old = process.env
  process.env = { ...old, OPENAI_API_KEY: 'test-only', OPENAI_MODEL: 'test-model' }
  t.after(() => {
    process.env = old
  })
  let flow = template('crypto', 'fr')
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, 'https://api.openai.com/v1/responses')
    assert.equal((init.headers as Record<string, string>).Authorization, 'Bearer test-only')
    assert.equal(JSON.parse(String(init.body)).model, 'test-model')
    return Response.json({
      output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(flow) }] }],
    })
  })
  const draft = await localAI.generate('alerte bitcoin', 'fr', 'OpenAI')
  assert.equal(draft.steps[0].kind, 'crypto')
  flow.steps[0].tracking = { durationMinutes: 2160, everyMinutes: 45 }
  flow.steps[0].key = 'ethereum'
  const watch = await localAI.generate(
    'suis Ethereum pendant 36 heures, point toutes les 45 minutes',
    'fr',
    'OpenAI',
  )
  assert.deepEqual(watch.steps[0].tracking, flow.steps[0].tracking)
  flow = template('script', 'fr')
  await assert.rejects(localAI.generate('script', 'fr', 'OpenAI'), /generation/)
})
test('mock Telegram polling, Stars rejects forged payment, renewals, expiration and refunds', async (t) => {
  const old = process.env
  process.env = {
    ...old,
    TELEGRAM_TOKEN: '123456:' + 'T'.repeat(30),
    PAYMENT_SUPPORT: 'Support fixture',
  }
  t.after(() => {
    process.env = old
  })
  const calls: { method: string; body: any }[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const method = url.split('/').at(-1)!
    calls.push({ method, body: JSON.parse(String(init.body)) })
    const result =
      method === 'getMe'
        ? { id: 123456, is_bot: true, username: 'fixture_bot' }
        : method === 'getWebhookInfo'
          ? { url: '' }
          : true
    return Response.json({ ok: true, result })
  })
  const db = new Store(':memory:'),
    rt = new Runtime(db)
  const flow = template('member', 'en'),
    s = flow.steps[0]
  flow.steps.push({ ...block('crypto', 'en'), requires: s.id })
  const { id } = db.save(flow)
  await rt.start(id, 1, 'telegram')
  const token = process.env.TELEGRAM_TOKEN!
  const send = (update_id: number, data: any) =>
    rt.update(
      id,
      { update_id, message: { chat: { id: 42, type: 'private' }, from: { id: 42 }, ...data } },
      token,
    )
  await send(1, { text: '/start' })
  await send(1, { text: '/start' })
  await rt.flush(id)
  assert.equal(calls.filter((c) => c.method === 'sendMessage').length, 1)
  const paid = {
    currency: 'XTR',
    invoice_payload: s.id + ':42',
    total_amount: s.amount,
    telegram_payment_charge_id: 'abc',
    subscription_expiration_date: Math.floor(Date.now() / 1000) + 3600,
  }
  await send(2, { successful_payment: { ...paid, total_amount: 0 } })
  assert.equal(db.detail(id).orders.length, 0)
  await send(3, { successful_payment: paid })
  await send(4, { successful_payment: paid })
  await rt.flush(id)
  assert.equal(db.detail(id).orders.length, 1)
  const high = () => rt.event(id, { type: 'price', key: 'BTC', text: '', value: 78000 }, 'telegram')
  assert.equal(high(), 1)
  db.exec('UPDATE orders SET expires=1')
  await rt.flush(id)
  assert.equal(calls.filter((c) => c.method === 'sendMessage').length, 2)
  assert.equal(high(), 0)
  await send(5, { successful_payment: { ...paid, telegram_payment_charge_id: 'renewed' } })
  await rt.update(
    id,
    {
      update_id: 6,
      subscription: { user: { id: 42 }, invoice_payload: paid.invoice_payload, state: 'canceled' },
    },
    token,
  )
  assert.equal(high(), 1)
  await send(7, { refunded_payment: { ...paid, telegram_payment_charge_id: 'renewed' } })
  assert.equal(high(), 0)
  await rt.flush(id)
  assert.equal(calls.filter((c) => c.method === 'sendMessage').length, 2)
  db.close()
})

test('Monitoring uses each subscriber’s clock, coalesces delayed samples and stops at the last report', () => {
  const flow = template('crypto', 'en'),
    step = flow.steps[0]
  step.tracking = { durationMinutes: 400, everyMinutes: 90 }
  step.key = 'ethereum'
  const trigger = (value: number) => ({ type: 'price' as const, key: step.key, value, text: '' })
  const start = { type: 'message' as const, text: '/start' }
  const price = (state: Parameters<typeof run>[2], minute: number, value: number) =>
    run(flow, trigger(value), state, [], undefined, {}, minute * 60000)
  const first = price(run(flow, start).memory, 20, 20)
  assert.equal(first.effects.length, 1)
  assert.equal(price(first.memory, 20, 20).effects.length, 0)
  const low = price(first.memory, 30, 10)
  assert.equal(low.effects.length, 0)
  assert.equal(first.memory.tracking?.[step.id].low, 20)
  const delayed = price(low.memory, 302, 30)
  assert.equal(delayed.effects.length, 1)
  assert.match(delayed.effects[0].text, /20 → 30 \(\+50%\)/)
  assert.match(delayed.effects[0].text, /10 \/ 30/)
  assert.equal(price(delayed.memory, 303, 32).effects.length, 0)
  const end = price(delayed.memory, 420, 15)
  assert.equal(end.effects.length, 1)
  assert.match(end.effects[0].text, /Final report/)
  assert.equal(price(end.memory, 610, 100).effects.length, 0)
  assert.equal(price(run(flow, start, end.memory).memory, 615, 45).effects.length, 1)
  assert.equal(
    price(run(flow, { ...start, text: '/stop' }, low.memory).memory, 420, 0).effects.length,
    0,
  )
  step.tracking = { durationMinutes: 55, everyMinutes: 0 }
  const finalOnly = price(first.memory, 500, 0)
  assert.equal(finalOnly.effects.length, 0)
  assert.doesNotMatch(price(finalOnly.memory, 555, 30).effects[0].text, /Infinity|NaN|%/)
  step.tracking = { durationMinutes: 0, everyMinutes: 0 }
  assert.equal(scenario.safeParse(flow).success, false)
  step.tracking = { durationMinutes: 0, everyMinutes: 60 }
  const offer = block('member', 'en')
  flow.steps.push(offer)
  step.requires = offer.id
  assert.equal(price(first.memory, 900, 77).effects.length, 0)
  assert.equal(run(flow, trigger(77), first.memory, [offer.id]).effects.length, 1)
  Object.assign(offer, { tracking: step.tracking })
  assert.equal(scenario.safeParse(flow).success, false)
})
