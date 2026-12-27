import { ensure } from './base'
import type { Flow, Step } from '../engine'
export const updates = ['message', 'pre_checkout_query', 'subscription']
export async function tg(token: string, method: string, args: object = {}) {
  ensure(/^\d+:[\w-]{25,}$/.test(token), 'token')
  const r = await fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'POST',
    redirect: 'error',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(6000),
  })
  const data = await r.json()
  ensure(r.ok && data.ok, 'telegram', 502)
  return data.result
}
export const product = (flow: Flow, p: any, user: string): Step | undefined =>
  flow.steps.find(
    (s) =>
      ['member', 'shop'].includes(s.kind) &&
      p.invoice_payload === s.id + ':' + user &&
      p.currency === 'XTR' &&
      p.total_amount === s.amount,
  )
export async function invoice(token: string, chat: string, s: Step, flow: Flow) {
  const title = flow.name.slice(0, 32)
  const url = await tg(token, 'createInvoiceLink', {
    title,
    description: title + ' · ' + s.key,
    payload: s.id + ':' + chat,
    currency: 'XTR',
    provider_token: '',
    prices: [{ label: title, amount: s.amount }],
    ...(s.kind === 'member' ? { subscription_period: 2592000 } : {}),
  })
  await tg(token, 'sendMessage', {
    chat_id: chat,
    text:
      s.kind === 'member'
        ? title +
          (flow.locale === 'fr'
            ? ' · Abonnement renouvelé tous les 30 jours'
            : ' · Subscription renews every 30 days')
        : title,
    reply_markup: { inline_keyboard: [[{ text: s.amount + ' ⭐', url }]] },
  })
}
