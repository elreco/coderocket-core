import { z } from 'zod'
import type { Flow, Step, Memory, Effect, Signal } from './index'
import { label } from './catalog'
import { sells, moneyText } from './commerce'

const short = z.string().trim().min(1).max(56)
const localTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const unique = (v: string[]) => new Set(v.map((s) => s.toLowerCase())).size === v.length
export const safeMedia = z
  .string()
  .max(512)
  .url()
  .refine((v) => {
    try {
      const u = new URL(v)
      return (
        u.protocol === 'https:' &&
        !u.username &&
        !u.password &&
        !u.search &&
        !u.hash &&
        !/^(localhost|127\.|0\.|192\.168\.|10\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[)/i.test(
          u.hostname,
        )
      )
    } catch {
      return false
    }
  })
export const mediaSchema = z
  .object({ type: z.enum(['photo', 'video', 'document']), url: safeMedia })
  .strict()
export const storeSchema = z
  .object({
    currency: z.enum(['EUR', 'USD', 'GBP', 'CAD', 'AUD', 'CHF', 'INR', 'BRL', 'AED']),
    fulfilment: z.enum(['pickup', 'delivery', 'both']),
    delivery: z.number().int().min(0).max(1000000),
    loyalty: z
      .object({ orders: z.number().int().min(1).max(1000), percent: z.number().int().min(1).max(99) })
      .strict()
      .optional(),
    coupon: z
      .object({ code: z.string().regex(/^[A-Z0-9_-]{2,20}$/), percent: z.number().int().min(1).max(99) })
      .strict()
      .optional(),
    products: z
      .array(
        z
          .object({
            id: z.string().uuid(),
            category: short,
            name: short,
            variant: z.string().max(36),
            description: z.string().max(300),
            photo: safeMedia.optional(),
            price: z.number().int().positive().max(9999999),
            stock: z.number().int().min(0).max(999999),
            sale: z.number().int().min(0).max(99),
          })
          .strict(),
      )
      .min(1)
      .max(48),
  })
  .strict()
  .refine(
    (v) =>
      unique(v.products.map((p) => p.id)) &&
      unique(v.products.map((p) => [p.category, p.name, p.variant].join('|'))),
  )
export const zoneSchema = z
  .string()
  .min(1)
  .max(64)
  .refine((v) => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: v })
      return true
    } catch {
      return false
    }
  })
export const calendarSchema = z
  .object({
    deposit: z
      .object({
        onsite: z.literal(true),
        amount: z.number().int().min(100).max(9999999),
        currency: z.enum(['EUR', 'USD', 'GBP']),
        terms: z.string().trim().min(8).max(480),
      })
      .strict()
      .optional(),
    zone: zoneSchema,
    days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
    open: localTime,
    close: localTime,
    interval: z.number().int().min(10).max(240),
    closed: z.array(z.string().regex(/^\d{4}-\d\d-\d\d$/)).max(90),
    people: z.array(short).min(1).max(12).refine(unique),
    services: z
      .array(z.object({ name: short, minutes: z.number().int().min(10).max(480) }).strict())
      .min(1)
      .max(12),
    horizon: z.number().int().min(1).max(60),
    reminder: z.number().int().min(0).max(10080),
  })
  .strict()
  .refine(
    (c) =>
      c.open < c.close &&
      unique(c.services.map((s) => s.name)) &&
      c.services.every((s) => minute(c.close) - minute(c.open) >= s.minutes),
  )
