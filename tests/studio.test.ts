import test from 'node:test'
import assert from 'node:assert/strict'
import { run, type Memory } from '../engine'
import { eventDesk, blankBot } from '../ui/starter'
import { questionKeyboard } from '../lib/telegram'
import { profile } from '../lib/profile'
import { canvasPortrait } from '../ui/portrait'

test('Canvas JPEG drops color profiles and comments without altering image data', () => {
  const url = (hex: string) => 'data:image/jpeg;base64,' + Buffer.from(hex, 'hex').toString('base64')
  const header = 'ffd8ffe000040102'
  const table = 'ffdb00040102'
  const scan = 'ffda00040001ff00e2abcdffd9'
  const expected = url(header + table + scan)
  const icc = 'ffe2000e4943435f50524f46494c4500'
  assert.equal(canvasPortrait(expected), expected)
  assert.equal(canvasPortrait(url(header + icc + table + icc + 'fffe00040304' + scan)), expected)
  assert.equal(canvasPortrait(url(header + 'ffe1ffff' + scan)), '')
  assert.equal(canvasPortrait(url(header + 'ffdb0000' + scan)), '')
  assert.equal(canvasPortrait(url(header + table)), '')
  assert.equal(canvasPortrait('data:image/png;base64,AAAA'), '')
})

test('Event intake shows the right keyboard, retries invalid choices and clears on completion', () => {
  for (const fr of [true, false]) {
    const f = eventDesk(fr)
    let m: Memory = {}
    function send(text: string) {
      const { effects, memory } = run(f, { type: 'message', text }, m)
      m = memory
      return effects[0]
    }
    assert.match(send('/start').text, /Agent Arena/)
    assert.equal(send('/apply').choices?.length, 0)
    const c = send('Harbor')
    assert.equal(c.choices?.length, 3)
    assert.deepEqual(send('other').choices, c.choices)
    assert.equal(questionKeyboard(c.choices).reply_markup?.keyboard?.[0][0].text, c.choices![0])
    assert.deepEqual(questionKeyboard(send(c.choices![0]).choices), {
      reply_markup: { remove_keyboard: true },
    })
    const r = send('Weekly digest')
    assert.equal(r.type, 'record')
    assert.match(r.text, /Harbor/)
    assert.match(r.text, /Weekly digest/)
    assert.deepEqual(send('/book').choices, ['14:00', '14:30', '15:00'])
    const slot = send('14:30')
    assert.equal(slot.type, 'record')
    assert.equal(slot.text, '14:30')
    assert.deepEqual(slot.choices, [])
    assert.match(send('/tips').text, /90/)
    assert.equal(blankBot(fr).steps[0].key, '/hello')
  }
})
test('Profile changes use explicit bot identity and never upload invalid photos or credentials', async (t) => {
  const calls: string[] = []
  const token = '123:' + String('x').repeat(30)
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const method = url.split('/').pop()!
    const ok = method !== 'setMyDescription'
    calls.push(method)
    const result =
      method === 'getMe'
        ? { id: 123, is_bot: true, username: 'testbot', first_name: 'Test' }
        : method === 'getUserProfilePhotos'
          ? { photos: [] }
          : method === 'getMyCommands'
            ? []
            : method === 'getMyDescription'
              ? { description: 'Intro' }
              : method === 'getMyShortDescription'
                ? { short_description: 'Bio' }
                : true
    if (method === 'setMyName') assert.deepEqual(JSON.parse(String(init.body)), { name: 'Luna' })
    return Response.json({ ok, result })
  })
  const p = await profile(token, { read: true })
  assert.ok(
    'username' in p &&
      p.username === 'testbot' &&
      p.photo === null &&
      !JSON.stringify(p).includes(token),
  )
  const update = (changes: unknown, target = '123') => profile(token, { target, changes })
  await assert.rejects(update({ name: 'Other' }, '222'), /identity/)
  await assert.rejects(update({ photo: 'data:image/jpeg;base64,AAAA' }), /photo/)
  await assert.rejects(
    update({ name: 'Luna', description: '123456789:' + String('x').repeat(32) }),
    /credential/,
  )
  await assert.rejects(update({ photo: 'https://example.com/image.jpg' }), /photo/)
  await assert.rejects(
    update({
      commands: [
        { command: 'start', description: 'hi' },
        { command: 'start', description: 'hi' },
      ],
    }),
  )
  assert.equal(
    calls.some((c) => c.startsWith('set')),
    false,
  )
  assert.deepEqual(await update({ name: 'Luna', description: 'Intro', photo: null }), {
    done: ['name'],
    complete: false,
  })
  assert.deepEqual(await update({ short_description: 'Hello', photo: null }), {
    done: ['short_description', 'photo'],
    complete: true,
  })
  assert.equal(calls.filter((c) => c === 'removeMyProfilePhoto').length, 1)
})
