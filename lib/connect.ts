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
export function validateConnector(kind: string, secret: string) {
  if (kind === 'payments')
    return ensure(/^\d{4,18}:(TEST|LIVE):[\w-]{10,200}$/.test(secret), 'connector')
  if (kind === 'support' && /^@[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(secret)) return
  if (kind === 'support') ensure(secret.length <= 350, 'support')
  if (kind === 'channel') return ensure(/^-100[0-9]{5,16}$/.test(secret), 'channel')
  if (kind === 'sheets') return sheet.parse(JSON.parse(secret))
  if (kind === 'database') return checkURL(JSON.parse(secret).url)
  if (kind === 'inbound') return ensure(secret.length >= 32, 'secret')
  const u = checkURL(secret)
  if (kind === 'discord')
    ensure(u.hostname === 'discord.com' && u.pathname.startsWith('/api/webhooks/'), 'url')
}
async function sheets(secret: string, text: string) {
  const c = sheet.parse(JSON.parse(secret)),
    now = Math.floor(Date.now() / 1000)
  const enc = (obj: unknown) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const base =
    enc({ alg: 'RS256', typ: 'JWT' }) +
    '.' +
    enc({
      iss: c.client_email,
      scope: 'https://www.googleapis.com/auth/spreadsheets',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 600,
    })
  const assertion = base + '.' + createSign('RSA-SHA256').update(base).sign(c.private_key, 'base64url')
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    signal: AbortSignal.timeout(5000),
  })
  ensure(res.ok, 'sheets')
  const token = (await res.json()).access_token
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
