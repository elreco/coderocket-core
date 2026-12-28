import { z } from 'zod'
import {
  canUnlock,
  commerce,
  offerSchema,
  meterSchema,
  priceLine,
  sells,
  validBusiness,
  type Grant,
  type Wallet,
  type Usage,
} from './commerce'
export * from './commerce'
import {
  calendarSchema,
  storeSchema,
  mediaSchema,
  guide,
  tap,
  screen,
  menu,
  action,
  emptyLedger,
  type Action,
  type Session,
  type Entry,
} from './journeys'
export * from './customers'
import { followupSchema, type CustomerState } from './customers'
export * from './journeys'
import { detectPreset, studioPreset } from './studio'
export * from './studio'
import { block, label, kinds, type Kind, type Locale } from './catalog'
export * from './catalog'
export const connectors = [
  'webhook',
  'discord',
  'sheets',
  'make',
  'n8n',
  'slack',
  'zapier',
  'airtable',
  'notion',
  'database',
  'rest',
] as const
// Question prompts can include a finite list of allowed answers separated by "|".
export const formKinds = ['lead', 'support', 'booking', 'forward']
export const maxSteps = 24
export function parseQuestion(line: string) {
  const [prompt, ...options] = line.split('|').map((v) => v.trim())
  return { prompt, options }
}
export const trackingSchema = z
  .object({
    durationMinutes: z.number().int().min(0).max(5_256_000),
    everyMinutes: z.number().int().min(0).max(5_256_000),
  })
  .strict()
  .refine((v) => v.durationMinutes > 0 || v.everyMinutes > 0, 'Choose an interval or a duration')

export function span(minutes: number, fr: boolean) {
  if (minutes % 1440 === 0) return minutes / 1440 + (fr ? ' j' : ' d')
  return minutes % 60 === 0 ? minutes / 60 + ' h' : minutes + ' min'
}
export const stepSchema = z
  .object({
    id: z.string().uuid(),
    kind: z.enum(kinds),
    text: z.string().trim().min(1).max(2000),
    key: z.string().trim().max(120),
    amount: z.number().min(0).max(1e14),
    below: z.boolean(),
    button: z.string().trim().min(1).max(56).optional(),
    media: z.array(mediaSchema).min(1).max(10).optional(),
    calendar: calendarSchema.optional(),
    store: storeSchema.optional(),
    tracking: trackingSchema.optional(),
    connector: z.enum(connectors),
    notify: z.enum(connectors).optional(),
    sync: z.boolean().optional(),
    offer: offerSchema.optional(),
    meter: meterSchema.optional(),
    requires: z.string().uuid().optional(),
    branches: z
      .array(
        z
          .object({
            question: z.number().int().min(1).max(7),
            source: z.number().int().min(0).max(6),
            choice: z.number().int().min(0).max(9),
          })
          .strict(),
      )
      .max(7)
      .optional(),
    questions: z.array(z.string().trim().min(1).max(240)).min(1).max(8).optional(),
  })
  .strict()
  .superRefine((s, c) => {
    const check = (v: boolean, field: string) => {
      if (!v) c.addIssue({ code: 'custom', path: [field], message: 'Invalid ' + field })
    }
    if (s.sync) check(!!s.calendar, 'sync')
    if (s.notify) check(!!s.calendar || !!s.store, 'notify')
    if (s.store || s.calendar)
      check(
        (s.store ? s.kind === 'lead' && !s.calendar : s.kind === 'booking') &&
          !s.questions &&
          !s.requires &&
          !s.meter &&
          /^\/[a-z][a-z0-9_]{0,31}$/.test(s.key) &&
          ![
            '/start',
            '/cart',
            '/history',
            '/updates',
            '/subscribe',
            '/unsubscribe',
            '/cancel',
            '/stop',
            '/offers',
            '/balance',
            '/trial',
            '/paysupport',
            '/terms',
          ].includes(s.key),
        'journey',
      )
    if (s.media)
      check(
        ['reply', 'deal'].includes(s.kind) &&
          (!s.media.some((x) => x.type === 'document') || s.media.every((x) => x.type === 'document')),
        'media',
      )
    if (s.tracking) check(['crypto', 'price', 'stock'].includes(s.kind), 'tracking')
    if (s.branches?.length)
      check(
        !!s.questions &&
          new Set(s.branches.map((b) => b.question)).size === s.branches.length &&
          s.branches.every(
            (b) =>
              b.question > b.source &&
              b.question < s.questions!.length &&
              !!parseQuestion(s.questions![b.source]).options[b.choice],
          ),
        'branches',
      )
    if (s.questions) {
      check(
        formKinds.includes(s.kind) &&
          /^\/[a-z0-9_]{1,32}$/.test(s.key) &&
          !['/start', '/stop', '/cancel'].includes(s.key),
        'questions',
      )
      const count = s.questions.length
      check(s.kind !== 'booking' || count === 1, 'questions')
      for (const line of s.questions) {
        const { prompt, options } = parseQuestion(line)
        check(
          !!prompt &&
            options.length <= 10 &&
            options.every((v) => v && !v.startsWith('/')) &&
            new Set(options.map((v) => v.toLowerCase())).size === options.length,
          'questions',
        )
      }
    }
    if (s.kind !== 'assistant') check(!!s.key, 'key')
    if (sells(s) || s.kind === 'channel')
      check(
        Number.isInteger(s.amount) && s.amount >= 1 && s.amount <= (s.offer?.pickup ? 99999999 : 10000),
        'amount',
      )
    if (s.kind === 'schedule') check(/^([01]\d|2[0-3]):[0-5]\d$/.test(s.key), 'time')
    if (s.kind === 'crypto') check(/^[A-Za-z0-9-]{2,40}$/.test(s.key), 'symbol')
  })
