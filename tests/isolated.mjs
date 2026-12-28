import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url))
const tmp = mkdtempSync(join(tmpdir(), 'core-acceptance-'))
const name = 'cr-' + randomUUID().slice(0, 12)
const image = name + '-studio',
  bot = name + '-bot'
const env = { ...process.env }
delete env.DOCKER_DEFAULT_PLATFORM
function docker(args, input, optional = false) {
  const r = spawnSync('docker', args, {
    cwd: root,
    env,
    input,
    encoding: 'utf8',
    timeout: 300000,
    maxBuffer: 4 * 1024 * 1024,
  })
  if (r.status !== 0 && !optional)
    throw new Error((r.stderr || r.stdout || r.error?.message || 'Docker failed').slice(-2600))
  return r.stdout?.trim()
}
const price = (value) => ({ type: 'price', key: 'BTC', value })
try {
  console.log('Building Core using this directory only')
  docker(['build', '-t', image, '.'])
  docker(['run', '--network', 'none', '--name', name, '--detach', image])
  assert.equal(docker(['inspect', '--format', '{{.HostConfig.NetworkMode}}', name]), 'none')
  console.log(docker(['exec', name, 'node', 'tests/probe.mjs']))
  docker(['restart', '--time', '2', name])
  console.log(docker(['exec', name, 'node', 'tests/probe.mjs', '--restart']))
  docker(['cp', name + ':/tmp/standalone/.', tmp])
  docker(['rm', '-f', name])
  console.log('Building the exported archive on its own')
  docker(['build', '-t', bot, tmp])
  const args = [
    'run',
    '--network',
    'none',
    '-i',
    '--name',
    name + '-export',
    bot,
    'npm',
    'run',
    '--silent',
    'local',
  ]
  const run = (cmd, events) =>
    docker(cmd, events.map((x) => JSON.stringify(x)).join('\n') + '\n')
      .split(/\r?\n/)
      .map((x) => JSON.parse(x))
  const result = run(args, [{ type: 'message', text: '/start' }, price(71000), price(72000)])
  assert.deepEqual(
    result.map((x) => x.count),
    [1, 1, 0],
  )
  assert.match(result[1].messages[0], /71000/)
  const next = run(['start', '-ai', name + '-export'], [price(73000), price(68000), price(75000)])
  assert.deepEqual(
    next.map((x) => x.count),
    [0, 0, 1],
  )
  console.log(
    'PASS standalone, duplicate after restart suppressed, new crossing delivered',
    next[2].messages[0],
  )
} catch (error) {
  console.error(docker(['logs', '--tail', '10', name], undefined, true))
  throw error
} finally {
  for (const container of [name, name + '-export']) docker(['rm', '-f', container], undefined, true)
  for (const tag of [image, bot]) docker(['image', 'rm', tag], undefined, true)
  rmSync(tmp, { recursive: true, force: true })
}