export type Calendar = z.infer<typeof calendarSchema>
export type Catalog = z.infer<typeof storeSchema>
export type SaleLine = { id: string; quantity: number; name: string; price: number }
export type Entry = {
  deposit?: Calendar['deposit']
  id: string
  step: string
  created: number
  kind: 'booking' | 'order'
  status: 'new' | 'accepted' | 'done' | 'cancelled'
  summary: string
  at?: number
  end?: number
  person?: string
  service?: string
  reminder?: number
  currency?: string
  total?: number
  items?: SaleLine[]
  method?: string
  code?: string
  contact?: string
}
export type Ledger = {
  completed: Record<string, number>
  own: Entry[]
  sold: Record<string, number>
  busy: { at: number; end: number; person: string; id: string }[]
}
export type Action = { label: string; value: string }
export type Session = {
  step: string
  until: number
  version: string
  page: string
  offset?: number
  service?: number
  who?: number
  date?: string
  time?: number
  change?: string
  category?: string
  product?: string
  cart?: Record<string, number>
  method?: string
  coupon?: string
  contact?: string
  updated: number
}
export function emptyLedger(): Ledger {
  return { completed: {}, own: [], sold: {}, busy: [] }
}
export function ledgerRow(view: Ledger, row: Entry, mine: boolean, now: number) {
  if (mine && row.kind === 'order' && row.status === 'done')
    view.completed[row.step] = (view.completed[row.step] || 0) + 1
  if (mine && view.own.length < 50) view.own.push(row)
  if (row.status === 'cancelled') return
  if (row.at && row.end && row.end > now && row.person)
    view.busy.push({ id: row.id, person: row.person, at: row.at, end: row.end })
  for (const i of row.items || []) view.sold[i.id] = (view.sold[i.id] || 0) + i.quantity
}
export function localLedger(records: Entry[], now: number) {
  const out = emptyLedger()
  for (const e of records) ledgerRow(out, e, true, now)
  return out
}
export function zoneDay(n: number, zone: string) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(n)
}
const minute = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3))
const stamp = (i: number) =>
  String(Math.floor(i / 60)).padStart(2, '0') + ':' + String(i % 60).padStart(2, '0')
