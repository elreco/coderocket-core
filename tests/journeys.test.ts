import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calendarSlots,
  studioPreset,
  scenario,
  localBuild,
  emptyLedger,
  run,
  type Flow,
  type Ledger,
  type Memory,
  type Entry,
  type Effect,
  ledgerRow,
} from '../engine'
import { Store } from '../lib/store'
import { Runtime } from '../lib/runtime'
import { archive } from '../lib/archive'
import { decodeTap } from '../lib/telegram'
import { createAI } from '../lib/ai'
import { unzipSync } from 'fflate'
const now = Date.parse('2026-12-28T07:00Z')
test('AI restaurant draft, Mini App and price edit preserve existing products and support', async (t) => {
  const ai = createAI({ openAIEnabled: () => true, openAIModel: () => 'fixture' })
  const seed = studioPreset('restaurant', 'en')
  const { store, ...base } = seed.steps[0]
  const offer = {
    ...base,
    id: 'menu',
    requires: '',
    questions: [],
    catalog: null,
    calendar: null,
    branches: [],
    business: null,
    tracking: null,
  }
  const reply = {
    name: 'Kitchen',
    welcome: 'Choose a category',
    locale: 'en',
    unsupported: false,
    preset: 'restaurant',
    mini: { title: 'Kitchen', accent: '#1083ac', dashboard: true },
    steps: [offer],
  }
  let answer: unknown = reply
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(answer) }] }],
    }),
  )
  const draft = await ai.generate('Restaurant Mini App', 'en', 'OpenAI')
  assert.ok(draft.sample && draft.guided && draft.mini)
  assert.ok(draft.steps.some((s) => s.kind === 'support'))
  const current = draft.steps[0].store!
  const changed = { ...current.products[0], price: 999 }
  answer = {
    ...reply,
    preset: null,
    mini: null,
    steps: [
      {
        ...offer,
        id: draft.steps[0].id,
        catalog: {
          currency: current.currency,
          fulfilment: current.fulfilment,
          delivery: current.delivery,
          products: [changed],
        },
      },
    ],
  }
  const next = await ai.generate('Change the small pizza to 9.99', 'en', 'OpenAI', draft)
  assert.deepEqual(next.mini, draft.mini)
  assert.deepEqual(next.steps[0].store?.products, [changed, ...current.products.slice(1)])
  assert.deepEqual(next.steps[1], draft.steps[1])
})
function session(f: Flow, records: Entry[] = [], own = true) {
  let memory: Memory = {},
    reply: Effect
  function send(text: string, callback?: string, at = now) {
    const view: Ledger = emptyLedger()
    for (const entry of records) ledgerRow(view, entry, own, at)
    const r = run(f, { text, type: 'message', callback }, memory, [], undefined, {}, at, view)
    memory = JSON.parse(JSON.stringify(r.memory))
    reply = r.effects[0]
    if (reply.entry) {
      const i = records.findIndex((x) => x.id === reply.entry!.id)
      if (i >= 0) records[i] = reply.entry
      else records.push(reply.entry)
    }
    return reply
  }
  function button(re: RegExp) {
    const btn = reply.buttons?.find((v) => re.test(v.text))
    assert.ok(btn, re + ' missing in ' + JSON.stringify(reply))
    return btn
  }
  const tap = (re: RegExp) => {
    const b = button(re)
    return send(b.text, b.callback_data)
  }
  return { send, tap, button, records, read: () => memory }
}
test('A calendar is DST safe, skips overlapping slots, changes and cancels in the same booking', () => {
  const f = studioPreset('barber-shop', 'en'),
    c = f.steps[0].calendar!
  c.days.push(0)
  c.zone = 'Europe/Paris'
  c.open = '01:00'
  c.close = '05:00'
  const spring = calendarSlots(c, '2026-03-29', 0, 0, Date.parse('2026-03-28T10:00Z'), emptyLedger())
  assert.ok(spring.some((x) => x.label === '03:00'))
  assert.ok(!spring.some((x) => x.label.startsWith('02:')))
  const autumn = calendarSlots(c, '2026-10-25', 0, 0, Date.parse('2026-10-24T10:00Z'), emptyLedger())
  assert.equal(autumn.filter((x) => x.label === '02:00').length, 1)
  c.open = '10:00'
  c.close = '18:00'
  const a = session(f),
    b = session(f, a.records, false)
  for (const client of [a, b]) {
    client.send('/start')
    client.tap(/Book a time/)
    client.tap(/Cut and beard/)
    client.tap(/Sam/)
    client.tap(/28 Dec/)
    client.tap(/^10:00/)
  }
  assert.equal(a.records.length, 0)
  const old = a.button(/Confirm/)
  a.tap(/Confirm/)
  assert.match(b.tap(/Confirm/).text, /unavailable/)
  assert.equal(a.records.length, 1)
  assert.equal(
    b.read().panel?.actions.some((v) => v.label === '11:00'),
    false,
  )
  assert.match(a.send(old.text, old.callback_data).text, /expired/)
  a.send('/history')
  a.tap(/Manage/)
  a.tap(/Reschedule/)
  a.tap(/Haircut/)
  a.tap(/Sam/)
  a.tap(/28 Dec/)
  a.tap(/^11:00/)
  a.tap(/Confirm/)
  assert.equal(a.records.length, 1)
  assert.equal(a.records[0].service, 'Haircut')
  a.tap(/activity/)
  a.tap(/Manage/)
  a.tap(/Cancel booking/)
  assert.equal(a.records[0].status, 'cancelled')
})
test('Order quantities, prices, sales, fulfilment and discount come exclusively from the current store', async () => {
  const f = localBuild('Create a Telegram bot for my restaurant.', 'en')
  f.steps[0].store!.products[0].stock = 1
  const a = session(f),
    b = session(f, a.records, false)
  for (const client of [a, b]) {
    client.send('/shop')
    client.tap(/^Pizza$/)
    client.tap(/26 cm/)
    client.tap(/Add to cart/)
    client.tap(/Promo code/)
    assert.match(client.send('WRONG').text, /not valid/)
    client.send('hello')
    client.tap(/Checkout/)
    client.tap(/Delivery/)
    client.send('Sample 12, Test Lane')
  }
  assert.equal(a.records.length, 0)
  a.tap(/Confirm order/)
  assert.equal(a.records[0].total, 1425)
  assert.match(b.tap(/Confirm order/).text, /Stock changed/)
  assert.equal(a.records.length, 1)
  assert.ok(!JSON.stringify(b.send('/history')).includes('Test Lane'))
  const files = unzipSync(await archive(f, process.cwd()))
  assert.ok(files['engine/journeys.ts'] && files['engine/studio.ts'])
})
test('The SQLite runner isolates action identifiers by bot and commits an order only once', async () => {
  const db = new Store(':memory:'),
    rt = new Runtime(db),
    f = studioPreset('restaurant', 'en')
  const { id } = db.save(f)
  await rt.start(id, 1, 'local')
  let n = 0
  const send = (chat: string, text: string, callback?: string) =>
    rt.event(id, { type: 'message', text, callback }, 'local', { chat, ticket: String(n++) })
  function button(label: RegExp) {
    const mem = JSON.parse(
      String(db.get('select memory from audience where bot=? and chat=?', id, '1')?.memory),
    ) as Memory
    const i = mem.panel!.actions.findIndex((v) => label.test(v.label))
    assert.ok(i >= 0)
    return 'cr:' + mem.panel!.id + ':' + i
  }
  send('1', '/shop')
  for (const v of [/^Pizza$/, /26 cm/, /Add to cart/, /Checkout/, /Pick up/]) send('1', 'tap', button(v))
  send('1', 'Emma')
  const token = button(/Confirm order/)
  send('2', 'tap', token)
  assert.equal(db.all('select * from fulfilments').length, 0)
  send('1', 'tap', token)
  send('1', 'tap', token)
  assert.equal(db.all('select * from fulfilments').length, 1)
  db.close()
})
test('Untrusted Telegram callbacks, forged choices, stale config and invalid media are rejected', async () => {
  assert.equal(
    await decodeTap(
      {
        from: { id: 99 },
        id: 'a',
        message: { chat: { type: 'private', id: 10 } },
        data: 'cr:123456789012:0',
      },
      '',
    ),
    undefined,
  )
  const f = studioPreset('beauty-salon', 'fr'),
    a = session(f)
  a.send('/book')
  const first = a.button(/Coupe/)
  assert.match(a.send('', first.callback_data, now + 910000).text, /expiré/)
  a.send('/book')
  f.steps[0].calendar!.zone = 'Europe/Berlin'
  assert.match(a.tap(/Coupe/).text, /terminée/)
  assert.equal(
    scenario.safeParse({
      ...f,
      steps: [{ ...f.steps[0], calendar: { ...f.steps[0].calendar, zone: 'bad-zone' } }],
    }).success,
    false,
  )
  assert.equal(
    scenario.safeParse({
      ...f,
      steps: [
        {
          ...f.steps[0],
          kind: 'reply',
          calendar: undefined,
          media: [{ type: 'photo', url: 'http://localhost' }],
        },
      ],
    }).success,
    false,
  )
})
test('Guided choices route the next question and Back goes to the last visible answer', () => {
  const f = studioPreset('restaurant', 'en')
  const support = f.steps.find((s) => s.kind === 'support')!
  support.questions = ['Reason?|Pickup|Delivery', 'Address', 'Name']
  support.branches = [{ source: 0, question: 1, choice: 1 }]
  const s = session(scenario.parse(f))
  s.send('/support')
  assert.equal(s.tap(/Pickup/).text, 'Name')
  assert.match(s.tap(/Back/).text, /Reason/)
  assert.equal(s.tap(/Delivery/).text, 'Address')
  s.send('Example road')
  assert.match(s.send('Demo').text, /Address Example road/)
  s.send('/support')
  s.tap(/Pickup/)
  assert.doesNotMatch(s.send('Demo').text, /Address/)
})
test('Personal cart offer, opt-in, schedule, tag, redemption, opt-out and cancellation at dispatch', async () => {
  const { followups, canNotify } = await import('../engine')
  const f = studioPreset('restaurant', 'en')
  f.followups = [
    {
      id: crypto.randomUUID(),
      event: 'cart',
      delay: 30,
      tag: 'VIP',
      at: 0,
      percent: 15,
      text: 'Come back',
    },
  ]
  const s = session(f)
  s.send('/start')
  s.send('/subscribe')
  s.send('/shop')
  s.tap(/^Pizza$/)
  s.tap(/26 cm/)
  s.tap(/Add to cart/)
  const at = now + 1800001
  const m = s.read()
  assert.equal(followups(f, m, [], [], at).length, 0)
  m.client!.tags = ['VIP']
  assert.equal(followups(f, m, [], [], now + 50000).length, 0)
  const notice = followups(f, m, [], [], at)[0]
  assert.match(notice.text, /CR-[A-Z0-9]{8}/)
  assert.equal(canNotify(notice, m, []), true)
  assert.equal(followups(f, m, [], [], at + 10000).length, 0)
  const code = m.client!.voucher!.code
  s.send('/cart', undefined, at)
  s.tap(/Promo code/)
  s.send(code)
  s.tap(/Checkout/)
  s.tap(/Pick up/)
  s.send('Sample')
  s.tap(/Confirm order/)
  assert.equal(s.records[0].total, 1062)
  assert.equal(s.read().client?.voucher, undefined)
  assert.equal(canNotify(notice, s.read(), []), false)
  s.send('/unsubscribe')
  assert.equal(s.read().client?.subscribedAt, undefined)
  const booking: Entry = {
    kind: 'booking',
    id: crypto.randomUUID(),
    step: 'x',
    at: at + 10 * 60000,
    status: 'accepted',
    created: now,
    summary: 'test',
    reminder: 15,
  }
  const reminder = followups(f, s.read(), [booking], [], at)[0]
  assert.equal(canNotify(reminder, s.read(), [booking]), true)
  assert.equal(canNotify(reminder, s.read(), [{ ...booking, status: 'cancelled' }]), false)
  assert.equal(followups(f, s.read(), [booking], [], at + 50000).length, 0)
})
test('An on-site deposit belongs to one booking, one buyer and never grants digital access', async () => {
  const { invoicePayload, product, rights } = await import('../lib/telegram')
  const { depositStep } = await import('../engine')
  const f = studioPreset('barber-shop', 'en')
  f.steps[0].calendar!.deposit = {
    onsite: true,
    amount: 1500,
    currency: 'EUR',
    terms: 'Contact the salon to cancel',
  }
  const s = session(scenario.parse(f))
  s.send('/book')
  s.tap(/Haircut/)
  s.tap(/Sam/)
  s.tap(/28 Dec/)
  s.tap(/^10:00/)
  s.tap(/Confirm booking/)
  const e = s.tap(/Pay deposit/)
  assert.equal(e.type, 'invoice')
  const entry = s.records[0]
  assert.equal(e.step?.id, entry.id)
  const q = { invoice_payload: invoicePayload(e.step!, '123'), total_amount: 1500, currency: 'EUR' }
  const checkout = { ...f, steps: [depositStep(entry, f, now)!] }
  assert.ok(product(checkout, q, '123'))
  assert.equal(product(checkout, q, '124'), undefined)
  assert.equal(product(checkout, { ...q, currency: 'XTR' }, '123'), undefined)
  assert.deepEqual(rights([{ step: entry.id, currency: 'EUR', units: 300 }]).paid, [])
  assert.equal(depositStep({ ...entry, status: 'cancelled' }, f, now), undefined)
})
test('Validate private integration destinations and reject credentials in exports', async () => {
  const { validateConnector } = await import('../lib/connect')
  validateConnector('slack', 'https://hooks.slack.com/services/example/sample/demo')
  validateConnector('zapier', 'https://hooks.zapier.com/hooks/catch/example/sample')
  assert.throws(() => validateConnector('slack', 'https://example.com/services/sample'))
  assert.throws(() => validateConnector('notion', '{"page":"bad"}'))
  assert.throws(() => validateConnector('airtable', '{}'))
  const f = studioPreset('beauty-salon', 'en')
  f.welcome = 'https://hooks.slack.com/services/example/sample/demo'
  await assert.rejects(archive(f, process.cwd()), /credential/)
})
