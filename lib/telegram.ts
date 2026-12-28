import { ensure, hash } from './base'
import { currency, priceLine, quote, sells, type Flow, type Step, type Wallet } from '../engine'
export const updates = ['message', 'pre_checkout_query', 'subscription', 'callback_query']
export async function tg(token: string, method: string, args: object = {}) {
  ensure(/^\d+:[\w-]{25,}$/.test(token), 'token')
  const r = await fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'POST',
    redirect: 'error',
    headers: args instanceof FormData ? undefined : { 'content-type': 'application/json' },
    body: args instanceof FormData ? args : JSON.stringify(args),
    signal: AbortSignal.timeout(6000),
  })
  const data = await r.json()
  ensure(r.ok && data.ok, 'telegram', 502)
  return data.result
}

// Plain reply buttons send normal messages. Typed replies follow the same validation.
export function questionKeyboard(choices?: string[]) {
  if (!choices) return {}
  if (!choices.length || choices.some((v) => v.length > 64))
    return { reply_markup: { remove_keyboard: true } }
  const keyboard: { text: string }[][] = []
  const columns = choices.some((v) => v.length > 17) ? 1 : 2
  for (let i = 0; i < choices.length; i += columns)
    keyboard.push(choices.slice(i, i + columns).map((text) => ({ text })))
  return { reply_markup: { keyboard, resize_keyboard: true, one_time_keyboard: true } }
}
export async function decodeTap(q: any, token: string) {
  if (
    !q ||
    !q.id ||
    q.message?.chat?.type !== 'private' ||
    !q.from?.id ||
    q.from.id !== q.message.chat.id ||
    q.from.is_bot ||
    !/^cr:[a-f0-9-]{12}:\d{1,2}$/.test(q.data)
  )
    return
  await tg(token, 'answerCallbackQuery', { callback_query_id: q.id }).catch(() => {})
  return {
    from: q.from,
    chat: q.message.chat,
    message_id: q.message.message_id,
    text: q.data,
    callback: q.data,
  }
}
export async function deliverReply(
  token: string,
  chat: string,
  text: string,
  e: import('../engine').Effect,
) {
  const files = e.media ?? e.step?.media
  if (files?.length) {
    try {
      if (files.length === 1) {
        const { type, url } = files[0]
        await tg(token, { photo: 'sendPhoto', document: 'sendDocument', video: 'sendVideo' }[type], {
          chat_id: chat,
          [type]: url,
        })
      } else
        await tg(token, 'sendMediaGroup', {
          chat_id: chat,
          media: files.map((f) => ({ type: f.type, media: f.url })),
        })
    } catch {
      text += '\n' + files.map((v) => v.url).join('\n')
    }
  }
  if (!e.buttons?.length && !e.mini)
    return tg(token, 'sendMessage', {
      chat_id: chat,
      text: text.slice(0, 4096),
      ...questionKeyboard(e.choices),
    })
  const inline_keyboard: object[][] = []
  if (e.mini) inline_keyboard.push([{ text: e.mini.text, web_app: { url: e.mini.url } }])
  for (let i = 0; e.buttons && i < e.buttons.length;) {
    const n = e.buttons[i].text.length <= 17 && e.buttons[i + 1]?.text.length <= 17 ? 2 : 1
    inline_keyboard.push(e.buttons.slice(i, i + n))
    i += n
  }
  return tg(token, 'sendMessage', {
    chat_id: chat,
    text: text.slice(0, 4096),
    reply_markup: { inline_keyboard },
  })
}
export function invoicePayload(s: Step, user: string, code?: string) {
  const prefix = s.id + ':' + user
  const tag = hash(
    JSON.stringify([
      s.kind,
      s.amount,
      s.offer?.credits,
      s.offer?.pickup?.item,
      s.offer?.terms,
      s.text,
      currency(s),
      s.offer?.commission,
      code,
      quote(s, code),
    ]),
  ).slice(0, 20)
  return [prefix, code || '', tag].join(':')
}
export function product(flow: Flow, p: any, user: string): Step | undefined {
  const code = String(p.invoice_payload).split(':')[2] || undefined
  if (!/^[1-9]\d{0,16}$/.test(user)) return
  return flow?.steps.find(
    (s) =>
      sells(s) &&
      p.currency === currency(s) &&
      p.total_amount > 0 &&
      p.total_amount === quote(s, code) &&
      (p.invoice_payload === invoicePayload(s, user, code) ||
        (!s.offer && p.invoice_payload === s.id + ':' + user)),
  )
}
export function repeatable(s: Step) {
  return Boolean(s.offer?.credits || s.offer?.pickup)
}
export function rights(rows: Record<string, unknown>[]) {
  const paid: string[] = [],
    wallet: Wallet = {}
  for (const row of rows) {
    const id = String(row.step)
    if (row.currency && row.currency !== 'XTR') continue
    if (!paid.includes(id)) paid.push(id)
    if (Number(row.units) > 0) wallet[id] = (wallet[id] || 0) + Number(row.units)
  }
  return { paid, wallet }
}
export function paymentRecord(s: Step, p: any, sponsor?: string) {
  const code = String(p.invoice_payload).split(':')[2] || null
  const partner = sponsor && s.offer?.commission ? sponsor : null
  return {
    currency: currency(s),
    amount: p.total_amount as number,
    units: s.offer?.credits || 0,
    promo: code,
    partner,
    commission: partner ? Math.floor((p.total_amount * s.offer!.commission!) / 100) : 0,
    reference: s.offer?.pickup ? String(p.provider_payment_charge_id || '').slice(0, 220) : null,
  }
}
export async function invoice(
  token: string,
  chat: string,
  s: Step,
  flow: Flow,
  code?: string,
  provider?: string,
) {
  const fr = flow.locale === 'fr',
    amount = quote(s, code),
    pickup = s.offer?.pickup
  ensure(amount > 0 && (!pickup || provider), 'connector')
  // Telegram shows the title, not the description, on its final Stars dialog.
  const credits = s.offer?.credits
  const title =
    pickup?.item ||
    (credits
      ? credits + (fr ? ' crédit' : ' credit') + (credits === 1 ? '' : 's')
      : flow.name.slice(0, 32))
  const detail = priceLine({ ...s, amount }, fr)
  const url = await tg(token, 'createInvoiceLink', {
    title,
    description: detail.slice(0, 255),
    payload: invoicePayload(s, chat, code),
    currency: currency(s),
    provider_token: pickup ? provider : '',
    prices: [{ label: title, amount }],
    ...(s.kind === 'member' ? { subscription_period: 2592000 } : {}),
  })
  const note = fr
    ? 'Avant de payer, vérifiez les conditions. Assistance du vendeur via /paysupport.'
    : 'Review the terms before paying. Merchant support via /paysupport.'
  await tg(token, 'sendMessage', {
    chat_id: chat,
    text: [title, detail, code && '−' + s.offer?.promo?.percent + '%', s.offer?.terms, note, '/terms']
      .filter(Boolean)
      .join('\n'),
    reply_markup: { inline_keyboard: [[{ text: detail.slice(0, 60), url }]] },
  })
}
