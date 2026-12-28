import { authenticateMini, miniResult } from './mini'
import { z } from 'zod'
import { deliverReply, decodeTap } from './telegram'
import { notifyMerchant } from './connect'
import {
  depositStep,
  destinations,
  canNotify,
  followups,
  creditTotal,
  person,
  contactEdit,
} from '../engine'
import { containsCredential } from './credentials'
import {
  emptyLedger,
  ledgerRow,
  mayDeliver,
  receipt,
  run,
  type Signal,
  type Effect,
  type Flow,
  type Memory,
} from '../engine'
import { ensure, hash, Problem } from './base'
import { Store, type Bot, type Mode } from './store'
import { Plugins, localAI, tokenFor, connection, requirements } from './extensions'
import { adapters, readSource } from './connect'
import { tg, product, invoice, updates, rights, repeatable, paymentRecord } from './telegram'

const key = z.string().trim().min(1).max(120),
  text = z.string().max(4096)
export const incoming = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('message'),
      text: text.min(1),
      callback: z
        .string()
        .regex(/^cr:[a-f0-9-]{12}:\d{1,2}$/)
        .optional(),
    })
    .strict(),
  z
    .object({ type: z.literal('price'), key, value: z.number().finite(), text: text.default('') })
    .strict(),
  z.object({ type: z.enum(['hook', 'rss', 'schedule']), key, id: key, text: text.default('') }).strict(),
])
type Pending = { effect: Effect; message?: number; broadcast: boolean }
const description = (err: unknown) => (err instanceof Problem ? err.message : 'unavailable')
export class Runtime {
  private polling = new Set<string>()
  private sending = new Set<string>()
  private watching = new Set<string>()
  private due = new Map<string, number>()
  private verified = new Map<string, string>()
  constructor(
    readonly store: Store,
    readonly plugins = new Plugins(),
  ) {}
  private async authorize(id: string, flow: Flow) {
    requirements(flow)
    if (flow.mini)
      ensure(/^https:\/\/[a-zA-Z0-9.-]+(:\d+)?$/.test(process.env.MINI_ORIGIN || ''), 'mini')
    const token = tokenFor(id)
    ensure(token, 'token')
    const me = await tg(token, 'getMe')
    ensure(me?.is_bot && Number.isSafeInteger(me.id), 'token')
    ensure(!(await tg(token, 'getWebhookInfo')).url, 'webhook')
    return { me, token }
  }
  async start(id: string, rev: number, mode: Mode) {
    const flow = this.store.flow(id, rev)
    this.plugins.referenced(flow)
    if (mode === 'telegram') {
      const { me, token } = await this.authorize(id, flow)
      this.store.start(id, rev, me)
      this.verified.set(id, token)
    } else this.store.start(id, rev)
    this.due.delete(id)
  }
  private async token(id: string) {
    const bot = this.store.bot(id)
    ensure(bot.identity, 'identity')
    if (!this.verified.has(id)) {
      const { me, token } = await this.authorize(id, this.store.flow(id, bot.live!))
      ensure(String(me.id) === bot.identity, 'identity')
      this.verified.set(id, token)
    }
    return this.verified.get(id)!
  }
  private paid(id: string, chat: string) {
    return rights(
      this.store.all(
        "SELECT step,units,currency FROM orders WHERE bot=? AND chat=? AND status IN ('active','canceled') AND (expires IS NULL OR expires>?)",
        id,
        chat,
        Math.floor(Date.now() / 1000),
      ),
    )
  }
  private queue(bot: Bot, chat: string, effect: Effect, broadcast = false, message?: number) {
    this.store.exec(
      'INSERT INTO outbox(bot,mode,rev,chat,body) VALUES(?,?,?,?,?)',
      bot.id,
      bot.mode,
      bot.live,
      chat,
      JSON.stringify({ effect, message, broadcast }),
    )
  }
  private accept(bot: Bot, ticket: string) {
    return (
      this.store.exec(
        'INSERT OR IGNORE INTO events(bot,mode,ticket) VALUES(?,?,?)',
        bot.id,
        bot.mode,
        ticket,
      ).changes > 0
    )
  }
  // Recording the input, updating memory and enqueuing the effects form one atomic write.
  event(
    id: string,
    ev: Signal,
    mode: Mode,
    origin?: { chat: string; ticket: string; message?: number; group?: boolean; capture?: Effect[] },
    rev?: number,
  ) {
    const db = this.store,
      b = db.bot(id)
    ensure(b.running && b.live && b.mode === mode && (!rev || rev === b.live), 'inactive', 409)
    const flow = db.flow(id, b.live)
    const ticket =
      origin?.ticket ??
      (ev.id ? hash(JSON.stringify([ev.type, ev.step, ev.key, ev.id])) : crypto.randomUUID())
    return db.transaction(() => {
      if (!this.accept(b, ticket)) return 0
      const chats = origin
        ? [origin.chat]
        : db
            .all(
              "SELECT chat FROM audience WHERE bot=? AND mode=? AND json_extract(memory,'$.active')=1",
              id,
              mode,
            )
            .map((r) => String(r.chat))
      let count = 0
      for (const chat of chats) {
        const prev = db.get(
          'SELECT memory FROM audience WHERE bot=? AND mode=? AND chat=?',
          id,
          mode,
          chat,
        )
        const memory: Memory = prev ? JSON.parse(String(prev.memory)) : {}
        const { paid, wallet } = mode === 'telegram' ? this.paid(id, chat) : { paid: [], wallet: {} }
        const link =
          'https://t.me/' + (b.username || 'local_bot') + '?start=r' + hash(id + chat).slice(0, 24)
        if (
          !prev &&
          !origin?.group &&
          ev.type === 'message' &&
          /^\/start r[a-f0-9]{24}$/.test(ev.text)
        ) {
          const sponsor = db
            .all('SELECT chat FROM audience WHERE bot=? AND mode=?', id, mode)
            .find((r) => hash(id + r.chat).slice(0, 24) === ev.text.slice(8))
          if (sponsor && sponsor.chat !== chat)
            db.exec(
              "INSERT OR IGNORE INTO records(bot,mode,chat,kind,value,dedup) VALUES(?,?,?,'referral',?,?)",
              id,
              mode,
              sponsor.chat,
              chat,
              'ref:' + chat,
            )
        }
        if (mode === 'telegram' && !memory.business?.spent && Object.keys(wallet).length) {
          const debit = db.get('select spent from credit_debits where bot=? and chat=?', id, chat)
          if (debit) memory.business = { ...memory.business, spent: JSON.parse(String(debit.spent)) }
        }
        const ledger = emptyLedger(),
          now = Date.now()
        if (ev.type === 'message' && flow.steps.some((x) => x.store || x.calendar))
          for (const row of db.all(
            'select chat,detail from fulfilments where bot=? and mode=? order by rowid desc',
            id,
            mode,
          ))
            ledgerRow(ledger, JSON.parse(String(row.detail)), row.chat === chat, now)
        const result = run(flow, ev, memory, paid, link, wallet, now, ledger)
        if (!origin?.group && mode === 'telegram' && result.memory.business?.spent)
          db.exec(
            'insert or replace into credit_debits(bot,chat,spent) values(?,?,?)',
            id,
            chat,
            JSON.stringify(result.memory.business.spent),
          )
        if (!origin?.group)
          db.exec(
            'INSERT OR REPLACE INTO audience VALUES(?,?,?,?)',
            id,
            mode,
            chat,
            JSON.stringify(result.memory),
          )
        for (const e of result.effects) {
          if (origin?.group && e.step?.kind !== 'moderate') continue
          if (e.human)
            db.exec(
              "insert into records(bot,mode,chat,kind,value) values (?,?,?,'message',?)",
              id,
              mode,
              chat,
              ev.text,
            )
          if (e.entry) {
            const entry = e.entry
            db.exec(
              'insert into fulfilments(bot,mode,chat,id,detail) values(?,?,?,?,?) on conflict(bot,mode,id) do update set detail=excluded.detail,reminded=0 where fulfilments.chat=excluded.chat',
              id,
              mode,
              chat,
              entry.id,
              JSON.stringify(entry),
            )
            for (const extra of destinations(flow, entry)) this.queue(b, chat, extra)
            delete e.entry
          }
          if (e.type === 'record') {
            const s = e.step!
            const unique =
              s.kind === 'booking'
                ? s.id + ':' + e.text.toLowerCase()
                : s.kind === 'contest'
                  ? s.id + ':' + chat
                  : null
            const added = db.exec(
              'INSERT OR IGNORE INTO records(bot,mode,chat,kind,value,dedup) VALUES(?,?,?,?,?,?)',
              id,
              mode,
              chat,
              s.kind,
              e.text,
              unique,
            )
            e.type = 'say'
            e.text = added.changes
              ? s.text.replaceAll('{text}', () => e.text)
              : flow.locale === 'fr'
                ? 'Déjà enregistré.'
                : 'Already registered.'
          }
          if (origin?.capture) origin.capture.push(e)
          else if (flow.mini && ev.type === 'message' && !origin?.group && e.type === 'say')
            e.mini = { text: flow.mini.title, url: process.env.MINI_ORIGIN + '/api/mini/' + id }
          if (!origin?.capture || e.type !== 'say') this.queue(b, chat, e, !origin, origin?.message)
          count++
        }
      }
      db.log(id, 'event', ev.type + ' · ' + count)
      return count
    })
  }
  async mini(id: string, raw: unknown) {
    const db = this.store,
      b = db.bot(id)
    ensure(b.mode === 'telegram' && b.running && b.live, 'inactive', 409)
    const flow = db.flow(id, b.live)
    ensure(flow.mini, 'inactive', 409)
    const { chat, ticket, event } = authenticateMini(raw, await this.token(id))
    const capture: Effect[] = []
    this.event(id, event, 'telegram', { chat, ticket, capture }, b.live)
    const m = db.get('select memory from audience where bot=? and mode=? and chat=?', id, b.mode, chat)
    ensure(m, 'inactive', 409)
    const { paid, wallet } = this.paid(id, chat)
    return miniResult(flow, capture, JSON.parse(String(m.memory)), this.entries(b, chat), paid, wallet)
  }
  async local(id: string, raw: unknown) {
    const ev = incoming.parse(raw)
    const origin = ev.type === 'message' ? { chat: 'preview', ticket: crypto.randomUUID() } : undefined
    const count = this.event(id, ev, 'local', origin)
    const messages = await this.flush(id)
    const row = this.store.get(
      "select memory from audience where bot=? and mode='local' and chat='preview'",
      id,
    )
    const panel: Memory['panel'] = row && JSON.parse(String(row.memory)).panel
    return {
      count,
      messages,
      ...(panel
        ? {
            buttons: panel.actions.map((v, i) => ({
              text: v.label,
              callback: 'cr:' + panel.id + ':' + i,
            })),
          }
        : {}),
    }
  }
  async update(id: string, u: any, token: string) {
    const db = this.store,
      b = db.bot(id)
    ensure(b.mode === 'telegram' && b.live && b.running, 'inactive')
    const flow = db.flow(id, b.live)
    const ticket = 'tg:' + z.number().int().parse(u.update_id)
    if (u.pre_checkout_query) {
      const q = u.pre_checkout_query,
        chat = String(q.from.id),
        key = String(q.invoice_payload).split(':')[0],
        row = db.get(
          "select detail from fulfilments where bot=? and mode='telegram' and chat=? and id=?",
          id,
          chat,
          key,
        ),
        deposit = row && depositStep(JSON.parse(String(row.detail)), flow),
        s = product(deposit ? { ...flow, steps: [deposit] } : flow, q, chat)
      const claimed =
        row &&
        db.get(
          "select 1 from checkout_terms where bot=? and chat=? and json_extract(snapshot,'$.id')=?",
          id,
          chat,
          key,
        )
      const ok =
        !!s &&
        !claimed &&
        (!row || !!deposit) &&
        (repeatable(s) || !this.paid(id, chat).paid.includes(s.id))
      if (ok)
        db.exec(
          'INSERT OR IGNORE INTO checkout_terms(bot,chat,payload,snapshot) VALUES(?,?,?,?)',
          id,
          chat,
          q.invoice_payload,
          JSON.stringify(s),
        )
      await tg(token, 'answerPreCheckoutQuery', {
        pre_checkout_query_id: q.id,
        ok,
        ...(!ok ? { error_message: 'Unavailable or already paid.' } : {}),
      })
      return
    }
    const m = u.callback_query ? await decodeTap(u.callback_query, token) : u.message,
      sub = u.subscription
    if (!m && !sub) return
    const chat = String(sub?.user?.id ?? m?.chat?.id)
    const paid = m?.successful_payment,
      refund = m?.refunded_payment
    if (paid || refund || sub) {
      db.transaction(() => {
        if (!this.accept(b, ticket)) return
        if (sub) {
          const [step, user] = String(sub.invoice_payload).split(':')
          if (user !== chat) return
          db.exec(
            "UPDATE orders SET status=? WHERE bot=? AND chat=? AND step=? AND status!='refunded'",
            sub.state === 'active' ? 'active' : 'canceled',
            id,
            chat,
            step,
          )
          db.log(id, 'subscription', sub.state)
          return
        }
        if (m.chat.type !== 'private' || String(m.from?.id) !== chat) return
        if (refund) {
          db.exec(
            "UPDATE orders SET status='refunded' WHERE bot=? AND chat=? AND charge=?",
            id,
            chat,
            refund.telegram_payment_charge_id,
          )
          db.log(id, 'refund')
          return
        }
        const savedTerms = db.get(
          'SELECT snapshot FROM checkout_terms WHERE bot=? AND chat=? AND payload=?',
          id,
          chat,
          paid.invoice_payload || '',
        )
        const step = product(
          savedTerms ? { ...flow, steps: [JSON.parse(String(savedTerms.snapshot))] } : flow,
          paid,
          chat,
        )
        if (
          !step ||
          !paid.telegram_payment_charge_id ||
          (step.kind === 'member' && !Number.isSafeInteger(paid.subscription_expiration_date))
        ) {
          db.log(id, 'payment_review')
          return
        }
        const referral = db.get(
          "SELECT chat FROM records WHERE bot=? AND mode='telegram' AND kind='referral' AND value=? AND chat<>? LIMIT 1",
          id,
          chat,
          chat,
        )
        const sale = paymentRecord(step, paid, referral ? String(referral.chat) : undefined)
        const saved = db.exec(
          "INSERT OR IGNORE INTO orders(bot,chat,charge,step,amount,expires,status,currency,units,promo,partner,commission,reference,payload,created) VALUES(?,?,?,?,?,?,'active',?,?,?,?,?,?,?,CURRENT_TIMESTAMP)",
          id,
          chat,
          paid.telegram_payment_charge_id,
          step.id,
          sale.amount,
          step.kind === 'member' ? paid.subscription_expiration_date : null,
          sale.currency,
          sale.units,
          sale.promo,
          sale.partner,
          sale.commission,
          sale.reference,
          paid.invoice_payload,
        )
        if (saved.changes) {
          this.queue(b, chat, { type: 'say', text: receipt(step, flow.locale === 'fr'), step })
          db.log(id, 'payment', sale.amount + ' ' + sale.currency)
        }
      })
      return
    }
    if (!m.text || m.from?.is_bot) return
    const group = m.chat.type !== 'private'
    if (group && !flow.steps.some((s) => s.kind === 'moderate')) return
    if (
      !group &&
      (!/^\/support/.test(m.text) ||
        (!flow.steps.some((s) => s.key === '/support') &&
          flow.steps.some((s) => s.kind === 'shop' || s.kind === 'member'))) &&
      /^\/(?:paysupport|support)(?:@\w+)?(?:\s|$)/i.test(m.text)
    ) {
      db.transaction(() => {
        if (this.accept(b, ticket))
          this.queue(b, chat, { type: 'say', text: process.env.PAYMENT_SUPPORT || '/help' })
      })
      return
    }
    this.event(
      id,
      { type: 'message', text: m.text.slice(0, 4096), callback: m.callback },
      'telegram',
      { chat, ticket, message: m.message_id, group },
      b.live,
    )
  }
  async order(id: string, charge: string, refund: boolean, external = false) {
    const row = this.store.get(
      "SELECT * FROM orders WHERE bot=? AND charge=? AND status!='refunded'",
      id,
      charge,
    )
    ensure(row, 'order')
    ensure(refund || (row.status === 'active' && Number(row.expires) * 1000 > Date.now()), 'expired')
    ensure(external ? refund && row.currency !== 'XTR' : row.currency === 'XTR', 'order')
    if (!external)
      await tg(await this.token(id), refund ? 'refundStarPayment' : 'editUserStarSubscription', {
        user_id: Number(row.chat),
        telegram_payment_charge_id: charge,
        ...(refund ? {} : { is_canceled: true }),
      })
    this.store.exec(
      'UPDATE orders SET status=? WHERE bot=? AND charge=?',
      refund ? 'refunded' : 'canceled',
      id,
      charge,
    )
    this.store.log(id, refund ? 'refunded' : 'canceled')
  }
  private async deliver(b: Bot, chat: string, p: Pending, job: number) {
    const { effect: e } = p,
      s = e.step,
      db = this.store
    const current = () => {
      const next = db.bot(b.id)
      if (!next.running || next.mode !== b.mode || b.live !== next.live) return false
      if (
        p.broadcast &&
        !db.get(
          "SELECT 1 FROM audience WHERE bot=? AND mode=? AND chat=? AND json_extract(memory,'$.active')=1",
          b.id,
          b.mode,
          chat,
        )
      )
        return false
      if (e.marketing || e.notice) {
        const row = db.get(
          'select memory from audience where bot=? and mode=? and chat=?',
          b.id,
          b.mode,
          chat,
        )
        if (!row || !canNotify(e, JSON.parse(String(row.memory)), this.entries(b, chat))) return false
      }
      if (!s?.requires && (!s || !['shop', 'member'].includes(s.kind))) return true
      const { paid, wallet } = this.paid(b.id, chat)
      return mayDeliver(e, paid, wallet)
    }
    if (!current()) return
    if (e.outbound) {
      if (b.mode === 'local') return
      const row = db.get(
        'select detail from fulfilments where bot=? and mode=? and chat=? and id=?',
        b.id,
        b.mode,
        chat,
        e.outbound.entry,
      )
      if (row)
        await notifyMerchant(
          b.id,
          connection(e.outbound.channel),
          e.outbound.channel,
          JSON.parse(String(row.detail)),
          hash(b.id + ':' + job),
        )
      return
    }
    let body = e.text
    if (e.type === 'script') body = await this.plugins.evaluate(s!.text, e.text)
    if (b.mode === 'local') {
      const detail = ['say', 'script'].includes(e.type) ? body : '[' + e.type + ']'
      db.log(b.id, 'notification', detail)
      return detail
    }
    const token = await this.token(b.id)
    if (!current()) return
    const flow = db.flow(b.id, b.live!)
    if (
      e.type === 'invoice' &&
      s?.key === '/deposit' &&
      s.offer?.pickup &&
      db.get(
        "select 1 from checkout_terms where bot=? and chat=? and json_extract(snapshot,'$.id')=?",
        b.id,
        chat,
        s.id,
      )
    ) {
      await tg(token, 'sendMessage', {
        chat_id: chat,
        text:
          flow.locale === 'fr'
            ? 'Acompte déjà présenté. Vérifiez le paiement avec /paysupport.'
            : 'Deposit already submitted. Check with /paysupport.',
      })
      return
    }
    if (e.type === 'invoice')
      await invoice(token, chat, s!, flow, e.code, s?.offer?.pickup ? connection('payments') : undefined)
    else if (e.type === 'delete')
      await tg(token, 'deleteMessage', { chat_id: chat, message_id: p.message })
    else if (e.type === 'invite') {
      const link = await tg(token, 'createChatSubscriptionInviteLink', {
        chat_id: connection('channel'),
        name: flow.name.slice(0, 32),
        subscription_period: 2592000,
        subscription_price: s!.amount,
      })
      if (current())
        await tg(token, 'sendMessage', {
          chat_id: chat,
          text: body,
          reply_markup: {
            inline_keyboard: [[{ text: s!.amount + ' ⭐ · 30d', url: link.invite_link }]],
          },
        })
    } else {
      if (e.type === 'ai') body = await localAI.ai(s!.text, e.text)
      if (e.type === 'forward') {
        await adapters[s!.connector](connection(s!.connector), body, hash(b.id + ':' + job))
        body = s!.text
      }
      if (current()) await deliverReply(token, chat, body.slice(0, 4096), e)
    }
    db.log(b.id, 'delivered', e.type)
  }
  async flush(id: string) {
    const lines: string[] = []
    if (this.sending.has(id)) return lines
    this.sending.add(id)
    try {
      const db = this.store
      for (let i = 0; i < 100; i++) {
        const b = db.bot(id)
        if (!b.running) break
        const job = db.get(
          'SELECT * FROM outbox WHERE bot=? AND mode=? AND due<=? ORDER BY id LIMIT 1',
          id,
          b.mode,
          Date.now(),
        )
        if (!job) break
        try {
          if (job.rev === b.live) {
            const result = await this.deliver(
              b,
              String(job.chat),
              JSON.parse(String(job.body)),
              Number(job.id),
            )
            if (result !== undefined) lines.push(result)
          } else db.log(id, 'stale', 'v' + job.rev)
          db.exec('DELETE FROM outbox WHERE id=?', job.id)
        } catch (e) {
          const tries = Number(job.tries) + 1
          db.exec(
            'UPDATE outbox SET tries=?,due=? WHERE id=?',
            tries,
            tries >= 5 ? Number.MAX_SAFE_INTEGER : Date.now() + 1000 * 2 ** tries,
            job.id,
          )
          db.log(id, tries >= 5 ? 'failed' : 'retry', description(e))
        }
      }
      return lines
    } finally {
      this.sending.delete(id)
    }
  }
  private async receive(b: Bot) {
    if (this.polling.has(b.id) || (this.due.get('poll:' + b.id) || 0) > Date.now()) return
    this.polling.add(b.id)
    try {
      const token = await this.token(b.id)
      const batch = await tg(token, 'getUpdates', {
        offset: b.offset,
        timeout: 3,
        allowed_updates: updates,
      })
      for (const u of batch) {
        await this.update(b.id, u, token)
        this.store.exec('UPDATE bots SET offset=? WHERE id=?', u.update_id + 1, b.id)
      }
    } catch (e) {
      this.store.log(b.id, 'poll_error', description(e))
      this.due.set('poll:' + b.id, Date.now() + 10000)
    } finally {
      this.polling.delete(b.id)
    }
  }
  private entries(b: Bot, chat: string) {
    return this.store
      .all(
        'SELECT detail FROM fulfilments WHERE bot=? and mode=? and chat=? order by rowid desc',
        b.id,
        b.mode,
        chat,
      )
      .map((r) => JSON.parse(String(r.detail)))
  }
  customers(id: string, x: Record<string, unknown>) {
    const b = this.store.bot(id),
      db = this.store
    if (x.action === 'people') {
      const offset = z
        .number()
        .int()
        .min(0)
        .parse(x.offset ?? 0)
      const rows = db.all(
        'select chat,memory from audience where bot=? and mode=? order by chat limit 201 offset ?',
        id,
        b.mode,
        offset,
      )
      return {
        people: rows.slice(0, 200).map((r) => person(String(r.chat), JSON.parse(String(r.memory)))),
        more: rows.length > 200,
      }
    }
    const chat = z
      .string()
      .regex(/^[\w-]{1,60}$/)
      .parse(x.chat)
    const row = db.get('select memory from audience where bot=? and mode=? and chat=?', id, b.mode, chat)
    ensure(row, 'not_found')
    const m = JSON.parse(String(row.memory))
    if (x.action === 'forget') {
      return db.transaction(() => {
        db.exec(
          "update fulfilments set chat='erased:'||id,detail=json_set(json_remove(detail,'$.contact'),'$.status',case when json_extract(detail,'$.kind')='booking' then 'cancelled' else json_extract(detail,'$.status') end) where bot=? and mode=? and chat=?",
          id,
          b.mode,
          chat,
        )
        if (b.mode === 'telegram' && m.business?.spent)
          db.exec(
            'insert or replace into credit_debits(bot,chat,spent) values(?,?,?)',
            id,
            chat,
            JSON.stringify(m.business.spent),
          )
        for (const table of ['records', 'audience', 'outbox'])
          db.exec('delete from ' + table + ' where bot=? and mode=? and chat=?', id, b.mode, chat)
        return {}
      })
    }
    if (x.action === 'saveContact') {
      const data = contactEdit.parse(x.data)
      ensure(!containsCredential(data), 'credential')
      m.client = { ...m.client, ...data }
      db.exec(
        'update audience set memory=? where bot=? and mode=? and chat=?',
        JSON.stringify(m),
        id,
        b.mode,
        chat,
      )
    }
    if (x.action === 'humanReply') {
      const text = z.string().trim().min(1).max(2400).parse(x.text)
      ensure(!containsCredential(text) && m.active && b.running && m.client?.human, 'inactive')
      db.transaction(() => {
        this.queue(b, chat, { type: 'say', text }, true)
        db.exec(
          "insert into records(bot,mode,chat,kind,value) values(?,?,?,'operator',?)",
          id,
          b.mode,
          chat,
          text,
        )
      })
    }
    if (x.action === 'statusChange') {
      const changed = db.exec(
        "update fulfilments set detail=json_set(detail,'$.status',?) where bot=? and mode=? and chat=? and id=? and json_extract(detail,'$.status') in ('new','accepted')",
        z.enum(['accepted', 'done', 'cancelled']).parse(x.status),
        id,
        b.mode,
        chat,
        z.string().uuid().parse(x.entry),
      )
      ensure(changed.changes, 'conflict')
      const row = db.get(
        'select detail from fulfilments where bot=? and mode=? and chat=? and id=?',
        id,
        b.mode,
        chat,
        String(x.entry),
      )
      if (row && b.running && b.live)
        for (const e of destinations(db.flow(id, b.live), JSON.parse(String(row.detail))))
          this.queue(b, chat, e)
    }
    return {
      profile: person(chat, m),
      note: m.client?.note || '',
      credits: creditTotal(this.paid(id, chat).wallet, m),
      entries: this.entries(b, chat).slice(0, 100),
      interactions: db.all(
        'select kind,value as data,created from records where bot=? and mode=? and chat=? order by id desc limit 100',
        id,
        b.mode,
        chat,
      ),
      orders: db.all(
        "select step,status,currency,amount,datetime(expires,'unixepoch') as expires,created,units from orders where bot=? and chat=? order by rowid desc limit 100",
        id,
        chat,
      ),
    }
  }
  private reminders(b: Bot) {
    const flow = this.store.flow(b.id, b.live!),
      db = this.store
    if (!flow.followups?.length && !flow.steps.some((s) => s.calendar)) return
    db.transaction(() => {
      for (const row of db.all(
        "select chat,memory from audience where bot=? and mode=? and json_extract(memory,'$.active')=1",
        b.id,
        b.mode,
      )) {
        const chat = String(row.chat),
          m = JSON.parse(String(row.memory))
        const expires = db
          .all(
            "select expires from orders where bot=? and chat=? and status in ('active','canceled') and expires is not null",
            b.id,
            chat,
          )
          .map((x) => Number(x.expires) * 1000)
        const list = followups(flow, m, this.entries(b, chat), expires, Date.now())
        if (list.length)
          db.exec(
            'update audience set memory=? where bot=? and mode=? and chat=?',
            JSON.stringify(m),
            b.id,
            b.mode,
            chat,
          )
        for (const e of list) this.queue(b, chat, e, true)
      }
    })
  }
  private async sources(b: Bot) {
    if (this.watching.has(b.id) || (this.due.get(b.id) || 0) > Date.now()) return
    this.watching.add(b.id)
    this.due.set(b.id, Date.now() + 60000)
    try {
      await this.token(b.id)
      this.reminders(b)
      for (const s of this.store.flow(b.id, b.live!).steps) {
        try {
          const event = await readSource(s, new Date(), async (key) => connection(key))
          if (event) this.event(b.id, event, 'telegram', undefined, b.live!)
        } catch (e) {
          this.store.log(b.id, 'source_error', s.kind + ' · ' + description(e))
        }
      }
    } finally {
      this.watching.delete(b.id)
    }
  }
  tick() {
    for (const row of this.store.all('SELECT id FROM bots WHERE running=1')) {
      const b = this.store.bot(String(row.id))
      const report = (e: unknown) => this.store.log(b.id, 'worker_error', description(e))
      if (b.mode === 'telegram') {
        void this.receive(b).catch(report)
        void this.sources(b).catch(report)
      }
      void this.flush(b.id).catch(report)
    }
  }
}
