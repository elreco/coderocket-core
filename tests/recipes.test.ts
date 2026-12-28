import test from 'node:test'
import assert from 'node:assert/strict'
import { localBuild, scenario, run, type Flow, type Memory, type Signal, block } from '../engine'
import { recipes } from '../ui/recipes'
import { containsCredential } from '../lib/credentials'
import { archive } from '../lib/archive'
import { unzipSync, strFromU8 } from 'fflate'
function chat(f: Flow) {
  let m: Memory = {}
  return (v: string | Signal, paid: string[] = []) => {
    const result = run(f, typeof v === 'string' ? { type: 'message', text: v } : v, m, paid)
    m = result.memory
    return result.effects
  }
}
for (const fr of [false, true])
  test('twenty-two independent recipes and real effects in ' + (fr ? 'fr' : 'en'), async () => {
    const all = recipes(fr)
    assert.equal(new Set(all.map((r) => r.slug)).size, 22)
    assert.equal(all.filter((r) => r.business).length, 14)
    for (const r of all) {
      const f = r.build()
      assert.notEqual(f.steps[0].id, r.build().steps[0].id)
      assert.ok(!f.steps.some((s) => s.kind === 'script'))
      const send = chat(f)
      assert.equal(send('/start').length, 1)
      const step = f.steps[0]
      switch (r.slug) {
        case 'ecommerce-stock-alert':
        case 'product-price-tracker':
        case 'crypto-price-alert': {
          const hit: Signal = {
            type: 'price',
            key: step.key,
            value: step.amount + (step.below ? -1 : 1),
            text: '',
          }
          assert.match(send(hit)[0].text, new RegExp(String(hit.value)))
          assert.equal(send(hit).length, 0)
          send({ ...hit, value: step.amount })
          assert.equal(send(hit).length, 1)
          break
        }
        case 'paid-telegram-community':
          assert.match(send('/vault')[0].text, /premium/)
          assert.equal(send('/premium')[0].type, 'invoice')
          assert.match(send('/vault', [step.id])[0].text, /UTC/)
          assert.match(send('/vault')[0].text, /premium/)
          break
        case 'premium-alerts': {
          assert.equal(send({ type: 'price', key: 'BTC', value: 72000, text: '' }).length, 0)
          send('/trial premium')
          assert.equal(send({ type: 'price', key: 'BTC', value: 72000, text: '' }).length, 1)
          break
        }
        case 'ai-saas':
          assert.equal(send('First')[0].type, 'ai')
          assert.equal(send('Second')[0].type, 'ai')
          assert.match(send('Third')[0].text, /credits/)
          assert.equal(send('/credits')[0].type, 'invoice')
          break
        case 'subscription-content':
          assert.match(send('/read READER')[0].text, /160/)
          assert.equal(send({ type: 'schedule', key: '09:00', text: '', id: '1' }, [step.id]).length, 1)
          break
        case 'digital-products':
          assert.equal(send('/buy')[0].type, 'invoice')
          assert.match(send('/guide')[0].text, /buy/)
          assert.match(send('/guide', [step.id])[0].text, /10/)
          break
        case 'ai-faq':
          assert.match(send('/hours')[0].text, /UTC/)
          assert.equal(send('FAQ')[0].type, 'ai')
          break
        case 'ai-customer-support':
          assert.equal(send('question')[0].type, 'ai')
          assert.equal(send('/ticket parcel')[0].type, 'record')
          break
        case 'appointment-booking':
          assert.ok(step.calendar && f.sample)
          assert.match(send('/book')[0].buttons![0].text, fr ? /Premier entretien/ : /First meeting/)
          assert.ok(localBuild(fr ? 'réservation' : 'book an appointment', f.locale).steps[0].calendar)
          break
        case 'affiliate-marketing':
          assert.match(send('/deal')[0].text, /commission/)
          assert.match(send('/invite')[0].text, /t\.me/)
          break
        case 'lead-generation':
          send('/contact project')
          assert.match(send('invalid')[0].text, /cancel/)
          assert.equal(send(fr ? 'Plus tard' : 'Later')[0].type, 'say')
          assert.match(send('chat')[0].text, /project/)
          break
        case 'rss-news': {
          const article: Signal = { type: 'rss', key: step.key, text: 'news', id: '1' }
          assert.match(send(article)[0].text, /news/)
          assert.equal(send(article).length, 0)
          break
        }
        case 'ecommerce-store':
        case 'restaurant':
          assert.ok(send('/shop')[0].buttons!.length >= 2)
          break
        case 'fitness-coach':
        case 'beauty-salon':
        case 'barber-shop':
        case 'language-tutor':
          assert.ok(send('/book')[0].buttons!.length >= 3)
          break
        case 'online-course':
          assert.match(send('/lesson')[0].text, /résultat|result/)
          break
        case 'personal-ai-assistant':
          assert.equal(send('Help me plan')[0].type, 'ai')
          break
        default:
          assert.fail('Missing fixture')
      }
    }
  })
test('conversations stay separate, honor cancellation, timeout, membership changes and routing', () => {
  const flow = recipes(false)
    .find((r) => r.slug === 'lead-generation')!
    .build()
  const a = chat(flow),
    b = chat(flow)
  a('/contact project A')
  b('/contact project B')
  a('Later')
  assert.match(a('chat')[0].text, /project A/)
  b('/cancel')
  assert.deepEqual(b('Later'), [])
  const x = run(flow, { type: 'message', text: '/contact private' })
  const expired = run(
    flow,
    { type: 'message', text: 'Later' },
    { form: { ...x.memory.form!, until: 1 } },
  )
  assert.equal(expired.memory.form, undefined)
  assert.equal(expired.effects[0].type, 'say')
  const pass = block('member', 'en')
  flow.steps.push(pass)
  flow.steps[0].requires = pass.id
  a('/contact test', [pass.id])
  assert.match(a('Later')[0].text, /members only/i)
  const forward = { ...flow.steps[0], kind: 'forward' as const, requires: undefined }
  const visitor = chat(scenario.parse({ ...flow, steps: [forward] }))
  visitor('/contact service')
  visitor('Later')
  assert.equal(visitor('email')[0].type, 'forward')
  assert.throws(() => localBuild('operate a spacecraft', 'en'), /unsupported/)
  assert.throws(() => localBuild('buy BTC automatically', 'en'), /unsupported/)
})
test('no credentials in editable code packages or example environment', async () => {
  const flow = recipes(false)[0].build()
  const fake = 'sk-' + 'X'.repeat(35)
  assert.ok(containsCredential(fake))
  assert.ok(containsCredential('-'.repeat(5) + 'BEGIN OPENSSH PRIVATE KEY' + '-'.repeat(5)))
  await assert.rejects(archive({ ...flow, welcome: fake }, process.cwd()), /credential/)
  const files = unzipSync(await archive(flow, process.cwd()))
  assert.deepEqual(JSON.parse(strFromU8(files['bot.json'])), flow)
  for (const line of strFromU8(files['.env.example']).trim().split('\n'))
    assert.match(line, /^[A-Z_]+=({})?$/)
  assert.ok(!Object.keys(files).some((path) => /^(?:web|ui|db|server)\//.test(path)))
})
