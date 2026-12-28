import { z } from 'zod'
import type { Effect, Flow, Memory, Step } from './index'

const count = z.number().int().min(1).max(1000000)
export const offerSchema = z
  .object({
    trialDays: count.max(365).optional(),
    credits: count.optional(),
    promo: z
      .object({ code: z.string().regex(/^[A-Z0-9_-]{2,24}$/), percent: count.max(99) })
      .strict()
      .optional(),
    commission: count.max(100).optional(),
    terms: z.string().trim().min(2).max(600).optional(),
    // External payments never deliver content or grant digital rights.
    pickup: z
      .object({ currency: z.enum(['EUR', 'USD', 'GBP']), item: z.string().trim().min(2).max(32) })
      .strict()
      .optional(),
  })
  .strict()
export const meterSchema = z
  .object({
    daily: count.optional(),
    free: count.optional(),
    cost: count.optional(),
  })
  .strict()
export type Offer = z.infer<typeof offerSchema>
export type Meter = z.infer<typeof meterSchema>
export type Wallet = Record<string, number>
export type Usage = {
  trials?: Record<string, number>
  spent?: Wallet
  uses?: Record<string, { day: number; n: number }>
  checkouts?: number
}
export type Grant = { trialUntil?: number; free?: true; debit?: number }
export function sells(s: Step) {
  return s.kind === 'shop' || s.kind === 'member'
}
export function canUnlock(s: Step) {
  return sells(s) && !s.offer?.pickup
}
export function currency(s: Step) {
  return s.offer?.pickup?.currency || 'XTR'
}
export function moneyText(amount: number, unit = 'XTR', fr = false) {
  return unit === 'XTR'
    ? amount + ' ⭐'
    : new Intl.NumberFormat(fr ? 'fr-FR' : 'en-US', { style: 'currency', currency: unit }).format(
        amount / 100,
      )
}
export function quote(s: Step, code?: string) {
  if (!code) return s.amount
  const p = s.offer?.promo
  if (!p || code.toUpperCase() !== p.code) return 0
  return Math.max(1, Math.floor((s.amount * (100 - p.percent)) / 100))
}
export function unusedPack(s: Step, flow: Flow) {
  return !!s.offer?.credits && !flow.steps.some((x) => x.requires === s.id)
}
export function validBusiness(steps: Step[]) {
  return steps.every((s) => {
    const a = s.offer,
      m = s.meter
    if (a && !sells(s)) return false
    if (a?.credits && (s.kind !== 'shop' || a.trialDays)) return false
    if (a?.trialDays && s.kind !== 'member') return false
    if (
      a?.pickup &&
      (s.kind !== 'shop' ||
        a.credits ||
        a.trialDays ||
        s.amount < 100 ||
        (a.promo && quote(s, a.promo.code) < 100))
    )
      return false
    if (m && ['member', 'shop', 'channel', 'moderate'].includes(s.kind)) return false
    const gate = steps.find((x) => x.id === s.requires)
    if (m?.free && (!gate || !canUnlock(gate))) return false
    if (m?.cost && !gate?.offer?.credits) return false
    if (m?.free && m.daily && m.daily <= m.free) return false
    if (
      a &&
      (!/^\/[a-z0-9_]{1,32}$/.test(s.key) ||
        [
          '/start',
          '/stop',
          '/terms',
          '/trial',
          '/balance',
          '/offers',
          '/paysupport',
          '/cancel',
        ].includes(s.key) ||
        steps.some((x) => x !== s && x.key.toLowerCase() === s.key))
    )
      return false
    return true
  })
}
export function receipt(s: Step, fr: boolean) {
  if (s.offer?.pickup && s.key === '/deposit')
    return fr ? 'Acompte reçu. Assistance via /paysupport.' : 'Deposit received. Help via /paysupport.'
  if (s.offer?.pickup)
    return fr
      ? 'Paiement reçu. Contactez /paysupport pour le retrait sur place.'
      : 'Payment received. Use /paysupport to arrange in-person pickup.'
  if (s.offer?.credits)
    return '+' + s.offer.credits + (fr ? ' crédits · /balance' : ' credits · /balance')
  return s.text
}
export function priceLine(s: Step, fr: boolean) {
  return [
    s.key,
    moneyText(s.amount, currency(s), fr),
    s.kind === 'member' ? (fr ? 'tous les 30 jours' : 'every 30 days') : '',
    s.offer?.credits ? s.offer.credits + (fr ? ' crédits' : ' credits') : '',
    s.offer?.pickup?.item,
    s.offer?.trialDays
      ? (fr ? 'Essai gratuit ' : 'Free trial ') +
        s.offer.trialDays +
        (fr ? ' j · /trial ' : ' days · /trial ') +
        s.key.slice(1)
      : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

// The caller commits this memory in the same transaction as the event and outbox.
// The ledger remains authoritative for money and credits. No balances come from chat.
export function commerce(flow: Flow, memory: Memory, paid: string[], wallet: Wallet, now: number) {
  const fr = flow.locale === 'fr',
    t = (en: string, f: string) => (fr ? f : en)
  const offers = flow.steps.filter(sells),
    day = Math.floor(now / 86400000)
  const enabled = offers.length || flow.steps.some((s) => s.meter)
  const usage: Usage = enabled ? structuredClone(memory.business || {}) : {}
  if (enabled) memory.business = usage
  const balance = (id: string) => Math.max(0, (wallet[id] || 0) - (usage.spent?.[id] || 0))
  function access(s: Step, consume = false): { ok: boolean; reason?: string; grant?: Grant } {
    if (!s.requires && !s.meter) return { ok: true }
    const m = s.meter,
      used = usage.uses?.[s.id],
      n = used?.day === day ? used.n : 0
    if (m?.daily && n >= m.daily)
      return {
        ok: false,
        reason: t(
          'Daily limit reached. Resets at 00:00 UTC.',
          'Limite quotidienne atteinte. Remise à zéro à 00 h UTC.',
        ),
      }
    const gate = offers.find((x) => x.id === s.requires)
    let grant: Grant | undefined
    if (s.requires) {
      if (!gate || !canUnlock(gate)) return { ok: false }
      const id = gate.id,
        trial = usage.trials?.[id] || 0,
        credits = gate.offer?.credits,
        cost = m?.cost || 1
      if (m?.free && n < m.free) grant = { free: true }
      else if (credits && balance(id) >= cost) {
        const debit = (usage.spent?.[id] || 0) + cost
        if (consume) (usage.spent ??= {})[id] = debit
        grant = { debit }
      } else if (!credits && paid.includes(id)) {
        /* Paid access is rechecked at delivery. */
      } else if (gate.offer?.trialDays && trial > now) grant = { trialUntil: trial }
      else
        return {
          ok: false,
          reason:
            (credits
              ? t('Not enough credits. Top up with ', 'Crédits insuffisants. Rechargez avec ')
              : gate.kind === 'shop'
                ? t('Unlock with ', 'Débloquez avec ')
                : t('For members only. Subscribe with ', 'Réservé aux membres. Abonnez-vous avec ')) +
            gate.key +
            (gate.offer?.trialDays && !trial
              ? t(' or try /trial ', ' ou testez /trial ') + gate.key.slice(1)
              : ''),
        }
    }
    if (consume && (m?.daily || m?.free)) (usage.uses ??= {})[s.id] = { day, n: n + 1 }
    return { ok: true, grant }
  }
  function command(cmd: string, raw: string) {
    if (cmd === '/terms' && flow.steps.some((s) => s.calendar?.deposit))
      return [
        ...flow.steps.flatMap((s) => (s.calendar?.deposit ? [s.calendar.deposit.terms] : [])),
        ...offers.map((s) => s.offer?.terms || priceLine(s, fr)),
        '/paysupport',
      ].join('\n')
    if (!offers.length || flow.steps.some((s) => s.key === cmd)) return
    if (cmd === '/offers') return offers.map((s) => priceLine(s, fr)).join('\n')
    if (cmd === '/terms')
      return [
        t(
          'Before paying, review the offer. For merchant support use /paysupport.',
          'Vérifiez votre offre avant de payer. Contactez le vendeur avec /paysupport.',
        ),
        ...offers.map((s) => [priceLine(s, fr), s.offer?.terms].filter(Boolean).join('\n')),
      ]
        .join('\n')
        .slice(0, 3900)
    if (cmd === '/balance')
      return offers
        .map(
          (s) =>
            s.key +
            ' · ' +
            (s.offer?.credits
              ? balance(s.id) + t(' credits', ' crédits')
              : paid.includes(s.id)
                ? t('Active', 'Actif')
                : (usage.trials?.[s.id] || 0) > now
                  ? t('Trial', 'Essai')
                  : t('Inactive', 'Inactif')),
        )
        .join('\n')
    if (cmd !== '/trial') return
    const key = raw.split(/\s+/)[1]?.replace(/^\//, '').toLowerCase()
    const trials = offers.filter((o) => o.offer?.trialDays)
    const s = !key && trials.length === 1 ? trials[0] : trials.find((x) => x.key === '/' + key)
    if (!s)
      return t('See /offers for available trials.', 'Consultez les essais disponibles avec /offers.')
    if (paid.includes(s.id) || usage.trials?.[s.id])
      return t('Trial already used or subscription active.', 'Essai déjà utilisé ou abonnement actif.')
    const end = now + s.offer!.trialDays! * 86400000
    ;(usage.trials ??= {})[s.id] = end
    return (
      t('Free trial until ', 'Essai gratuit jusqu’au ') +
      new Date(end).toISOString().slice(0, 16).replace('T', ' ') +
      t(' UTC. No automatic charge.', ' UTC. Aucun prélèvement automatique.')
    )
  }
  function purchase(s: Step, raw: string): Effect {
    if (paid.includes(s.id) && !s.offer?.credits && !s.offer?.pickup)
      return { type: 'say', text: s.text, step: s }
    const code = raw.split(/\s+/)[1]?.toUpperCase(),
      amount = quote(s, code)
    if (!amount)
      return {
        type: 'say',
        text: t('Invalid promotion code. Try ', 'Code promotionnel invalide. Essayez ') + s.key,
      }
    usage.checkouts = (usage.checkouts || 0) + 1
    return {
      type: 'invoice',
      text: moneyText(amount, currency(s), fr),
      step: s,
      ...(code ? { code } : {}),
    }
  }
  return { access, command, purchase }
}

// Delayed effects must be checked a second time. A debit refers to a cumulative,
// durable total so refunds cannot be used to mint credits or replay old grants.
export function mayDeliver(e: Effect, paid: string[], wallet: Wallet = {}, now = Date.now()) {
  const s = e.step
  if (!s) return true
  if (sells(s) && e.type === 'say') return !!s.offer?.pickup || paid.includes(s.id)
  if (!s.requires) return true
  if (e.grant?.free) return true
  if (e.grant?.trialUntil) return now < e.grant.trialUntil
  if (e.grant?.debit) return (wallet[s.requires] || 0) >= e.grant.debit
  return paid.includes(s.requires)
}

export const businessStats = z
  .object({
    visitors: z.number().int().nonnegative(),
    checkouts: z.number().int().nonnegative(),
    trials: z.number().int().nonnegative(),
    buyers: z.number().int().nonnegative(),
    subscribers: z.number().int().nonnegative(),
  })
  .strict()
export const proposal = z
  .object({
    model: z.enum(['free', 'subscription', 'purchase', 'credits']),
    index: z.number().int().min(0).max(23),
    amount: z.number().int().min(0).max(10000),
    trialDays: z.number().int().min(0).max(365),
    credits: z.number().int().min(0).max(100000),
    free: z.number().int().min(0).max(10000),
    experiment: z.enum(['sample', 'onboarding', 'retention', 'pricing', 'referrals']),
  })
  .strict()
export type Proposal = z.infer<typeof proposal>
export type BusinessStats = z.infer<typeof businessStats>
export function businessInputs(flow: Flow) {
  return flow.steps.map(({ kind, amount, meter, offer, requires }, index) => ({
    index,
    kind,
    amount: sells(flow.steps[index]) ? amount : undefined,
    locked: !!requires,
    meter,
    credits: offer?.credits,
    trialDays: offer?.trialDays,
    pickup: !!offer?.pickup,
  }))
}
export function localProposal(flow: Flow, stats?: BusinessStats): Proposal {
  const available = flow.steps.findIndex(
    (s) => !s.requires && !sells(s) && !['channel', 'moderate'].includes(s.kind),
  )
  const index = Math.max(0, available),
    kind = flow.steps[index]?.kind
  const model =
    available < 0
      ? 'free'
      : kind === 'assistant'
        ? 'credits'
        : kind === 'reply'
          ? 'purchase'
          : ['lead', 'booking', 'support', 'moderate', 'referral', 'deal', 'quiz'].includes(kind)
            ? 'free'
            : 'subscription'
  const experiment =
    stats?.visitors && !stats.checkouts
      ? 'onboarding'
      : stats?.checkouts && !stats.buyers
        ? 'pricing'
        : stats?.buyers
          ? 'retention'
          : 'sample'
  return {
    model,
    index,
    amount: model === 'free' ? 0 : 100,
    trialDays: model === 'subscription' ? 3 : 0,
    credits: model === 'credits' ? 20 : 0,
    free: model === 'credits' ? 2 : 0,
    experiment,
  }
}
