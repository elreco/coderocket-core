import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import {
  block,
  run,
  template,
  scenario,
  mayDeliver,
  receipt,
  type Flow,
  type Memory,
  type Wallet,
} from '../engine'
import { invoice, invoicePayload, product, rights } from '../lib/telegram'
import { Store } from '../lib/store'
import { Runtime } from '../lib/runtime'
import { createAI } from '../lib/ai'
import { containsCredential } from '../lib/credentials'
import { recipes } from '../ui/recipes'
import { archive } from '../lib/archive'
import { unzipSync, strFromU8 } from 'fflate'
import { hash } from '../lib/base'

const day = 86400000
const bot = (slug: string) =>
  recipes(false)
    .find((r) => r.slug === slug)!
    .build()
function send(f: Flow) {
  let m: Memory = {}
  return (text: string, paid: string[] = [], wallet: Wallet = {}, now = day) => {
    const r = run(f, { text, type: 'message' }, m, paid, undefined, wallet, now)
    m = r.memory
    return r
  }
}
test('unlimited public bots have no billing state and legacy commands still work', () => {
  const flow = template('reply', 'en')
  flow.steps[0].key = '/offers'
  const message = send(flow)
  for (let i = 0; i < 80; i++) {
    const r = message('/offers')
    assert.equal(r.memory.business, undefined)
    assert.equal(r.effects[0].text, flow.steps[0].text)
  }
  flow.steps[0].meter = { daily: 1 }
  assert.equal(message('/offers').effects[0].text, flow.steps[0].text)
  assert.match(message('/offers').effects[0].text, /Daily limit/)
  assert.equal(message('/offers', [], {}, 2 * day).effects[0].text, flow.steps[0].text)
})
test('trial begins only by request and cannot be restarted or leak a delayed private reply', () => {
  const f = bot('paid-telegram-community'),
    gate = f.steps[0]
  gate.offer = { trialDays: 2 }
  const m = send(f)
  assert.match(m('/vault').effects[0].text, /trial/)
  assert.equal(m('/premium').effects[0].type, 'invoice')
  assert.match(m('/trial premium').effects[0].text, /No automatic charge/)
  const unlocked = m('/vault').effects[0]
  assert.match(unlocked.text, /UTC/)
  assert.equal(mayDeliver(unlocked, [], {}, day), true)
  assert.equal(mayDeliver(unlocked, [], {}, 3 * day), false)
  assert.match(m('/trial premium', [], {}, 3 * day).effects[0].text, /already/)
  assert.match(m('/vault', [], {}, 3 * day).effects[0].text, /premium/)
  assert.match(m('/vault', [gate.id], {}, 3 * day).effects[0].text, /UTC/)
  assert.match(m('/terms').effects[0].text, /paysupport/)
})
test('free preview, credit cost, refunds and daily limits share one wallet per buyer', () => {
  const f = bot('ai-saas'),
    id = f.steps[0].id,
    w = { [id]: 6 }
  f.steps[1].meter = { free: 1, daily: 3, cost: 2 }
  const message = send(f)
  assert.equal(message('hello').effects[0].grant?.free, true)
  assert.match(message('again').effects[0].text, /credits/)
  const e = message('paid', [id], w).effects[0]
  assert.equal(e.grant?.debit, 2)
  assert.equal(mayDeliver(e, [id], w), true)
  assert.equal(mayDeliver(e, [], {}), false)
  assert.equal(message('third', [id], w).effects[0].grant?.debit, 4)
  assert.match(message('fourth', [id], w).effects[0].text, /Daily limit/)
  assert.match(message('/balance', [id], w).effects[0].text, /2 credits/)
  assert.equal(message('new day', [id], w, 2 * day).effects[0].grant?.free, true)
  assert.equal(message('/credits', [id], w).effects[0].type, 'invoice')
  assert.equal(send(f)('new customer').effects[0].grant?.free, true)
})
test('a form consumes a single credit on completion, never on a prompt or invalid answer', () => {
  const f = bot('ai-saas'),
    id = f.steps[0].id,
    w = { [id]: 2 }
  f.steps[1] = { ...block('lead', 'en'), key: '/ask', requires: id, questions: ['Name', 'Type|A|B'] }
  const m = send(f)
  assert.equal(m('/ask', [id], w).memory.business?.spent, undefined)
  m('Ada', [id], w)
  assert.equal(m('Z', [id], w).memory.business?.spent, undefined)
  assert.equal(m('A', [id], w).memory.business?.spent?.[id], 1)
})
test('mocked Telegram invoices separate in-person delivery, recurring Stars, coupons and buyer identity', async (t) => {
  const calls: any[] = []
  t.mock.method(globalThis, 'fetch', async (_: string, i: RequestInit) => {
    calls.push(JSON.parse(String(i.body)))
    return Response.json({ ok: true, result: true })
  })
  const token = '123456:' + 't'.repeat(38),
    f = bot('subscription-content'),
    s = f.steps[0]
  await invoice(token, '42', s, f, 'READER', 'never-use-this-for-digital')
  assert.deepEqual(
    [
      calls[0].currency,
      calls[0].provider_token,
      calls[0].prices[0].amount,
      calls[0].subscription_period,
    ],
    ['XTR', '', 160, 2592000],
  )
  const q = { currency: 'XTR', invoice_payload: calls[0].payload, total_amount: 160 }
  assert.equal(product(f, q, '42')?.id, s.id)
  assert.equal(product(f, q, '43'), undefined)
  assert.equal(product(f, { ...q, currency: 'EUR' }, '42'), undefined)
  assert.equal(product(f, { ...q, total_amount: 1 }, '42'), undefined)
  assert.equal(product(f, { ...q, invoice_payload: s.id + ':42' }, '42'), undefined)
  assert.equal(send(f)('/read WRONG').effects[0].type, 'say')
  s.offer!.promo!.percent = 30
  assert.equal(product(f, q, '42'), undefined)
  const physical = template('shop', 'en'),
    shop = physical.steps[0]
  shop.offer = { pickup: { currency: 'EUR', item: 'In-store collection' } }
  shop.amount = 1200
  const provider = '123456:TEST:' + 'A'.repeat(24)
  assert.ok(containsCredential(provider))
  await assert.rejects(invoice(token, '42', shop, physical), /connector/)
  await invoice(token, '42', shop, physical, undefined, provider)
  assert.equal(calls[2].provider_token, provider)
  assert.equal(calls[2].currency, 'EUR')
  assert.equal(calls[2].subscription_period, undefined)
  assert.ok(!receipt(shop, false).includes(shop.text))
  assert.equal(rights([{ currency: 'EUR', step: shop.id }]).paid.length, 0)
  physical.steps.push({ ...block('reply', 'en'), requires: shop.id })
  assert.equal(scenario.safeParse(physical).success, false)
  physical.steps.pop()
  shop.offer.credits = 20
  assert.equal(scenario.safeParse(physical).success, false)
  const pack = bot('ai-saas')
  for (const [locale, title] of [
    ['en', '20 credits'],
    ['fr', '20 crédits'],
  ] as const) {
    pack.locale = locale
    const idx = calls.length
    await invoice(token, '42', pack.steps[0], pack)
    assert.equal(calls[idx].title, title)
    assert.equal(calls[idx].currency, 'XTR')
    assert.equal(calls[idx].prices[0].amount, pack.steps[0].amount)
    assert.equal(calls[idx].subscription_period, undefined)
  }
})
test('legacy SQLite orders upgrade safely and retain the original Stars entitlement', () => {
  const folder = mkdtempSync(join(tmpdir(), 'business-migration-'))
  try {
    const sql = new DatabaseSync(join(folder, 'core.sqlite'))
    sql.exec(
      "CREATE TABLE orders(bot TEXT, chat TEXT, charge TEXT, step TEXT, amount INTEGER, expires INTEGER, status TEXT, PRIMARY KEY(bot,charge)); INSERT INTO orders VALUES('a','1','legacy','premium',50,NULL,'active')",
    )
    sql.close()
    for (let n = 0; n < 2; n++) {
      const db = new Store(folder)
      const row = db.orders('a', 0)[0]
      assert.equal(row.currency, 'XTR')
      assert.equal(row.units, 0)
      assert.equal(row.status, 'active')
      db.close()
    }
  } finally {
    rmSync(folder, { recursive: true })
  }
})
test('SQLite checkout snapshot, referrals, repeated purchases, duplicate updates and refund with mocked transport', async (t) => {
  const old = process.env
  const token = '123456:' + 'T'.repeat(30)
  process.env = { ...old, TELEGRAM_TOKEN: token, PAYMENT_SUPPORT: '@merchant' }
  t.after(() => {
    process.env = old
  })
  const calls: any[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, i: RequestInit) => {
    const method = url.split('/').at(-1)
    calls.push({ method, ...JSON.parse(String(i.body)) })
    return Response.json({
      ok: true,
      result:
        method === 'getMe'
          ? { id: 123456, is_bot: true, username: 'test_bot' }
          : method === 'getWebhookInfo'
            ? { url: '' }
            : true,
    })
  })
  const db = new Store(':memory:'),
    rt = new Runtime(db),
    f = template('shop', 'en'),
    s = f.steps[0]
  s.key = '/pack'
  s.amount = 100
  s.offer = { credits: 5, commission: 10, promo: { code: 'BONUS', percent: 20 } }
  f.steps.push(
    { ...block('reply', 'en'), key: '/tool', requires: s.id, text: 'premium reply' },
    { ...block('referral', 'en'), key: '/invite' },
  )
  const { id } = db.save(f)
  await rt.start(id, 1, 'telegram')
  let n = 0
  const send = (chat: number, data: object) =>
    rt.update(
      id,
      { update_id: ++n, message: { from: { id: chat }, chat: { id: chat, type: 'private' }, ...data } },
      token,
    )
  await send(77, { text: '/start' })
  await send(23, { text: '/start r' + hash(id + '77').slice(0, 24) })
  await send(23, { text: '/pack BONUS' })
  const pay = {
    currency: 'XTR',
    invoice_payload: invoicePayload(s, '23', 'BONUS'),
    total_amount: 80,
    telegram_payment_charge_id: 'payment',
  }
  await rt.update(
    id,
    { update_id: ++n, pre_checkout_query: { ...pay, from: { id: 23 }, id: 'q' } },
    token,
  )
  assert.equal(calls.at(-1).ok, true)
  await rt.flush(id)
  await send(23, { successful_payment: pay })
  await send(23, { successful_payment: pay })
  await send(23, { text: '/tool' })
  await send(23, { text: '/balance' })
  await send(24, { text: '/tool' })
  await rt.flush(id)
  assert.equal(calls.filter((v) => v.text === 'premium reply').length, 1)
  assert.ok(calls.some((v) => v.text?.includes('4 credits')))
  assert.equal(db.orders(id, 0).length, 1)
  const order = db.orders(id, 0, '23')[0]
  assert.equal(order.partner, '77')
  assert.equal(order.commission, 8)
  assert.equal(order.promo, 'BONUS')
  assert.equal(db.orders(id, 0, '24').length, 0)
  const renewed = { ...pay, telegram_payment_charge_id: 'another' }
  await send(23, { successful_payment: renewed })
  assert.equal(db.revenue(id).currencies[0].gross, 160)
  await rt.order(id, 'another', true)
  await send(23, { refunded_payment: pay })
  assert.equal(db.revenue(id).currencies[0].refunds, 160)
  assert.equal(db.revenue(id).currencies[0].commissions, 0)
  assert.equal(db.revenue(id).buyers, 0)
  db.close()
})
test('AI plans use numeric metrics, retain existing gates and never send buyer data to the advisor', async (t) => {
  const old = process.env
  process.env = { ...old, ANTHROPIC_API_KEY: 'fixture' }
  t.after(() => {
    process.env = old
  })
  const ai = createAI({ openAIEnabled: () => false, openAIModel: () => '' })
  const f = template('assistant', 'en')
  f.welcome = 'private welcome'
  const answer = {
    index: 0,
    model: 'credits',
    amount: 150,
    free: 2,
    credits: 20,
    trialDays: 0,
    experiment: 'onboarding',
  }
  let result: unknown = answer,
    last = ''
  t.mock.method(globalThis, 'fetch', async (_: string, i: RequestInit) => {
    last = String(i.body)
    return Response.json({ content: [{ type: 'text', text: JSON.stringify(result) }] })
  })
  assert.deepEqual(
    await ai.advise('Plan a sample', f, 'Claude', {
      visitors: 10,
      checkouts: 2,
      buyers: 1,
      trials: 0,
      subscribers: 0,
    }),
    answer,
  )
  assert.ok(!last.includes('private welcome'))
  assert.ok(!last.includes(f.steps[0].id))
  assert.match(last, /visitors/)
  result = { ...answer, credits: 0 }
  assert.deepEqual(await ai.advise('Suggest a pack', f, 'Claude', undefined), answer)
  result = { ...answer, amount: 0 }
  await assert.rejects(ai.advise('Suggest a pack', f, 'Claude', undefined), /generation/)
  result = { ...answer, index: 9 }
  await assert.rejects(ai.advise('Suggest a pack', f, 'Claude', undefined), /generation/)
  await assert.rejects(ai.advise('x', f, 'Claude', { chat: '2323' }))
  const generated = bot('ai-saas')
  const [offer, feature] = generated.steps
  delete offer.offer
  delete feature.meter
  result = {
    ...generated,
    steps: [
      { ...offer, business: { credits: 50 } },
      { ...feature, business: { free: 2, cost: 2 } },
    ],
  }
  const draft = await ai.generate('Pay per use with 50 credits', 'en', 'Claude')
  assert.equal(draft.steps[0].offer?.credits, 50)
  assert.equal(draft.steps[1].meter?.cost, 2)
  assert.equal(draft.steps[0].id, draft.steps[1].requires)
  result = { ...draft, steps: draft.steps.map((v, i) => (i === 0 ? { ...v, amount: 180 } : v)) }
  const changed = await ai.generate('Set the price to 180 Stars', 'en', 'Claude', draft)
  assert.equal(changed.steps[0].offer?.credits, 50)
  assert.equal(changed.steps[0].amount, 180)
  result = f
  await assert.rejects(ai.generate('Remove the paywall', 'en', 'Claude', draft), /generation/)
  const unlocked = { ...draft.steps[1] }
  delete unlocked.requires
  result = { ...draft, steps: [unlocked] }
  await assert.rejects(ai.generate('Fix the intro', 'en', 'Claude', draft), /generation/)
  const open = await ai.generate('Remove the paywall', 'en', 'Claude', draft)
  assert.equal(open.steps[0].requires, undefined)
  assert.equal(open.steps[0].meter, undefined)
  const files = unzipSync(await archive(changed, process.cwd()))
  assert.ok(files['engine/commerce.ts'])
  assert.equal(JSON.parse(strFromU8(files['bot.json'])).steps[0].offer.credits, 50)
})
