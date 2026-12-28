import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { scenario, unusedPack, type Flow } from '../engine'
import { ensure } from './base'
import { isolated, validateConnector } from './connect'
import { createAI } from './ai'

export const localAI = createAI({
  openAIEnabled: () => Boolean(process.env.OPENAI_API_KEY),
  openAIModel: () => process.env.OPENAI_MODEL || 'gpt-4.1-mini',
})
export function tokenFor(id: string) {
  const tokens = z
    .record(z.string(), z.string())
    .parse(JSON.parse(process.env.TELEGRAM_TOKENS_JSON || '{}'))
  return tokens[id] || process.env.TELEGRAM_TOKEN
}
export function connection(key: string) {
  const config = JSON.parse(process.env.CONNECTORS_JSON || '{}')
  ensure(Object.hasOwn(config, key), 'connector')
  const value = typeof config[key] === 'string' ? config[key] : JSON.stringify(config[key])
  validateConnector(key, value)
  return value as string
}
export const pluginSchema = z
  .object({
    name: z.string().regex(/^[a-z][a-z0-9-]{0,40}$/),
    command: z.string().regex(/^\/[a-z0-9_]{1,32}$/),
    description: z.string().min(1).max(100),
    expression: z.string().min(1).max(2000),
  })
  .strict()
export function manifests<T>(path: string, check: z.ZodType<T>): T[] {
  const items: T[] = []
  for (const file of readdirSync(path, { withFileTypes: true })) {
    if (!file.isFile() || !file.name.endsWith('.json')) continue
    const raw = readFileSync(join(path, file.name), 'utf8')
    ensure(raw.length <= 300000, 'manifest')
    const parsed = check.safeParse(JSON.parse(raw))
    ensure(parsed.success, 'manifest')
    items.push(parsed.data)
  }
  return items
}
export class Plugins {
  readonly entries = new Map<string, z.infer<typeof pluginSchema>>()
  constructor(path = 'plugins') {
    for (const p of manifests(path, pluginSchema)) {
      ensure(!this.entries.has(p.name), 'duplicate_plugin')
      this.entries.set(p.name, p)
    }
  }
  referenced(flow: Flow) {
    return [
      ...new Set(
        flow.steps
          .filter((s) => s.kind === 'script' && s.text.startsWith('plugin:'))
          .map((s) => s.text.slice(7)),
      ),
    ].map((name) => {
      const p = this.entries.get(name)
      ensure(p, 'plugin')
      return p
    })
  }
  async evaluate(code: string, text: string) {
    if (!code.startsWith('plugin:')) return isolated(code, text)
    const p = this.entries.get(code.slice(7))
    ensure(p, 'plugin')
    return isolated(p.expression, text)
  }
}
export function community() {
  return manifests(
    'templates',
    scenario.refine((flow) => flow.steps.every((s) => s.kind !== 'script'), 'No executable templates'),
  )
}
export function requirements(flow: Flow) {
  const keys = new Set<string>()
  for (const s of flow.steps) {
    if (s.notify) keys.add(s.notify)
    if (s.sync) keys.add('calendar')
    if (s.kind === 'forward') keys.add(s.connector)
    if (['rss', 'summary'].includes(s.kind)) keys.add('rss')
    if (['price', 'stock'].includes(s.kind)) keys.add('source')
    ensure(!unusedPack(s, flow), 'credits')
    if (s.offer?.pickup || s.calendar?.deposit) keys.add('payments')
    if (s.calendar?.deposit) ensure(process.env.PAYMENT_SUPPORT?.trim(), 'support')
    if (s.kind === 'channel') keys.add('channel')
    if (s.kind === 'hook') ensure((process.env.INBOUND_SECRET?.length ?? 0) >= 32, 'inbound')
    if (['member', 'shop', 'channel'].includes(s.kind))
      ensure(process.env.PAYMENT_SUPPORT?.trim(), 'support')
    if (['assistant', 'summary'].includes(s.kind)) ensure(localAI.providers()[0] !== 'Local', 'ai')
  }
  for (const key of keys) connection(key)
}
