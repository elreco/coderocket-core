// From the Core checkout after npm ci: node --import tsx examples/try.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { unzipSync } from 'fflate'
import { archive } from '../lib/archive.ts'

const root = fileURLToPath(new URL('../', import.meta.url))
const names = ['luna-pizza', 'briefbot', 'one-van']
const requested = process.argv.slice(2)
if (requested.length > 1 || (requested.length && !names.includes(requested[0]))) {
  console.error('Usage: node --import tsx examples/try.mjs [luna-pizza|briefbot|one-van]')
  process.exit(1)
}

for (const name of requested.length ? requested : names) {
  const sample = join(root, 'examples', name)
  const flow = JSON.parse(readFileSync(join(sample, name + '.json'), 'utf8'))
  const files = unzipSync(await archive(flow, root))
  // Only dependencies are shared with the checkout. The exported runner, configuration,
  // temporary files and SQLite data live in a new directory for each example.
  const cwd = mkdtempSync(join(root, '.try-core-'))
  try {
    for (const [file, contents] of Object.entries(files)) {
      const dest = resolve(cwd, file)
      assert.equal(relative(cwd, dest).split(sep).join('/'), file)
      mkdirSync(dirname(dest), { recursive: true })
      writeFileSync(dest, contents, { flag: 'wx' })
    }
    const env = {
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      CORE_DATA: join(cwd, 'data'),
      TMPDIR: cwd, TEMP: cwd, TMP: cwd,
    }
    const run = (args, input = '') => execFileSync(process.execPath, args, {
      cwd, env, input, encoding: 'utf8', timeout: 60000,
    })
    console.log('\n' + flow.name + ' · local export · sample messages only')
    if (name === 'one-van') {
      process.stdout.write(run(['--import', 'tsx', join(sample, 'replay.mjs')]))
    } else if (name === 'luna-pizza') {
      // Reuse the same standalone check that works with a ZIP downloaded from Studio.
      process.stdout.write(run([join(sample, 'replay.mjs')]))
    } else {
      const input = readFileSync(join(sample, 'messages.ndjson'), 'utf8')
      const events = input.trim().split(/\r?\n/).map(line => JSON.parse(line))
      const output = run(['--import', 'tsx', 'lib/runner.ts', '--local'], input)
      const replies = output.trim().split(/\r?\n/).map(line => JSON.parse(line))
      assert.equal(replies.length, events.length)
      for (const [index, reply] of replies.entries()) {
        assert.ok(reply.messages?.length, 'Missing reply at message ' + (index + 1))
        console.log('>', events[index].text)
        console.log(reply.messages.join('\n'))
      }
      assert.deepEqual(replies.at(-1).messages, ['Booking confirmed · ' + events.at(-1).text])
      console.log('PASS · booking confirmed after ' + events.length + ' messages')
    }
  } finally {
    rmSync(cwd, { recursive: true, force: true, maxRetries: 3 })
  }
}
