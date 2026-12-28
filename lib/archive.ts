import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { scenario, type Flow } from '../engine'
import type { Plugins } from './extensions'
import { containsCredential } from './credentials'
import { ensure } from './base'

// Only these audited files may cross the export boundary. Never traverse user directories.
const files = [
  'engine/LICENSE',
  'engine/catalog.ts',
  'engine/index.ts',
  'engine/journeys.ts',
  'engine/studio.ts',
  'engine/customers.ts',
  'engine/commerce.ts',
  'lib/base.ts',
  'lib/credentials.ts',
  'lib/ai.ts',
  'lib/connect.ts',
  'lib/extensions.ts',
  'lib/telegram.ts',
  'lib/store.ts',
  'lib/http.ts',
  'lib/runtime.ts',
  'lib/mini.ts',
  'lib/runner.ts',
  'export/README.md',
  'export/THIRD_PARTY_NOTICES.md',
  'export/Dockerfile',
  'export/.dockerignore',
  'export/.gitignore',
]
const json = (data: unknown) => strToU8(JSON.stringify(data, null, 2) + '\n')
export async function runnerKit(root: string) {
  const out: Record<string, Uint8Array> = {}
  for (const file of files)
    out[file.replace(/^export\//, '')] = new Uint8Array(await readFile(join(root, file)))
  const lock = JSON.parse(await readFile(join(root, 'package-lock.json'), 'utf8'))
  delete lock.packages[''].devDependencies
  for (const [path, item] of Object.entries<any>(lock.packages)) if (item.dev) delete lock.packages[path]
  lock.name = lock.packages[''].name = 'my-telegram-bot'
  // Never ship local values, even if an operator edited the example in place.
  const example = await readFile(join(root, '.env.example'), 'utf8')
  out['.env.example'] = strToU8(
    example
      .split(/\r?\n/)
      .flatMap((line) => {
        const key = /^([A-Z][A-Z_0-9]*)=/.exec(line)?.[1]
        return key && key !== 'CORE_PORT' ? [key + '=' + (key.endsWith('_JSON') ? '{}' : '')] : []
      })
      .join('\n') + '\n',
  )
  out['package.json'] = json({
    ...lock.packages[''],
    private: true,
    type: 'module',
    scripts: {
      check: 'tsx lib/runner.ts --check',
      local: 'tsx lib/runner.ts --local',
      start: 'tsx --env-file-if-exists=.env lib/runner.ts',
    },
  })
  out['package-lock.json'] = json(lock)
  out['plugins/.keep'] = strToU8('')
  return out
}
export async function archive(draft: Flow, root: string, plugins?: Plugins) {
  const flow = scenario.parse(draft)
  ensure(!containsCredential(flow), 'credential')
  const out = await runnerKit(root)
  out['bot.json'] = json(flow)
  for (const p of plugins?.referenced(flow) ?? []) {
    ensure(!containsCredential(p), 'credential')
    ensure(/^[a-z][a-z0-9-]{0,40}$/.test(p.name), 'plugin')
    out['plugins/' + p.name + '.json'] = json(p)
  }
  return new Uint8Array(zipSync(out, { level: 6 }))
}
