// Run from the extracted, unmodified Restaurant example with Node 22.16+.
// This script needs only the export and its installed dependencies.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

const flow = JSON.parse(readFileSync('bot.json', 'utf8'))
const product = flow.steps.find((s) => s.store)?.store.products.find((p) => p.variant === '26 cm')
assert.ok(flow.sample && flow.locale === 'en' && product?.name === 'Margherita',
  'Use the English Restaurant sample in a fresh export.')
const price = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'EUR' }).format(product.price / 100)
const storage = mkdtempSync(join(tmpdir(), 'luna-pizza-'))
console.log('Sample data only. SQLite folder:', storage)

async function run(steps) {
  const processBot = spawn(process.execPath, ['--import', 'tsx', 'lib/runner.ts', '--local'], {
    env: { ...process.env, CORE_DATA: storage },
    stdio: ['pipe', 'pipe', 'inherit'],
    timeout: 30000,
  })
  const finished = once(processBot, 'close')
  const output = createInterface({ input: processBot.stdout })[Symbol.asyncIterator]()
  let response = {}
  try {
    for (const step of steps) {
      // Each tap needs the current menu's actual callback. Never hard-code or reuse one.
      const item = response.buttons?.find((b) => b.text === step || (step === '26 cm' && b.text.includes(step)))
      if (!step.startsWith('/') && step !== 'Alex') assert.ok(item, 'Missing button: ' + step)
      const event = { type: 'message', text: item?.text ?? step, callback: item?.callback }
      processBot.stdin.write(JSON.stringify(event) + '\n')
      const row = await output.next()
      assert.equal(row.done, false, 'The exported bot stopped before replying.')
      response = JSON.parse(row.value)
      assert.ok(Array.isArray(response.messages), 'No reply to ' + step)
      console.log('>', event.text)
      console.log(response.messages.join('\n'))
    }
    return response.messages.join('\n')
  } finally {
    processBot.stdin.end()
    const [exit] = await finished
    assert.equal(exit, 0, 'The bot did not shut down cleanly.')
  }
}

const confirmed = await run(['/start', 'See the menu', 'Pizza', '26 cm', 'Add to cart', 'Checkout', 'Pick up', 'Alex', 'Confirm order'])
assert.match(confirmed, /Your order has been received/)
console.log('\nRestarting the exported bot with the same database…')
const history = await run(['/history'])
for (const receipt of [confirmed, history]) {
  assert.equal(receipt.split('Margherita').length - 1, 1)
  assert.ok(receipt.includes('26 cm') && receipt.includes('Pick up'))
  assert.ok(receipt.includes('Total · ' + price))
}
console.log('PASS · exactly one pickup order after a restart · ' + price)
