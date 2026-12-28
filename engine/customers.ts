import { z } from 'zod'
import type { Flow, Memory, Effect } from './index'
import type { Entry } from './journeys'

export const followupSchema = z
  .object({
    id: z.string().uuid(),
    event: z.enum([
      'welcome',
      'cart',
      'order',
      'appointment',
      'renewal',
      'expiry',
      'scheduled',
      'external',
    ]),
    percent: z.number().int().min(1).max(90).optional(),
    delay: z.number().int().min(0).max(43200),
    text: z.string().trim().min(1).max(1200),
    tag: z.string().trim().max(35),
    at: z.number().int().min(0).max(4102444800000),
  })
  .strict()
  .refine((x) => !x.percent || x.event === 'cart')
  .refine((x) => x.event !== 'scheduled' || x.at > 0)
export type Followup = z.infer<typeof followupSchema>
export const contactEdit = z
  .object({
    note: z.string().trim().max(1500),
    tags: z.array(z.string().trim().min(1).max(35)).max(12),
    human: z.boolean(),
  })
  .strict()
export type Profile = z.infer<typeof contactEdit>
export type CustomerState = {
  voucher?: { step: string; code: string; percent: number; until: number }
  subscribedAt?: number
  since?: number
  events?: number
  note?: string
  tags?: string[]
  human?: boolean
  last?: number
  external?: number
  sent?: Record<string, string>
}
export type Person = {
  chat: string
  active: boolean
  consent: boolean
  since?: number
  events: number
  updated?: number
  tags: string[]
  human: boolean
}
export function person(chat: string, m: Memory): Person {
  const p = m.client
  return {
    chat,
    active: !!m.active,
    consent: !!p?.subscribedAt,
    since: p?.since,
    events: p?.events || 0,
    updated: p?.last,
    tags: p?.tags || [],
    human: !!p?.human,
  }
}
export function creditTotal(wallet: Record<string, number>, m: Memory) {
  return Object.entries(wallet).reduce(
    (sum, [id, n]) => sum + Math.max(0, n - (m.business?.spent?.[id] || 0)),
    0,
  )
}
export function followups(
  flow: Flow,
  memory: Memory,
  entries: Entry[],
  expiries: number[],
  now: number,
) {
  const p = memory.client
  const due: Effect[] = []
  if (!p || !memory.active || p.human) return due
  const sent = (p.sent ??= {})
  const reminder = (at: number, lead: number) => at - lead * 60000 <= now && now < at
  for (const e of entries) {
    if (
      e.kind === 'booking' &&
      e.at &&
      e.status !== 'cancelled' &&
      e.status !== 'done' &&
      e.reminder &&
      reminder(e.at, e.reminder) &&
      sent[e.id] !== String(e.at)
    ) {
      due.push({
        type: 'say',
        text:
          (flow.locale === 'fr' ? 'Rappel de rendez-vous' : 'Appointment reminder') +
          '\n' +
          e.summary +
          '\n/history',
        notice: { id: e.id, at: e.at },
      })
      sent[e.id] = String(e.at)
    }
  }
  if (!p.subscribedAt) return due
  for (const rule of flow.followups || []) {
    if (rule.tag && !p.tags?.includes(rule.tag)) continue
    const triggers: number[] = []
    if (rule.event === 'welcome' && p.since) triggers.push(Math.max(p.since, p.subscribedAt))
    if (
      rule.event === 'cart' &&
      memory.journey?.cart &&
      Object.values(memory.journey.cart).some((n) => n > 0)
    )
      triggers.push(memory.journey.updated)
    if (rule.event === 'external' && p.external) triggers.push(p.external)
    if (rule.event === 'scheduled') triggers.push(rule.at)
    if (rule.event === 'renewal' || rule.event === 'expiry') {
      const latest = Math.max(0, ...expiries)
      if (latest) triggers.push(latest)
    }
    for (const e of entries)
      if (e.status !== 'cancelled') {
        if (rule.event === 'order' && e.kind === 'order') triggers.push(e.created)
        if (rule.event === 'appointment' && e.at && e.status !== 'done') triggers.push(e.at)
      }
    const dueAt = triggers
      .filter((n) => {
        const lead = rule.event === 'appointment' || rule.event === 'renewal'
        const fire = n + (lead ? -1 : 1) * rule.delay * 60000
        return n >= p.subscribedAt! && fire <= now && now - fire < 86400000 && (!lead || now < n)
      })
      .sort((a, b) => b - a)[0]
    if (!dueAt || Number(sent[rule.id]) >= dueAt) continue
    sent[rule.id] = String(dueAt)
    let resume = ''
    if (rule.event === 'cart' && memory.journey) {
      resume = flow.locale === 'fr' ? '\nRetrouver mon panier · /cart' : '\nResume your cart · /cart'
      if (rule.percent) {
        const code = 'CR-' + crypto.randomUUID().slice(0, 8).toUpperCase()
        p.voucher = { code, percent: rule.percent, step: memory.journey.step, until: now + 7 * 86400000 }
        resume +=
          '\n' +
          code +
          ' · −' +
          rule.percent +
          (flow.locale === 'fr' ? ' % pendant 7 jours' : '% for 7 days')
      }
    }
    due.push({
      type: 'say',
      text:
        rule.text +
        resume +
        '\n' +
        (flow.locale === 'fr' ? 'Arrêter les messages' : 'Stop updates') +
        ' · /unsubscribe',
      marketing: true,
      cart: rule.event === 'cart' ? dueAt : undefined,
      appointment: rule.event === 'appointment' ? dueAt : undefined,
    })
    if (due.length >= 4) break
  }
  return due
}
export function canNotify(e: Effect, m: Memory, entries: Entry[]) {
  if (!m.active || m.client?.human || (e.marketing && !m.client?.subscribedAt)) return false
  if (e.cart && m.journey?.updated !== e.cart) return false
  if (e.appointment || e.notice)
    return entries.some(
      (v) =>
        v.status !== 'cancelled' &&
        v.status !== 'done' &&
        v.at === (e.notice?.at ?? e.appointment) &&
        (!e.notice || v.id === e.notice.id),
    )
  return true
}
export function destinations(flow: Flow, entry: Entry): Effect[] {
  const step = flow.steps.find((s) => s.id === entry.step)
  const channels: NonNullable<Effect['outbound']>['channel'][] = []
  if (step?.notify) channels.push(step.notify)
  if (entry.kind === 'booking' && step?.sync) channels.push('calendar')
  return channels.map((channel) => ({
    type: 'forward',
    text: '',
    outbound: { channel, entry: entry.id },
  }))
}
