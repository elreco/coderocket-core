import https from 'node:https'
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { createSign } from 'node:crypto'
import ipaddr from 'ipaddr.js'
import { XMLParser } from 'fast-xml-parser'
import { getQuickJS, shouldInterruptAfterDeadline } from 'quickjs-emscripten'
import { z } from 'zod'
import { ensure, hash, Problem } from './base'
import type { Step, Signal } from '../engine'
export async function isolated(code: string, text: string) {
  const mod = await getQuickJS()
  const vm = mod.newContext()
  try {
    vm.runtime.setMemoryLimit(4 * 1024 * 1024)
    vm.runtime.setMaxStackSize(192 * 1024)
    vm.runtime.setInterruptHandler(shouldInterruptAfterDeadline(Date.now() + 40))
    const v = vm.evalCode(
      '"use strict";const text=' + JSON.stringify(text) + ';String((' + code + ')).slice(0,3200)',
    )
    if (v.error) {
      v.error.dispose()
      throw new Problem('script')
    }
    try {
      return vm.getString(v.value)
    } finally {
      v.value.dispose()
    }
  } finally {
    vm.dispose()
  }
}
export function checkURL(s: string) {
  const url = new URL(s)
  ensure(
    url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.port &&
      !isIP(url.hostname) &&
      !url.hostname.includes(':') &&
      url.hostname.includes('.') &&
      url.hostname.length <= 253,
    'url',
  )
  return url
}
// Resolve once, pin a public address for the TLS connection, never follow redirects.
export async function external(
  s: string,
  body?: object,
  headers: Record<string, string> = {},
): Promise<string> {
  const url = checkURL(s)
  const addresses = await lookup(url.hostname, { all: true, family: 4 })
  ensure(
    addresses.length && addresses.every((a) => ipaddr.process(a.address).range() === 'unicast'),
    'url',
  )
  const buf = body ? JSON.stringify(body) : undefined
  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      {
        agent: false,
        signal: AbortSignal.timeout(6000),
        lookup: (_h, _o, cb) => cb(null, addresses[0].address, 4),
        family: 4,
        method: buf ? 'POST' : 'GET',
        headers: {
          'User-Agent': 'CodeRocket/1',
          ...(buf ? { 'Content-Type': 'application/json' } : {}),
          ...headers,
        },
      },
      (res) => {
        const chunks: Buffer[] = []
        let n = 0
        res.on('data', (b: Buffer) => {
          n += b.length
          if (n > 512000) res.destroy(new Problem('size'))
          else chunks.push(b)
        })
        res.on('error', reject)
        res.on('end', () => {
          if (res.statusCode! >= 200 && res.statusCode! < 300) resolve(Buffer.concat(chunks).toString())
          else reject(new Problem('connector', 502))
        })
      },
    )
    req.on('error', reject)
    req.end(buf)
  })
}
const sheet = z.object({
  client_email: z.string().email(),
  private_key: z.string(),
  spreadsheet: z.string().regex(/^[\w-]+$/),
  range: z.string().max(120).default('A:C'),
})
const accountFields = { client_email: z.string().email(), private_key: z.string().min(64) }
const calendar = z.object({ ...accountFields, calendar: z.string().trim().min(3).max(280) })
const notion = z.object({ token: z.string().min(10), page: z.string().regex(/^[a-f0-9-]{32,36}$/i) })
const airtable = z.object({
  token: z.string().min(10),
  base: z.string().regex(/^app[a-zA-Z0-9]+$/),
  table: z.string().regex(/^tbl[a-zA-Z0-9]+$/),
  field: z.string().min(1).max(80),
})
export function validateConnector(kind: string, secret: string) {
  if (kind === 'payments')
    return ensure(/^\d{4,18}:(TEST|LIVE):[\w-]{10,200}$/.test(secret), 'connector')
  if (kind === 'support' && /^@[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(secret)) return
  if (kind === 'support') ensure(secret.length <= 350, 'support')
  if (kind === 'channel') return ensure(/^-100[0-9]{5,16}$/.test(secret), 'channel')
  if (kind === 'notion') return notion.parse(JSON.parse(secret))
  if (kind === 'airtable') return airtable.parse(JSON.parse(secret))
  if (kind === 'calendar') return calendar.parse(JSON.parse(secret))
  if (kind === 'sheets') return sheet.parse(JSON.parse(secret))
  if (kind === 'database') return checkURL(JSON.parse(secret).url)
  if (kind === 'inbound') return ensure(secret.length >= 32, 'secret')
  const u = checkURL(secret)
  if (kind === 'zapier')
    ensure(u.origin === 'https://hooks.zapier.com' && u.pathname.startsWith('/hooks/catch/'), 'url')
  if (kind === 'slack')
    ensure(u.origin === 'https://hooks.slack.com' && u.pathname.startsWith('/services/'), 'url')
  if (kind === 'discord')
    ensure(u.hostname === 'discord.com' && u.pathname.startsWith('/api/webhooks/'), 'url')
}
async function googleToken(c: { client_email: string; private_key: string }, scope: string) {
  const now = Math.floor(Date.now() / 1000)
  const enc = (obj: unknown) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const base =
    enc({ alg: 'RS256', typ: 'JWT' }) +
    '.' +
    enc({
      iss: c.client_email,
      scope: 'https://www.googleapis.com/auth/' + scope,
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 600,
    })
  const assertion = base + '.' + createSign('RSA-SHA256').update(base).sign(c.private_key, 'base64url')
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    redirect: 'error',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    signal: AbortSignal.timeout(5000),
  })
  ensure(res.ok, 'sheets')
  return z
    .string()
    .min(1)
    .parse((await res.json()).access_token)
}
export async function syncCalendar(
  secret: string,
  bot: string,
  row: import('../engine').Entry,
  send: typeof fetch = fetch,
) {
  const c = calendar.parse(JSON.parse(secret))
  const token = await googleToken(c, 'calendar.events')
  ensure(row.kind === 'booking' && row.at && row.end, 'booking')
  const id = hash(bot + ':calendar:' + row.id)
  const base =
    'https://www.googleapis.com/calendar/v3/calendars/' + encodeURIComponent(c.calendar) + '/events'
  const event = {
    id,
    summary: [row.service, row.person].filter(Boolean).join(' · '),
    start: { dateTime: new Date(row.at).toISOString() },
    end: { dateTime: new Date(row.end).toISOString() },
    extendedProperties: { private: { request: row.id } },
  }
  const change = (method: string) =>
    send(base + (method === 'POST' ? '' : '/' + id) + '?sendUpdates=none', {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: method === 'DELETE' ? undefined : JSON.stringify(event),
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
    })
  if (row.status === 'cancelled') {
    const r = await change('DELETE')
    return ensure(r.ok || [404, 410].includes(r.status), 'calendar')
  }
  const r = await change('POST')
  ensure(r.ok || (r.status === 409 && (await change('PUT')).ok), 'calendar')
}
async function sheets(secret: string, text: string) {
  const c = sheet.parse(JSON.parse(secret))
  const token = await googleToken(c, 'spreadsheets')
  await external(
    'https://sheets.googleapis.com/v4/spreadsheets/' +
      c.spreadsheet +
      '/values/' +
      encodeURIComponent(c.range) +
      ':append?valueInputOption=RAW',
    { values: [[new Date().toISOString(), text]] },
    { Authorization: 'Bearer ' + token },
  )
}
type Sender = (secret: string, text: string, id: string) => Promise<unknown>
const post: Sender = (url, text, id) => external(url, { text, id }, { 'Idempotency-Key': id })
export const adapters: Record<Step['connector'], Sender> = {
  webhook: post,
  zapier: post,
  slack: (url, text) =>
    external(url, {
      text: 'New request',
      blocks: [{ type: 'section', text: { type: 'plain_text', text: text.slice(0, 2900) } }],
    }),
  notion: (secret, text) => {
    const c = notion.parse(JSON.parse(secret))
    return external(
      'https://api.notion.com/v1/pages',
      {
        parent: { type: 'page_id', page_id: c.page },
        properties: {
          title: { type: 'title', title: [{ type: 'text', text: { content: text.slice(0, 80) } }] },
        },
        children: [
          {
            object: 'block',
            type: 'paragraph',
            paragraph: { rich_text: [{ type: 'text', text: { content: text.slice(0, 2000) } }] },
          },
        ],
      },
      { Authorization: 'Bearer ' + c.token, 'Notion-Version': '2025-09-03' },
    )
  },
  airtable: (secret, text) => {
    const c = airtable.parse(JSON.parse(secret))
    return external(
      'https://api.airtable.com/v0/' + c.base + '/' + c.table,
      { records: [{ fields: { [c.field]: text } }] },
      { Authorization: 'Bearer ' + c.token },
    )
  },
  rest: post,
  n8n: post,
  make: post,
  discord: (url, text) =>
    external(url, { content: text.slice(0, 1900), allowed_mentions: { parse: [] } }),
  sheets,
  database: (secret, text, id) => {
    const c = JSON.parse(secret)
    return external(
      c.url,
      { text, id },
      { Authorization: 'Bearer ' + c.key, apikey: c.key, Prefer: 'resolution=ignore-duplicates' },
    )
  },
}
export async function notifyMerchant(
  bot: string,
  secret: string,
  channel: NonNullable<import('../engine').Effect['outbound']>['channel'],
  row: import('../engine').Entry,
  ticket: string,
) {
  if (channel === 'calendar') return syncCalendar(secret, bot, row)
  const text = [row.kind + ' · ' + row.status + ' · ' + row.id, row.summary, row.contact]
    .filter(Boolean)
    .join('\n')
  return adapters[channel](secret, text, ticket)
}
export async function readSource(
  s: Step,
  now: Date,
  integration: (key: string) => Promise<string>,
): Promise<Signal | undefined> {
  const key = s.key,
    step = s.id
  if (s.kind === 'schedule') {
    if (now.toISOString().slice(11, 16) >= key)
      return { type: 'schedule', key, text: '', step, id: now.toISOString().slice(0, 10) }
    return
  }
  if (s.kind === 'crypto') {
    const coin =
      (
        {
          BTC: 'bitcoin',
          ETH: 'ethereum',
          SOL: 'solana',
          DOGE: 'dogecoin',
          ADA: 'cardano',
          XRP: 'ripple',
        } as Record<string, string>
      )[key.toUpperCase()] ?? key.toLowerCase()
    const data = JSON.parse(
      await external(
        'https://api.coingecko.com/api/v3/simple/price?ids=' +
          encodeURIComponent(coin) +
          '&vs_currencies=usd',
        undefined,
        process.env.COINGECKO_KEY ? { 'x-cg-demo-api-key': process.env.COINGECKO_KEY } : {},
      ),
    )
    return { type: 'price', key, text: '', step, value: z.number().parse(data[coin]?.usd) }
  }
  if (['price', 'stock'].includes(s.kind)) {
    const data = JSON.parse(await external(await integration('source')))
    return {
      type: 'price',
      key,
      text: '',
      step,
      value: z.number().parse(data[key] ?? data[s.kind] ?? data.value),
    }
  }
  if (['rss', 'summary'].includes(s.kind)) {
    const xml = await external(await integration('rss'))
    ensure(!/<!(?:DOCTYPE|ENTITY)/i.test(xml), 'feed')
    const doc = new XMLParser({ processEntities: false, ignoreAttributes: false }).parse(xml)
    const row = [doc.rss?.channel?.item ?? doc.feed?.entry].flat()[0]
    ensure(row?.title, 'feed')
    const text = [
      row.title,
      row.link?.['@_href'] ?? row.link,
      s.kind === 'summary' ? row.description || row.summary : '',
    ]
      .filter(Boolean)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .slice(0, 3000)
    return { type: 'rss', key, step, text, id: hash(text) }
  }
}
