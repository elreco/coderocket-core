import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { scenario, type Flow } from '../engine'
import type { Plugins } from './extensions'
import { ensure } from './base'

// Only these audited files may cross the export boundary. Never traverse user directories.
const files = [
  'engine/LICENSE',
  'engine/catalog.ts',
  'engine/index.ts',
  'lib/base.ts',
  'lib/ai.ts',
  'lib/connect.ts',
  'lib/extensions.ts',
  'lib/telegram.ts',
  'lib/store.ts',
  'lib/http.ts',
  'lib/runtime.ts',
  'lib/runner.ts',
  '.env.example',
  'export/README.md',
  'export/Dockerfile',
  'export/.dockerignore',
  'export/.gitignore',
]
export async function archive(draft: Flow, root: string, plugins?: Plugins) {
  const flow = scenario.parse(draft)
  const out: Record<string, Uint8Array> = {}
  for (const file of files)
    out[file.replace(/^export\//, '')] = new Uint8Array(await readFile(join(root, file)))
  const lock = JSON.parse(await readFile(join(root, 'package-lock.json'), 'utf8'))
  delete lock.packages[''].devDependencies
  for (const [path, item] of Object.entries<any>(lock.packages)) if (item.dev) delete lock.packages[path]
  lock.name = lock.packages[''].name = 'my-telegram-bot'
  const json = (data: unknown) => strToU8(JSON.stringify(data, null, 2) + '\n')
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
  out['bot.json'] = json(flow)
  out['plugins/.keep'] = strToU8('')
  for (const p of plugins?.referenced(flow) ?? []) {
    ensure(/^[a-z][a-z0-9-]{0,40}$/.test(p.name), 'plugin')
    out['plugins/' + p.name + '.json'] = json(p)
  }
  return new Uint8Array(zipSync(out, { level: 6 }))
}