// Round-trip wall time in the business's zone. Skip missing spring hours and show a repeated hour once.
export function calendarSlots(
  c: Calendar,
  date: string,
  service: number,
  who: number,
  now: number,
  ledger: Ledger,
  change?: string,
) {
  const first = Date.parse(zoneDay(now, c.zone) + 'T00:00Z'),
    base = Date.parse(date + 'T00:00Z')
  if (
    !Number.isFinite(base) ||
    base < first ||
    base >= first + c.horizon * 86400000 ||
    !c.days.includes(new Date(base).getUTCDay()) ||
    c.closed.includes(date) ||
    !c.services[service] ||
    !c.people[who]
  )
    return []
  const fmt = new Intl.DateTimeFormat('sv-SE', {
    timeZone: c.zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  const offsets = [-1, 0, 1]
    .map((n) => base + n * 86400000)
    .map((n) => Date.parse(fmt.format(n).replace(' ', 'T') + 'Z') - n)
  const duration = c.services[service].minutes,
    rows: { time: number; label: string }[] = []
  const busy = ledger.busy.filter((v) => v.person === c.people[who] && v.id !== change)
  for (let i = minute(c.open); i + duration <= minute(c.close); i += c.interval) {
    const t = base + i * 60000
    const time = offsets.map((v) => t - v).find((n) => fmt.format(n) === date + ' ' + stamp(i))
    if (!time || time <= now || fmt.format(time + duration * 60000) !== date + ' ' + stamp(i + duration))
      continue
    if (!busy.some((v) => time < v.end && time + duration * 60000 > v.at))
      rows.push({ time, label: stamp(i) })
  }
  return rows
}
export function friendly(s: Step, fr: boolean) {
  const t = (a: string, b: string) => (fr ? b : a)
  const names: Record<string, string> = {
    '/guide': t('Open the guide', 'Ouvrir le guide'),
    '/preview': t('Free preview', 'Extrait gratuit'),
    '/vault': t('Member workshop', 'Atelier membre'),
    '/help': t('Help', 'Aide'),
    '/sample': t('See a sample', 'Voir un exemple'),
  }
  return (
    s.button ||
    names[s.key] ||
    (s.store
      ? t('Browse the menu', 'Voir le catalogue')
      : s.kind === 'booking'
        ? t('Book a time', 'Réserver')
        : s.kind === 'support'
          ? t('Get help', 'Contacter le support')
          : s.kind === 'member'
            ? t('Join premium', 'Accès premium')
            : s.kind === 'shop' && s.offer?.credits
              ? t('Add credits', 'Recharger')
              : s.kind === 'shop'
                ? t('View product', 'Voir le produit')
                : s.kind === 'lead'
                  ? t('Get in touch', 'Faire une demande')
                  : s.kind === 'reply'
                    ? s.key.replace(/^\//, '').replaceAll('_', ' ')
                    : label(s.kind, fr ? 'fr' : 'en'))
  )
}
export const action = (label: string, value: string): Action => ({ label: label.slice(0, 64), value })
// Long labels get their own line in both the simulator and the Telegram payload.
export function inlineRows<T extends { text: string }>(buttons: T[]) {
  const rows: T[][] = []
  for (let i = 0; i < buttons.length;) {
    const n = buttons[i].text.length <= 17 && buttons[i + 1]?.text.length <= 17 ? 2 : 1
    rows.push(buttons.slice(i, i + n))
    i += n
  }
  return rows
}
export function menu(flow: Flow) {
  const fr = flow.locale === 'fr',
    t = (en: string, f: string) => (fr ? f : en)
  const items = flow.steps.filter((s) =>
    [
      'support',
      'lead',
      'booking',
      'member',
      'shop',
      'channel',
      'forward',
      'reply',
      'deal',
      'referral',
      'contest',
    ].includes(s.kind),
  )
  const labels = items.map((s) => friendly(s, fr))
  const out = items.map((s, i) =>
    action(
      labels.indexOf(labels[i]) !== labels.lastIndexOf(labels[i])
        ? labels[i] + ' · ' + s.key
        : labels[i],
      s.key,
    ),
  )
  for (const s of flow.steps)
    if (s.offer?.trialDays)
      out.push(
        action(
          t('Try free', 'Essai gratuit') + ' · ' + s.offer.trialDays + t(' days', ' jours'),
          '/trial ' + s.key.slice(1),
        ),
      )
  if (flow.steps.some(sells))
    out.push(
      action(t('My balance', 'Mon solde'), '/balance'),
      action(t('See all offers', 'Voir les offres'), '/offers'),
    )
  if (flow.steps.some((s) => s.store || s.calendar))
    out.push(action(t('My activity', 'Mes demandes'), '/history'))
  if (flow.followups?.length) out.push(action(t('Message preferences', 'Mes préférences'), '/updates'))
  return out
}
function snapshot(s: Step) {
  return JSON.stringify([s.id, s.calendar, s.store, s.key, s.requires, s.meter, s.text])
}
export function screen(
  flow: Flow,
  memory: Memory,
  now: number,
  text: string,
  actions: Action[],
  media?: Step['media'],
): Effect {
  const id = crypto.randomUUID().slice(0, 12)
  const visible = actions.slice(0, 85)
  memory.panel = { id, actions: visible, until: now + 900000 }
  return {
    type: 'say',
    text: text.slice(0, 3800),
    buttons: visible.map((v, i) => ({ text: v.label, callback_data: 'cr:' + id + ':' + i })),
    media,
  }
}
export function tap(event: Signal, memory: Memory, now: number) {
  const [, id, index] = /^cr:([a-f0-9-]{12}):(\d{1,2})$/.exec(event.callback || '') || []
  const p = memory.panel
  return p && p.id === id && p.until > now ? p.actions[Number(index)]?.value : undefined
}
export function depositStep(entry: Entry, flow: Flow, now = Date.now()): Step | undefined {
  const dep = entry.deposit
  if (
    !dep ||
    entry.kind !== 'booking' ||
    !entry.at ||
    entry.at <= now ||
    !['new', 'accepted'].includes(entry.status) ||
    !flow.steps.some((s) => s.id === entry.step && s.calendar?.deposit)
  )
    return
  const item = (flow.locale === 'fr' ? 'Acompte · ' : 'Deposit · ') + entry.service
  return {
    id: entry.id,
    kind: 'shop',
    key: '/deposit',
    text: entry.summary,
    connector: 'webhook',
    below: false,
    amount: dep.amount,
    offer: { pickup: { currency: dep.currency, item: item.slice(0, 32) }, terms: dep.terms },
  }
}
export function guide(
  flow: Flow,
  memory: Memory,
  input: string,
  clicked: boolean,
  now: number,
  ledger: Ledger,
): Effect | undefined {
  const fr = flow.locale === 'fr',
    t = (a: string, b: string) => (fr ? b : a)
  const home = action(t('Home', 'Accueil'), '/start'),
    cancel = action(t('Cancel', 'Annuler'), '/cancel'),
    back = action(t('Back', 'Retour'), ':back')
  const mine = ledger.own.filter((x) => x.status !== 'cancelled')
  const say = (text: string, buttons: Action[], media?: Step['media']) =>
    screen(flow, memory, now, text, buttons, media)
  const history = () =>
    say(
      ledger.own
        .slice(0, 5)
        .map(
          (x) =>
            x.summary +
            ' · ' +
            (fr
              ? { new: 'Reçu', accepted: 'Accepté', done: 'Terminé', cancelled: 'Annulé' }[x.status]
              : x.status),
        )
        .join('\n\n') || t('No requests yet.', 'Aucune demande.'),
      [
        ...mine
          .filter((x) => x.at && x.at > now && x.status !== 'done')
          .slice(0, 6)
          .map((x) => action(t('Manage · ', 'Gérer · ') + x.summary.split('\n')[0], ':manage:' + x.id)),
        home,
      ],
    )
  const active = memory.journey
  let target = flow.steps.find(
    (s) => (s.calendar || s.store) && s.key.toLowerCase() === input.toLowerCase(),
  )
  const code = clicked && input.startsWith(':') ? input : ''
  const depositButton = (e: Entry) =>
    e.deposit
      ? [
          action(
            t('Pay deposit · ', 'Verser l’acompte · ') +
              moneyText(e.deposit.amount, e.deposit.currency, fr),
            ':deposit:' + e.id,
          ),
        ]
      : []
  if (code.startsWith(':deposit:')) {
    const entry = mine.find((e) => e.id === code.slice(9))
    const step = entry && depositStep(entry, flow, now)
    return step
      ? { type: 'invoice', step, text: moneyText(step.amount, entry!.deposit!.currency, fr) }
      : say(t('Booking unavailable.', 'Réservation indisponible.'), [home])
  }
  const manage =
    code.startsWith(':manage:') || code.startsWith(':remove:') || code.startsWith(':move:')
      ? mine.find((x) => x.id === code.split(':')[2] && x.at && x.at > now && x.status !== 'done')
      : undefined
  if (input === '/history' && flow.steps.some((s) => s.calendar || s.store)) {
    delete memory.journey
    delete memory.form
    return history()
  }
  if (code.startsWith(':manage:') && manage)
    return say(manage.summary, [
      ...depositButton(manage),
      action(t('Reschedule', 'Déplacer'), ':move:' + manage.id),
      action(t('Cancel booking', 'Annuler ce rendez-vous'), ':remove:' + manage.id),
      home,
    ])
  if (code.startsWith(':remove:') && manage)
    return {
      ...say(t('Booking cancelled.', 'Rendez-vous annulé.'), [home]),
      entry: { ...manage, status: 'cancelled' },
    }
  if (code.startsWith(':move:') && manage)
    target = flow.steps.find((s) => s.calendar && s.id === manage.step)
  if (input === '/cart' && active?.cart && now - active.updated <= 30 * 86400000) {
    active.page = 'cart'
    active.offset = 0
    delete active.contact
    active.until = now + 900000
  } else if (target) {
    delete memory.form
    memory.journey = {
      step: target.id,
      version: snapshot(target),
      until: now + 900000,
      updated: now,
      page: target.store ? 'categories' : 'services',
      change: manage?.id,
    }
  } else if (input.startsWith('/')) {
    delete memory.journey
    if (input === '/cancel' && active) return say(t('Cancelled.', 'Demande annulée.'), [home])
    return
  }
  const j = memory.journey
  if (!j) return
  const s = flow.steps.find((v) => v.id === j.step)
  const end = (message: string, entry?: Entry) => {
    delete memory.journey
    return {
      ...say(message, [
        ...(entry ? depositButton(entry) : []),
        action(t('My activity', 'Mes demandes'), '/history'),
        home,
      ]),
      entry,
    }
  }
  if (!s || j.until <= now || snapshot(s) !== j.version)
    return end(t('This session ended. Start again.', 'Cette session est terminée. Recommencez.'))
  j.updated = now
  j.until = now + 900000
  const go = (page: string) => {
    j.page = page
    j.offset = 0
  }
  const paged = (text: string, all: Action[], more: Action[] = [], media?: Step['media']) => {
    if (code === ':next') j.offset = (j.offset || 0) + 8
    if (code === ':prev') j.offset = Math.max(0, (j.offset || 0) - 8)
    if ((j.offset || 0) >= all.length) j.offset = 0
    const pos = j.offset || 0
    return say(
      text,
      [
        ...all.slice(pos, pos + 8),
        ...(pos ? [action('‹ ' + t('Previous', 'Précédent'), ':prev')] : []),
        ...(all.length > pos + 8 ? [action(t('Next', 'Suivant') + ' ›', ':next')] : []),
        ...more,
        ...(['services', 'categories'].includes(j.page) ? [] : [back]),
        cancel,
      ],
      media,
    )
  }
  const n = Number(code.split(':')[2])
  if (s.calendar) {
    const c = s.calendar
    if (j.change && !mine.some((x) => x.id === j.change && x.at && x.at > now && x.status !== 'done'))
      return end(t('This booking is no longer editable.', 'Ce rendez-vous ne peut plus être modifié.'))
    if (code.startsWith(':service:')) {
      j.service = n
      go(c.people.length > 1 ? 'people' : 'dates')
      j.who = 0
    }
    if (code.startsWith(':staff:')) {
      j.who = n
      go('dates')
    }
    if (code.startsWith(':date:')) {
      j.date = code.slice(6)
      go('times')
    }
    if (code.startsWith(':time:')) {
      j.time = n
      go('review')
    }
    if (code === ':back')
      go(
        j.page === 'review'
          ? 'times'
          : j.page === 'times'
            ? 'dates'
            : j.page === 'dates' && c.people.length > 1
              ? 'people'
              : 'services',
      )
    if (j.page === 'services')
      return paged(
        t('Which service would you like?', 'Quelle prestation souhaitez-vous réserver ?'),
        c.services.map((v, i) => action(v.name + ' · ' + v.minutes + ' min', ':service:' + i)),
      )
    if (j.page === 'people')
      return paged(
        t('Who would you like to see?', 'Avec qui souhaitez-vous prendre rendez-vous ?'),
        c.people.map((v, i) => action(v, ':staff:' + i)),
      )
    const dateLabel = (date: string) =>
      new Intl.DateTimeFormat(fr ? 'fr-FR' : 'en-GB', {
        timeZone: 'UTC',
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      }).format(Date.parse(date + 'T00:00Z'))
    const slots = (d: string) => calendarSlots(c, d, j.service!, j.who!, now, ledger, j.change)
    if (j.page === 'dates') {
      const first = Date.parse(zoneDay(now, c.zone) + 'T00:00Z')
      const dates = Array.from({ length: c.horizon }, (_, i) =>
        new Date(first + i * 86400000).toISOString().slice(0, 10),
      ).filter((v) => slots(v).length)
      return paged(
        dates.length
          ? t('Which day works for you?', 'Quel jour vous convient ?')
          : t(
              'No openings right now. Try another service.',
              'Plus de disponibilité. Essayez une autre prestation.',
            ),
        dates.map((d) => action(dateLabel(d), ':date:' + d)),
      )
    }
    const times = slots(j.date!),
      chosen = times.find((v) => v.time === j.time)
    if (j.page === 'times' || !chosen) {
      const conflict = j.page === 'review'
      j.page = 'times'
      return paged(
        (conflict || !times.length
          ? t('That time is unavailable. ', 'Ce créneau est indisponible. ')
          : '') +
          dateLabel(j.date!) +
          ' · ' +
          c.zone +
          '\n' +
          t('Choose a time.', 'Choisissez un horaire.'),
        times.map((v) => action(v.label, ':time:' + v.time)),
      )
    }
    const service = c.services[j.service!],
      person = c.people[j.who!]
    const summary =
      dateLabel(j.date!) +
      ' · ' +
      chosen.label +
      ' (' +
      c.zone +
      ')\n' +
      service.name +
      ' · ' +
      service.minutes +
      ' min · ' +
      person
    if (code === ':confirm') {
      const entry: Entry = {
        kind: 'booking',
        deposit: j.change ? mine.find((e) => e.id === j.change)?.deposit : c.deposit,
        step: s.id,
        summary,
        id: j.change || crypto.randomUUID(),
        created: now,
        at: chosen.time,
        end: chosen.time + service.minutes * 60000,
        service: service.name,
        person,
        status: 'new',
        reminder: c.reminder,
      }
      return end(s.text + '\n' + summary, entry)
    }
    return paged(t('Confirm this appointment?', 'Confirmer ce rendez-vous ?') + '\n' + summary, [
      action(t('Confirm booking', 'Confirmer la réservation'), ':confirm'),
    ])
  }
  if (s.store) {
    const a = s.store,
      cart = (j.cart ??= {})
    const personal = memory.client?.voucher
    const voucher = personal && personal.step === s.id && personal.until > now ? personal : undefined
    const money = (cents: number) =>
      new Intl.NumberFormat(fr ? 'fr-FR' : 'en-US', { style: 'currency', currency: a.currency }).format(
        cents / 100,
      )
    const price = (p: Catalog['products'][0]) =>
      Math.max(1, Math.round((p.price * (100 - p.sale)) / 100))
    const name = (p: Catalog['products'][0]) => p.name + (p.variant ? ' · ' + p.variant : '')
    const stock = (p: Catalog['products'][0]) => Math.max(0, p.stock - (ledger.sold[p.id] || 0))
    const cartKey = action(t('View cart', 'Voir le panier'), ':cart')
    if (code === ':browse') go('categories')
    if (code === ':back')
      go(
        (
          {
            list: 'categories',
            detail: 'list',
            cart: 'categories',
            coupon: 'cart',
            method: 'cart',
            contact: 'method',
            review: 'contact',
          } as Record<string, string>
        )[j.page] || 'categories',
      )
    if (code.startsWith(':cat:')) {
      j.category = a.products[n].category
      go('list')
    }
    if (code.startsWith(':item:')) {
      j.product = a.products[n].id
      go('detail')
    }
    const p = a.products.find((v) => v.id === j.product)
    if (code === ':add' && p) {
      cart[p.id] = Math.min((cart[p.id] || 0) + 1, stock(p), 99)
      go('cart')
    }
    if (code === ':cart') go('cart')
    if (code.startsWith(':qty:')) {
      const item = a.products[n]
      cart[item.id] = Math.max(
        0,
        Math.min(stock(item), 99, (cart[item.id] || 0) + Number(code.split(':')[3])),
      )
    }
    const count = Object.values(cart).reduce((x, y) => x + y, 0)
    cartKey.label += ' · ' + count
    if (j.page === 'categories')
      return paged(
        t('Browse by category', 'Choisissez une catégorie'),
        a.products.flatMap((item, i) =>
          a.products.findIndex((o) => o.category === item.category) === i
            ? [action(item.category, ':cat:' + i)]
            : [],
        ),
        count ? [cartKey] : [],
      )
    if (j.page === 'list')
      return paged(
        j.category!,
        a.products.flatMap((item, i) =>
          item.category === j.category
            ? [
                action(
                  name(item) + ' · ' + (stock(item) ? money(price(item)) : t('Sold out', 'Épuisé')),
                  ':item:' + i,
                ),
              ]
            : [],
        ),
        count ? [cartKey] : [],
      )
    if (j.page === 'detail' && p)
      return paged(
        [
          name(p),
          p.description,
          money(price(p)) + (p.sale ? ' (−' + p.sale + '%)' : ''),
          t('Available', 'Disponibles') + ' · ' + stock(p),
        ].join('\n'),
        stock(p) > (cart[p.id] || 0) ? [action(t('Add to cart', 'Ajouter au panier'), ':add')] : [],
        count ? [cartKey] : [],
        p.photo ? [{ type: 'photo', url: p.photo }] : undefined,
      )
    const items = a.products.filter((v) => cart[v.id] > 0)
    const more = action(t('Keep shopping', 'Autres articles'), ':browse')
    if (!items.length) {
      go('cart')
      return paged(t('Your cart is empty.', 'Votre panier est vide.'), [more])
    }
    let warning = ''
    if (items.some((v) => cart[v.id] > stock(v))) {
      for (const v of items) cart[v.id] = Math.min(stock(v), cart[v.id])
      go('cart')
      return say(
        t(
          'Stock changed. Please check the updated cart.',
          'Le stock a changé. Vérifiez le panier mis à jour.',
        ),
        [action(t('Review cart', 'Vérifier le panier'), ':cart'), more, cancel],
      )
    }
    if (code === ':coupon') go('coupon')
    else if (j.page === 'coupon' && !clicked && !target) {
      if (input.toUpperCase() === a.coupon?.code || input.toUpperCase() === voucher?.code) {
        j.coupon = input.toUpperCase()
        go('cart')
      } else warning = t('That code is not valid. ', 'Code non valide. ')
    }
    if (j.page === 'coupon')
      return paged(warning + t('Send your discount code.', 'Envoyez votre code promo.'), [])
    if (code === ':checkout') go('method')
    if (j.page === 'method') {
      if (code === ':delivery' || code === ':pickup') {
        j.method = code.slice(1)
        go('contact')
      } else
        return paged(
          t(
            'How would you like to receive your order?',
            'Comment souhaitez-vous recevoir votre commande ?',
          ),
          [
            ...(a.fulfilment !== 'delivery' ? [action(t('Pick up', 'Retrait'), ':pickup')] : []),
            ...(a.fulfilment !== 'pickup'
              ? [action(t('Delivery', 'Livraison') + ' · ' + money(a.delivery), ':delivery')]
              : []),
          ],
        )
    }
    const delivery = j.method === 'delivery'
    if (j.page === 'contact') {
      if (!clicked && !target && input.length >= 2 && input.length <= 240 && !/[\r\n]/.test(input)) {
        j.contact = input
        go('review')
      } else
        return paged(
          (!clicked ? t('Use 2–240 characters. ', 'Utilisez 2 à 240 caractères. ') : '') +
            (delivery
              ? t('Send a name and delivery address.', 'Indiquez un nom et une adresse de livraison.')
              : t('What name should we use for pickup?', 'À quel nom préparer le retrait ?')) +
            '\n' +
            t('Shared with the shop only when confirmed.', 'Transmis au commerçant après confirmation.'),
          [],
        )
    }
    const rows = items.map((v) => ({ id: v.id, quantity: cart[v.id], name: name(v), price: price(v) }))
    const subtotal = rows.reduce((sum, v) => sum + v.quantity * v.price, 0)
    const earned = a.loyalty && (ledger.completed[s.id] || 0) >= a.loyalty.orders ? a.loyalty.percent : 0
    const codeRate =
      a.coupon && j.coupon === a.coupon.code
        ? a.coupon.percent
        : voucher && j.coupon === voucher.code
          ? voucher.percent
          : 0
    const discount = Math.round((subtotal * Math.max(earned, codeRate)) / 100)
    if (j.coupon && !codeRate) {
      delete j.coupon
      go('cart')
      return say(
        t(
          'This discount has expired. Review your cart before ordering.',
          'Cette remise a expiré. Vérifiez le panier avant de commander.',
        ),
        [cartKey, cancel],
      )
    }
    const review = j.page === 'review',
      fee = review && delivery ? a.delivery : 0,
      total = subtotal - discount + fee
    const summary = [
      ...rows.map((v) => v.quantity + ' × ' + v.name + ' · ' + money(v.quantity * v.price)),
      ...(discount
        ? [(earned > codeRate ? t('Loyalty', 'Fidélité') : j.coupon) + ' −' + money(discount)]
        : []),
      ...(review
        ? [delivery ? t('Delivery', 'Livraison') + ' · ' + money(fee) : t('Pick up', 'Retrait')]
        : []),
      'Total · ' + money(total),
    ].join('\n')
    if (review) {
      if (code === ':confirm') {
        if (voucher && j.coupon === voucher.code && memory.client) delete memory.client.voucher
        const entry: Entry = {
          id: crypto.randomUUID(),
          step: s.id,
          created: now,
          kind: 'order',
          items: rows,
          summary,
          contact: j.contact,
          status: 'new',
          total,
          currency: a.currency,
          method: j.method,
          code: j.coupon,
        }
        return end(
          s.text + ' ' + t('Pay on collection or delivery.', 'Paiement à la remise.') + '\n' + summary,
          entry,
        )
      }
      return paged(
        summary + '\n' + j.contact + '\n' + t('Pay on collection or delivery.', 'Paiement à la remise.'),
        [action(t('Confirm order', 'Confirmer la commande'), ':confirm'), cartKey],
      )
    }
    return paged(
      summary,
      items.flatMap((v) => {
        const key = ':qty:' + a.products.indexOf(v) + ':'
        return [action('− ' + name(v), key + '-1'), action('+ ' + name(v), key + '1')]
      }),
      [
        action(t('Checkout', 'Commander'), ':checkout'),
        more,
        ...((a.coupon || voucher) && !j.coupon
          ? [action(t('Promo code', 'Code promo'), ':coupon')]
          : []),
      ],
    )
  }
}