export const canRestrict = (kind: Kind) => !['member', 'channel', 'shop', 'moderate'].includes(kind)
export const scenario = z
  .object({
    name: z.string().trim().min(1).max(60),
    locale: z.enum(['fr', 'en']),
    welcome: z.string().min(1).max(1200),
    mini: z
      .object({
        title: z.string().trim().min(1).max(38),
        accent: z.string().regex(/^#[0-9a-f]{6}$/i),
        dashboard: z.boolean(),
      })
      .strict()
      .optional(),
    followups: z.array(followupSchema).max(16).optional(),
    guided: z.boolean().optional(),
    sample: z.boolean().optional(),
    steps: z.array(stepSchema).min(1).max(maxSteps),
  })
  .strict()
  .refine((b) => new Set(b.steps.map((s) => s.id)).size === b.steps.length, 'Duplicate IDs')
  .refine(
    (f) =>
      f.steps.every(
        (s) =>
          !s.requires ||
          (canRestrict(s.kind) && f.steps.some((m) => m.id === s.requires && canUnlock(m))),
      ),
    'Missing membership',
  )
  .refine(
    (f) =>
      f.steps.every(
        (s) =>
          !(s.store || s.calendar) ||
          f.steps.filter((x) => x.key.toLowerCase() === s.key.toLowerCase()).length === 1,
      ),
    'Duplicate interactive command',
  )
  .refine((f) => validBusiness(f.steps), 'Invalid offer or usage rule')
export type Flow = z.infer<typeof scenario>
export type Step = z.infer<typeof stepSchema>
export function template(k: Kind, l: Locale): Flow {
  return {
    name: label(k, l),
    guided: true,
    locale: l,
    welcome:
      k === 'assistant'
        ? l === 'fr'
          ? 'Bienvenue ! Que souhaitez-vous savoir ?'
          : 'Welcome! What would you like to know?'
        : l === 'fr'
          ? 'Bienvenue ! Vous êtes abonné. /stop pour vous désabonner.'
          : 'Welcome! You’re subscribed. Send /stop to unsubscribe.',
    steps: [block(k, l)],
  }
}
const rules: Partial<Record<Kind, RegExp>> = {
  channel: /paid channel|private channel|canal priv|canal payant/i,
  crypto: /crypto|bitcoin|btc|ether|\beth\b|\bsol\b|doge|coin/i,
  member:
    /premium|subscri|abonn|priv[aeé]|member|paid (?:btc|crypto|alert|feed|bot|signal)|alertes? payantes?/i,
  assistant: /\b(ai|ia|gpt)\b|assistant/i,
  support: /support|ticket|service client/i,
  price: /price|prix|alert/i,
  stock: /stock|inventory/i,
  deal: /affili|deal|bon plan/i,
  moderate: /mod[eé]r|spam/i,
  quiz: /quiz/i,
  contest: /concours|giveaway|contest/i,
  referral: /referr|parrain/i,
  rss: /rss|feed|veille/i,
  summary: /summar|digest|r[eé]sum/i,
  schedule: /schedul|programm|daily|chaque jour/i,
  shop: /shop|store|boutique|commerce|sell|vend/i,
  booking: /book|r[eé]serv(?:ation|er|ez|ons)|appointment/i,
  lead: /lead|prospect|contact/i,
  hook: /webhook/i,
  forward: /discord|sheets|n8n|make\.com|slack|zapier|airtable|notion\b/i,
  reply: /reply|r[eé]pon|say|dire/i,
}
export const unsupportedMessage = (fr: boolean) =>
  fr
    ? 'Je n’ai pas pu construire ce scénario. Précisez l’événement à surveiller, le message à envoyer et à quel moment. Pour une action externe, indiquez le service à connecter.'
    : 'I couldn’t build this workflow. Describe what should trigger it, what to send and when. If it needs an external action, name the service to connect.'
export function needsExternalAction(prompt: string) {
  return /\b(?:auto[- ]?trad(?:e|ing)|place (?:an? )?(?:buy |sell )?orders?|passer? (?:des |un )?ordres?|trad(?:e|ing) automatique|execute trades?|ach[eè]te[r]? (?:du |des )?(?:bitcoin|btc|eth)\b|(?:buy|sell) (?:bitcoin|btc|eth)\b)/i.test(
    prompt,
  )
}
// Deterministic, offline starting point. Never run model-generated source.
export function localBuild(prompt: string, l: Locale, existing?: Flow): Flow {
  const p = prompt.trim()
  const preset = !existing && !needsExternalAction(p) && detectPreset(p)
  const wantsMini = /mini[ -]?app\b/i.test(p)
  if (preset) {
    const f = studioPreset(preset, l)
    if (wantsMini) f.mini = { title: f.name.slice(0, 38), accent: '#1685bd', dashboard: true }
    return scenario.parse(f)
  }
  const matches = kinds.filter((k) => rules[k]?.test(p))
  if (
    matches.includes('member') &&
    matches.includes('shop') &&
    !/shop|store|boutique|commerce|download/i.test(p)
  )
    matches.splice(matches.indexOf('shop'), 1)
  if (matches.includes('channel') && matches.includes('member'))
    matches.splice(matches.indexOf('member'), 1)
  if (matches.includes('summary'))
    for (const k of ['assistant', 'rss'] as Kind[])
      if (matches.includes(k)) matches.splice(matches.indexOf(k), 1)
  if (matches.includes('price') && matches.some((k) => ['crypto', 'stock'].includes(k)))
    matches.splice(matches.indexOf('price'), 1)
  const kind = matches[0] ?? 'reply'
  const f = existing
    ? structuredClone(existing)
    : kind === 'booking' && matches.length === 1
      ? studioPreset('appointment-booking', l)
      : template(kind, l)
  if (wantsMini) f.mini = { title: f.name.slice(0, 38), accent: '#1685bd', dashboard: true }
  if (
    needsExternalAction(p) ||
    (!existing && !matches.length && !/^(?:welcome|accueil|rename|renomme|nomme) /i.test(p))
  )
    throw new Error('unsupported')
  if (/^(rename|renomme|nomme) /i.test(p)) {
    f.name = p.slice(p.indexOf(' ') + 1, 66)
    return scenario.parse(f)
  }
  if (/^(welcome|accueil) /i.test(p)) {
    f.welcome = p.slice(p.indexOf(' ') + 1, 1200)
    return scenario.parse(f)
  }
  const remove = /\b(remove|supprime|retire|delete)\b/i.test(p)
  if (remove) f.steps = f.steps.filter((s) => !matches.includes(s.kind))
  else
    for (const k of matches.slice(0, 5))
      if (
        !f.steps.some((s) => s.kind === k) &&
        (!existing ||
          !/price|prix|alert/i.test(p) ||
          k !== 'price' ||
          !f.steps.some((s) => s.kind === 'crypto'))
      )
        f.steps.push(block(k, l))
  const starPrice = p.match(/(\d{1,5})\s*(?:stars?|étoiles?|xtr)\b/i)
  const numericText = p
    .replace(/\d{1,5}\s*(?:stars?|étoiles?|xtr)\b/gi, '')
    .replace(/\d\d?:\d\d/g, '')
    .replace(/\b\d+\s*(?:days?|jours?)\b/gi, '')
  const number = numericText.match(/\d+(?:[ ,.]\d{3})*(?:[.,]\d{1,2})?\s*[kK]?/)
  const value = number
    ? parseFloat(number[0].replace(/[ ,.](?=\d{3}(?:\D|$))/g, '').replace(',', '.')) *
      (/k/i.test(number[0]) ? 1000 : 1)
    : null
  const target =
    f.steps.find((s) => s.kind === kind) ??
    f.steps.find((s) => ['crypto', 'price', 'stock'].includes(s.kind)) ??
    f.steps[0]
  if (!remove) {
    const offer =
      f.steps.find((s) => ['member', 'shop', 'channel'].includes(s.kind) && matches.includes(s.kind)) ??
      f.steps.find((s) => ['member', 'shop', 'channel'].includes(s.kind))
    if (offer && starPrice) offer.amount = Number(starPrice[1])
    const member = f.steps.find((s) => s.kind === 'member')
    if (member && /paid|premium|priv[éae]|subscriber|member|abonn|payant/i.test(p))
      for (const s of f.steps)
        if (
          canRestrict(s.kind) &&
          (matches.includes(s.kind) ||
            (!existing?.steps.some((m) => m.kind === 'member') && matches.every((k) => k === 'member')))
        )
          s.requires = member.id
    if (/make .*(free|public)|rends?.*(gratuit|public)/i.test(p))
      for (const s of f.steps) if (matches.includes(s.kind) || !matches.length) delete s.requires
  }
  if (!remove && target) {
    if (value !== null && !(starPrice && ['member', 'shop', 'channel'].includes(target.kind)))
      target.amount = value
    if (/below|under|less|sous|inf[eé]rieur|<|baisse/i.test(p)) target.below = true
    if (/above|over|more|dessus|sup[eé]rieur|d[eé]passe|>|hausse/i.test(p)) target.below = false
    if (target.kind === 'crypto') {
      const coin = p.match(/bitcoin|ethereum|\b(btc|eth|sol|doge|ada|xrp)\b/i)?.[0].toUpperCase()
      if (coin) target.key = coin === 'BITCOIN' ? 'BTC' : coin === 'ETHEREUM' ? 'ETH' : coin
    }
    if (target.kind === 'schedule') target.key = p.match(/\d\d:\d\d/)?.[0] ?? target.key
    if (target.kind === 'forward')
      target.connector = connectors.find((c) => p.toLowerCase().includes(c)) ?? 'webhook'
    if (target.kind === 'reply') {
      target.key = p.match(/\/\w+/)?.[0] ?? target.key
      target.text = p.replace(/^.*?(reply|say|r[eé]ponds?|dis)\s*/i, '').slice(0, 1500)
    }
  }
  return scenario.parse(f)
}
export type Signal = {
  callback?: string
  type: 'message' | 'price' | 'rss' | 'schedule' | 'hook'
  text: string
  key?: string
  value?: number
  id?: string
  step?: string
}
type Observation = {
  config: string
  start: number
  first: number
  low: number
  high: number
  interval: number
  done: boolean
}
export type Memory = {
  client?: CustomerState
  panel?: { id: string; actions: Action[]; until: number }
  journey?: Session
  tracking?: Record<string, Observation>
  business?: Usage
  active?: boolean
  seen?: Record<string, string>
  awaiting?: { step: string; until: number }
  form?: { step: string; version: string; answers: string[]; until: number }
}
export type Effect = {
  mini?: { url: string; text: string }
  outbound?: { entry: string; channel: Step['connector'] | 'calendar' }
  marketing?: boolean
  cart?: number
  appointment?: number
  notice?: { id: string; at: number }
  human?: boolean
  buttons?: { text: string; callback_data: string }[]
  media?: Step['media']
  entry?: Entry
  type: 'say' | 'delete' | 'invite' | 'invoice' | 'record' | 'ai' | 'forward' | 'script'
  text: string
  step?: Step
  grant?: Grant
  code?: string
  // Only from a validated question. An empty list clears a previous reply keyboard.
  choices?: string[]
}
// Use elapsed time rather than counting polls. A delayed poll can deliver one
// current report, never a burst of missed messages or fabricated history.
function observe(s: Step, memory: Memory, value: number, now: number, fr: boolean) {
  const { durationMinutes: duration, everyMinutes: every } = s.tracking!
  const config = JSON.stringify([s.kind, s.key, duration, every, s.requires])
  const existing = memory.tracking?.[s.id]
  const continuing = existing?.config === config
  const state = continuing
    ? { ...existing }
    : { config, start: now, first: value, low: value, high: value, interval: 0, done: false }
  if (state.done || now < state.start) return
  const elapsed = (now - state.start) / 60000
  const interval = every ? Math.floor(elapsed / every) : 0
  state.low = Math.min(state.low, value)
  state.high = Math.max(state.high, value)
  state.done = duration > 0 && elapsed >= duration
  const due = state.done || (!!every && (!continuing || interval > state.interval))
  state.interval = interval
  memory.tracking = { ...memory.tracking, [s.id]: state }
  if (!due) return
  const number = new Intl.NumberFormat(fr ? 'fr-FR' : 'en-US', { maximumSignificantDigits: 9 })
  const fmt = (n: number) => number.format(n)
  const delta = (value - state.first) / Math.abs(state.first)
  const change = Number.isFinite(delta)
    ? ' (' +
      new Intl.NumberFormat(fr ? 'fr-FR' : 'en-US', {
        style: 'percent',
        maximumFractionDigits: 2,
        signDisplay: 'exceptZero',
      }).format(delta) +
      ')'
    : ''
  if (!continuing) return (fr ? 'Début du suivi' : 'Tracking started') + ' · ' + fmt(value)
  const title = state.done ? (fr ? 'Bilan final' : 'Final report') : fr ? 'Suivi' : 'Update'
  return (
    title +
    ' · ' +
    span(Math.floor(elapsed), fr) +
    '\n' +
    fmt(state.first) +
    ' → ' +
    fmt(value) +
    change +
    '\n' +
    (fr ? 'Min. / max. observés' : 'Observed low / high') +
    ' · ' +
    fmt(state.low) +
    ' / ' +
    fmt(state.high)
  )
}
export function run(
  flow: Flow,
  event: Signal,
  state: Memory = {},
  paid: string[] = [],
  referralLink = 'https://t.me/example_bot?start=demo',
  wallet: Wallet = {},
  now = Date.now(),
  ledger = emptyLedger(),
) {
  const fr = flow.locale === 'fr',
    t = (en: string, frText: string) => (fr ? frText : en)
  const memory = { ...state, seen: { ...state.seen } },
    effects: Effect[] = []
  if (state.journey)
    memory.journey = {
      ...state.journey,
      ...(state.journey.cart ? { cart: { ...state.journey.cart } } : {}),
    }
  const guided =
    flow.guided ||
    flow.mini ||
    flow.followups?.length ||
    flow.steps.some((s) => s.store || s.calendar || s.button)
  const business = commerce(flow, memory, paid, wallet, now)
  const emit = (text: string, step?: Step, type: Effect['type'] = 'say') => {
    effects.push({ type, text: text.slice(0, 3900), step })
  }
  function finish() {
    for (const e of effects) {
      const s = e.step
      if (!s || (!s.requires && !s.meter)) continue
      const check = business.access(s, !(s.questions && e.type === 'say'))
      if (!check.ok) {
        e.type = 'say'
        e.text = check.reason || '/offers'
        delete e.step
      } else if (check.grant) e.grant = check.grant
    }
    if (event.type === 'message' && (state.form || memory.form)) {
      const answer = effects.find((e) => e.type === 'say' || e.type === 'record' || e.type === 'forward')
      if (answer) {
        const form = memory.form
        const line =
          form && answer.step?.id === form.step
            ? answer.step.questions?.[form.answers.length]
            : undefined
        answer.choices = line ? parseQuestion(line).options : []
      }
    }
    if (guided && event.type === 'message') {
      const answer = effects.find(
        (e) => e.type === 'say' || e.type === 'record' || e.type === 'ai' || e.type === 'forward',
      )
      if (answer && !answer.buttons && cmd !== '/stop') {
        const form = memory.form
        const options = answer.choices?.map((v) => action(v, v)) ?? []
        const actions = memory.awaiting
          ? [action(t('Cancel', 'Annuler'), '/cancel')]
          : form
            ? [
                ...options,
                ...(form.answers.length ? [action(t('Back', 'Retour'), '/back')] : []),
                action(t('Cancel', 'Annuler'), '/cancel'),
              ]
            : menu(flow)
        if (actions.length) answer.buttons = screen(flow, memory, now, answer.text, actions).buttons
      }
    }
    return { memory, effects }
  }
  if (event.type === 'message' && event.callback) {
    const value = tap(event, state, now)
    if (!value)
      return {
        memory,
        effects: [
          {
            type: 'say' as const,
            text: t(
              'That button has expired. Use the latest menu or /start.',
              'Ce bouton a expiré. Utilisez le dernier menu ou /start.',
            ),
          },
        ],
      }
    event = { ...event, text: value }
  }
  if (event.type === 'message') {
    delete memory.panel
    if (memory.awaiting) {
      const step = flow.steps.find(
        (s) => s.id === memory.awaiting!.step && !s.questions && !s.store && !s.calendar,
      )
      if (
        step &&
        !event.callback &&
        memory.awaiting.until > now &&
        !event.text.startsWith('/') &&
        !state.client?.human
      )
        event = { ...event, text: step.key + ' ' + event.text }
      delete memory.awaiting
    }
  }
  const msg = event.type === 'message',
    raw = event.text.trim(),
    cmd = raw.split(/\s/)[0].split('@')[0].toLowerCase()
  if (msg) {
    const profile = (memory.client = {
      ...state.client,
      events: (state.client?.events || 0) + 1,
      since: state.client?.since || now,
      last: now,
    })
    if (cmd === '/stop' || cmd === '/unsubscribe') {
      delete profile.subscribedAt
      delete profile.human
      delete memory.journey
      delete memory.form
      if (cmd === '/unsubscribe') {
        emit(t('Optional updates stopped.', 'Messages facultatifs désactivés.'))
        return finish()
      }
    }
    if (flow.followups?.length && ['/updates', '/subscribe'].includes(cmd)) {
      if (cmd === '/subscribe') {
        profile.subscribedAt = now
        memory.active = true
        emit(
          t(
            'Updates enabled. Stop anytime with /unsubscribe.',
            'Messages activés. Arrêtez à tout moment avec /unsubscribe.',
          ),
        )
        return finish()
      }
      effects.push(
        screen(
          flow,
          memory,
          now,
          t(
            'Receive optional updates and offers in this chat?',
            'Recevoir des actualités et offres facultatives dans cette conversation ?',
          ),
          [
            action(t('Yes, opt in', 'Oui, je m’inscris'), '/subscribe'),
            action(t('No, stop updates', 'Non, me désinscrire'), '/unsubscribe'),
          ],
        ),
      )
      return { memory, effects }
    }
    if (profile.human && !raw.startsWith('/') && !event.callback) {
      effects.push({ type: 'say', text: t('Sent to the team.', 'Transmis à l’équipe.'), human: true })
      return { memory, effects }
    }
    const response = guide(flow, memory, raw, !!event.callback, now, ledger)
    if (response) {
      effects.push(response)
      return finish()
    }
    if (cmd === '/back' && memory.form && guided) {
      const f = memory.form,
        s = flow.steps.find((x) => x.id === f.step)
      if (
        s?.questions &&
        f.until > now &&
        f.version ===
          JSON.stringify([
            s.kind,
            s.key,
            s.requires,
            s.connector,
            s.questions,
            ...(s.branches?.length ? [s.branches] : []),
          ])
      ) {
        const answers = f.answers.slice()
        while (answers.length && answers.at(-1) === '') answers.pop()
        answers.pop()
        memory.form = { ...f, answers }
        emit(parseQuestion(s.questions[memory.form.answers.length]).prompt, s)
        return finish()
      }
    }
  }
  // Form state is persisted by the caller per bot and private chat, never globally.
  if (msg && raw.startsWith('/')) {
    if (cmd === '/cancel' && (memory.form || state.awaiting)) {
      delete memory.form
      emit(t('Cancelled.', 'Demande annulée.'))
      return finish()
    }
    delete memory.form
  }
  const response = msg && business.command(cmd, raw)
  if (response) {
    emit(response)
    return finish()
  }
  if (msg && cmd === '/stop') {
    memory.active = false
    delete memory.tracking
    emit(t('Unsubscribed. Send /start to return.', 'Désabonné. Envoyez /start pour revenir.'))
    return finish()
  }
  if (msg && cmd === '/start') {
    memory.active = true
    if (memory.tracking)
      memory.tracking = Object.fromEntries(
        Object.entries(memory.tracking).filter(
          ([id, v]) => !v.done && flow.steps.some((s) => s.id === id && s.tracking),
        ),
      )
    const hints = flow.steps
      .filter((s) => business.access(s).ok)
      .map((s) =>
        sells(s)
          ? priceLine(s, fr)
          : s.kind === 'quiz'
            ? s.text
            : ['crypto', 'price', 'stock'].includes(s.kind)
              ? s.tracking
                ? [
                    s.key,
                    s.tracking.durationMinutes
                      ? span(s.tracking.durationMinutes, fr)
                      : t('Ongoing', 'En continu'),
                    s.tracking.everyMinutes
                      ? t('Every ', 'Toutes les ') + span(s.tracking.everyMinutes, fr)
                      : t('Final report only', 'Bilan final uniquement'),
                  ].join(' · ')
                : s.key + (s.below ? ' < ' : ' > ') + s.amount
              : [
                    'deal',
                    'member',
                    'channel',
                    'shop',
                    'contest',
                    'support',
                    'referral',
                    'lead',
                    'booking',
                    'forward',
                    'reply',
                    'script',
                  ].includes(s.kind)
                ? s.key + ' · ' + label(s.kind, flow.locale)
                : '',
      )
      .filter(Boolean)
    if (flow.steps.some(sells)) hints.push('/offers · /balance · /terms · /paysupport')
    const introduction = (flow.sample ? t('Sample data · ', 'Données d’exemple · ') : '') + flow.welcome
    emit(
      [
        introduction,
        ...(guided ? hints.filter((v) => !v.startsWith('/') || v.includes('⭐')) : hints),
      ].join('\n'),
    )
    return finish()
  }
  if (!msg && !memory.active) return finish()
  if (event.type === 'hook' && flow.steps.some((x) => x.kind === 'hook' && x.key === event.key))
    memory.client = { ...memory.client, external: now }
  if (msg) {
    const pending = memory.form
    const s = pending
      ? flow.steps.find((step) => step.id === pending.step)
      : flow.steps.find((step) => step.questions && step.key === cmd)
    if (pending || s?.questions) {
      delete memory.form
      const version =
        s &&
        JSON.stringify([
          s.kind,
          s.key,
          s.requires,
          s.connector,
          s.questions,
          ...(s.branches?.length ? [s.branches] : []),
        ])
      if (
        !s?.questions ||
        !version ||
        (pending && (pending.version !== version || pending.until <= now))
      ) {
        emit(t('Session ended. Start the command again.', 'Session terminée. Relancez la commande.'))
        return finish()
      }
      const check = business.access(s)
      if (!check.ok) {
        emit(check.reason || '/offers')
        return finish()
      }
      const answers = pending ? [...pending.answers] : []
      const answer = pending ? raw : raw.slice(raw.split(/\s/)[0].length).trim()
      const current = parseQuestion(s.questions[answers.length])
      const value = current.options.length
        ? current.options.find((v) => v.toLowerCase() === answer.toLowerCase())
        : answer
      const valid = value && value.length <= 300 && !/[\r\n]/.test(value)
      if (valid) {
        answers.push(value)
        while (answers.length < s.questions.length) {
          const condition = s.branches?.find((b) => b.question === answers.length)
          if (
            !condition ||
            answers[condition.source] ===
              parseQuestion(s.questions[condition.source]).options[condition.choice]
          )
            break
          answers.push('')
        }
      }
      if (answers.length === s.questions.length) {
        emit(
          s.kind === 'booking'
            ? answers[0]
            : answers
                .map((answer, i) => (answer ? parseQuestion(s.questions![i]).prompt + ' ' + answer : ''))
                .filter(Boolean)
                .join('\n'),
          s,
          s.kind === 'forward' ? 'forward' : 'record',
        )
      } else {
        memory.form = { step: s.id, version, answers, until: now + 900000 }
        const { prompt, options } = parseQuestion(s.questions[answers.length])
        const retry = answer && !valid ? t('Please check your answer. ', 'Vérifiez votre réponse. ') : ''
        emit(
          retry +
            prompt +
            (guided
              ? retry
                ? ' · /cancel'
                : ''
              : (options.length ? '\n' + options.join(' · ') : '') + '\n/cancel'),
          s,
        )
      }
      return finish()
    }
  }
  for (const s of flow.steps) {
    if (s.store || s.calendar || (event.step && s.id !== event.step)) continue
    const check = business.access(s)
    if (!check.ok) {
      delete memory.seen[s.id]
      if (
        msg &&
        ((['assistant', 'quiz'].includes(s.kind) && !raw.startsWith('/')) ||
          cmd === s.key.toLowerCase() ||
          raw.toLowerCase() === s.key.toLowerCase())
      )
        emit(check.reason || '/offers')
      continue
    }
    const text = s.text.replace(
      /\{(key|text|value|link)\}/g,
      (_, k: string) =>
        ({ key: s.key, text: raw, value: String(event.value ?? ''), link: referralLink })[k] ?? '',
    )
    const prev = memory.seen[s.id]
    if (!msg) {
      if (
        event.type === 'price' &&
        ['crypto', 'price', 'stock'].includes(s.kind) &&
        event.key?.toUpperCase() === s.key.toUpperCase() &&
        event.value != null
      ) {
        if (!Number.isFinite(event.value)) continue
        if (s.tracking) {
          delete memory.seen[s.id]
          const report = observe(s, memory, event.value, now, fr)
          if (report) emit(text + '\n' + report, s)
          continue
        }
        if (memory.tracking?.[s.id]) {
          memory.tracking = { ...memory.tracking }
          delete memory.tracking[s.id]
        }
        const hit = s.below ? event.value < s.amount : event.value > s.amount
        memory.seen[s.id] = hit ? '1' : '0'
        if (hit && prev !== '1') emit(text, s)
      } else if (
        ((event.type === 'rss' && ['rss', 'summary'].includes(s.kind)) || event.type === s.kind) &&
        event.key === s.key &&
        event.id &&
        prev !== event.id
      ) {
        memory.seen[s.id] = event.id
        emit(s.kind === 'summary' ? raw : text, s, s.kind === 'summary' ? 'ai' : 'say')
      }
      continue
    }
    if (s.kind === 'moderate' && raw.toLowerCase().includes(s.key.toLowerCase())) {
      effects.length = 0
      emit('', s, 'delete')
      emit(text, s)
      break
    }
    if (s.kind === 'quiz' && !raw.startsWith('/')) {
      emit(
        raw.toLowerCase() === s.key.toLowerCase()
          ? t('Correct! 🎉', 'Bravo ! 🎉')
          : t('Try again. ', 'Réessayez. ') + s.text,
        s,
      )
      continue
    }
    if (s.kind === 'assistant' && !raw.startsWith('/')) {
      emit(raw, s, 'ai')
      continue
    }
    if (cmd !== s.key.toLowerCase() && raw.toLowerCase() !== s.key.toLowerCase()) continue
    switch (s.kind) {
      case 'channel':
        emit(s.text, s, 'invite')
        break
      case 'member':
      case 'shop':
        effects.push(business.purchase(s, raw))
        break
      case 'booking':
      case 'lead':
      case 'support':
      case 'forward':
      case 'contest':
      case 'script': {
        const body = raw.slice(s.key.length).trim()
        if (!body && s.kind !== 'contest') {
          if (guided && s.kind !== 'script') {
            memory.awaiting = { step: s.id, until: now + 900000 }
            emit(
              t(
                'What details would you like to send?',
                'Quelles informations souhaitez-vous transmettre ?',
              ),
            )
            break
          }
          emit(t('Include details after ', 'Ajoutez les détails après ') + s.key)
          break
        }
        emit(body, s, s.kind === 'forward' ? 'forward' : s.kind === 'script' ? 'script' : 'record')
        break
      }
      case 'reply':
      case 'referral':
      case 'deal':
        emit(text, s)
    }
  }
  if (guided && msg && !effects.length && memory.active)
    emit(t('Choose an option below or send /start.', 'Choisissez une option ou envoyez /start.'))
  return finish()
}
