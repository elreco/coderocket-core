// Run from the extracted ZIP with its own code, plugins and clean SQLite instance.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const load = path => import(pathToFileURL(path).href)
const { scenario } = await load('engine/index.ts')
const { Runtime } = await load('lib/runtime.ts')
const { Store } = await load('lib/store.ts')
const { Plugins } = await load('lib/extensions.ts')
const flow = scenario.parse(JSON.parse(readFileSync('bot.json', 'utf8')))
assert.equal(flow.name, 'One Van Detailing')
const id = 'sample'
const db = new Store(':memory:')
const rt = new Runtime(db, new Plugins())
const realNow = Date.now

// The example always runs on a Monday morning, even if your machine is in a different time zone.
function client(chat) {
  let response
  function send(text, callback) {
    const capture = []
    rt.event(id, { type: 'message', text, callback }, 'local', {
      chat, ticket: crypto.randomUUID(), capture,
    })
    response = capture[0]
    assert.ok(response?.text, 'No response for ' + text)
    return response
  }
  function tap(pattern) {
    const choice = response.buttons?.find(({ text }) => pattern.test(text))
    assert.ok(choice, 'Missing button ' + pattern + ' in ' + JSON.stringify(response.buttons))
    return send(choice.text, choice.callback_data)
  }
  function openDay() {
    send('/book')
    tap(/^Express wash/)
    return tap(/Mon 4 Jan/)
  }
  return { send, tap, openDay }
}
function booking() {
  const rows = db.all('select chat,detail from fulfilments where bot=?', id)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].chat, 'A')
  return JSON.parse(rows[0].detail)
}
try {
  Date.now = () => Date.parse('2027-01-04T07:00:00Z')
  const bot = db.save(flow, id)
  await rt.start(id, bot.rev, 'local')
  const first = client('A')
  const second = client('B')
  assert.match(first.send('/packages').text, /30 min to travel/)
  for (const customer of [first, second]) {
    customer.openDay()
    customer.tap(/^10:00$/)
  }
  console.log('Both clients have the same 10:00 confirmation on screen.')
  first.tap(/^Confirm/)
  const accepted = booking()
  assert.equal(accepted.end - accepted.at, 90 * 60_000)
  const conflict = second.tap(/^Confirm/)
  assert.match(conflict.text, /unavailable/)
  const offered = conflict.buttons.map(b => b.text)
  assert.equal(offered[0], '11:30')
  assert.ok(!offered.includes('11:00'))
  assert.equal(booking().id, accepted.id)
  console.log('A books 10:00. B sees ' + offered[0] + ' after the wash and travel time.')
  const history = second.send('/history')
  assert.doesNotMatch(history.text, /Express wash/)
  assert.ok(!history.buttons?.some(b => /Manage/.test(b.text)))
  first.send('/history')
  first.tap(/Manage/)
  first.tap(/Reschedule/)
  first.tap(/^Full detail/)
  first.tap(/Mon 4 Jan/)
  first.tap(/^09:00$/)
  first.tap(/^Confirm/)
  const moved = booking()
  assert.equal(moved.id, accepted.id)
  assert.equal(moved.end - moved.at, 150 * 60_000)
  first.send('/history')
  first.tap(/Manage/)
  first.tap(/Cancel booking/)
  assert.equal(booking().status, 'cancelled')
  assert.ok(second.openDay().buttons.some(b => b.text === '10:00'))
  console.log('PASS · one van · separate histories · next opening 11:30 · moved · cancelled · 10:00 available again')
} finally {
  Date.now = realNow
  db.close()
}
