import { createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { ensure, hash } from './base'
import { creditTotal, type Flow, type Signal, type Effect, type Memory, type Entry } from '../engine'

const request = z
  .object({
    data: z.string().min(1).max(8192),
    id: z.uuid(),
    text: z.string().trim().min(1).max(2000),
    callback: z
      .string()
      .regex(/^cr:[a-f0-9-]{12}:\d{1,2}$/)
      .optional(),
  })
  .strict()
export function authenticateMini(raw: unknown, token: string, now = Date.now()) {
  const { data, id, text, callback } = request.parse(raw)
  const params = new URLSearchParams(data)
  const signed = params.get('hash') || ''
  ensure(
    token && /^[a-f0-9]{64}$/.test(signed) && new Set(params.keys()).size === params.size,
    'auth',
    401,
  )
  params.delete('hash')
  const entries = [...params]
  ensure(
    entries.every(([k, v]) => /^[a-zA-Z0-9_]+$/.test(k) && !/[\r\n]/.test(v)),
    'auth',
    401,
  )
  const dataCheckString = entries
    .map(([key, v]) => key + '=' + v)
    .sort()
    .join('\n')
  const key = createHmac('sha256', 'WebAppData').update(token).digest()
  const mac = createHmac('sha256', key).update(dataCheckString).digest()
  ensure(timingSafeEqual(mac, Buffer.from(signed, 'hex')), 'auth', 401)
  const age = now - Number(params.get('auth_date')) * 1000
  ensure(age >= -30000 && age < 900000, 'expired', 401)
  const user = z
    .object({ id: z.number().int().positive(), is_bot: z.literal(false).optional() })
    .parse(JSON.parse(params.get('user') || 'null'))
  const chat = String(user.id)
  const event: Signal = { type: 'message', text, callback }
  return { chat, ticket: 'mini:' + hash(chat + ':' + id), event }
}
export function miniResult(
  flow: Flow,
  effects: Effect[],
  memory: Memory,
  entries: Entry[],
  paid: string[],
  wallet: Record<string, number>,
) {
  const fr = flow.locale === 'fr',
    mini = flow.mini!
  const messages = effects.map((e) =>
    e.type === 'say'
      ? e.text
      : fr
        ? 'Continuez dans votre conversation Telegram.'
        : 'Continue in the Telegram chat.',
  )
  const buttons = effects.find((e) => e.type === 'say' && e.buttons?.length)?.buttons ?? []
  const member = flow.steps
    .filter((s) => paid.includes(s.id) && s.kind === 'member')
    .map((s) => s.button || s.key)
  return {
    mini,
    name: flow.name,
    fr,
    messages,
    buttons,
    credits: flow.steps.some((s) => s.offer?.credits) ? creditTotal(wallet, memory) : null,
    member,
    orders: flow.steps.some((s) => s.store)
      ? entries.filter((e) => e.kind === 'order' && e.status !== 'cancelled').length
      : null,
    bookings: flow.steps.some((s) => s.calendar)
      ? entries.filter((e) => e.kind === 'booking' && e.status !== 'cancelled' && e.at! > Date.now())
          .length
      : null,
    recent: entries.slice(0, 5).map((e) => ({ label: e.summary, status: e.status })),
  }
}
export function miniHeaders(nonce: string) {
  return {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Security-Policy':
      "default-src 'none'; script-src 'nonce-" +
      nonce +
      "'; style-src 'unsafe-inline'; frame-ancestors https://web.telegram.org https://*.telegram.org; base-uri 'none'; form-action 'none'; connect-src 'self'",
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex,nofollow',
  }
}
// No visitor data, site cookies, third-party scripts or tenant-supplied markup in this document.
export function miniPage(nonce: string) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Telegram Mini App</title>
<style>
*{box-sizing:border-box}body{--paper:white;--ink:#152639;--tint:#e7f2fc;--accent:#106ba5;background:var(--tint);color:var(--ink);font:16px/1.48 system-ui;margin:0;padding:16px 14px max(16px,env(safe-area-inset-bottom));overflow-wrap:anywhere}
@media(prefers-color-scheme:dark){body{--paper:#1b2e43;--ink:#f3f9ff;--tint:#101e2e}}
main{max-width:570px;margin:auto}header,form,.metrics{display:flex;align-items:center;gap:8px}header{justify-content:space-between}h1{font-size:23px;letter-spacing:-.6px}section,aside{background:var(--paper);padding:18px;border-radius:20px;margin-top:12px}section{border-top:5px solid var(--accent)}
p{white-space:pre-line;margin:0 0 16px}.metrics{flex-wrap:wrap;font-size:13px}.metrics span{padding:7px 10px;background:var(--paper);border-radius:11px}
nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(140px,100%),1fr));gap:8px}
input,button{background:var(--paper);color:inherit;font:inherit;min-height:48px;min-width:0;border:1px solid var(--accent);border-radius:13px;padding:8px 11px}button{font-weight:620;cursor:pointer}button:active{transform:scale(.97)}nav button:first-child,form button{background:var(--accent);color:var(--on,#fff)}button:disabled{opacity:.63}form{margin-top:12px}input{flex:1}summary{cursor:pointer;font-weight:650}article{padding:12px 0;white-space:pre-line;border-bottom:1px solid var(--tint)}[hidden]{display:none}
header button,form button{flex:none;white-space:nowrap}h1{line-height:1.18;text-wrap:balance;min-width:0}button:focus-visible,input:focus-visible,summary:focus-visible{outline:2px solid currentColor;outline-offset:3px}
input::placeholder{color:inherit;opacity:.76}button:hover{box-shadow:0 2px 6px #0001}aside summary{cursor:pointer}aside article:last-child{padding-bottom:0;border-bottom:0}
</style><main><header><h1>Telegram</h1><button id="home">Home</button></header><div class="metrics"></div>
<section><div role="status" id="messages">…</div><nav></nav><form hidden><input aria-label="Message" maxlength="2000" placeholder="Message" required><button>Send</button></form></section>
<aside hidden><details><summary></summary><div id="recent"></div></details></aside></main>
<script nonce="${nonce}">
const $=s=>document.querySelector(s), form=$('form'), field=$('input'), menu=$('nav'), messages=$('#messages'), data=new URLSearchParams(location.hash.slice(1)).get('tgWebAppData')
const add=(el,type,value)=>{const a=document.createElement(type);a.textContent=value;el.append(a);return a}
let busy=false,fr=navigator.language.startsWith('fr')
function tell(eventType){
 const msg=JSON.stringify({eventType,eventData:{}})
 if(window.TelegramWebviewProxy)window.TelegramWebviewProxy.postEvent(eventType,'{}')
 else if(window.parent!==window)window.parent.postMessage(msg,'https://web.telegram.org')
}
tell('web_app_ready');tell('web_app_expand')
async function run(text,callback){
 if(busy||!text.trim())return
 busy=true;field.disabled=true
 document.querySelectorAll('button').forEach(b=>b.disabled=true)
 try{
 const r=await fetch(location.pathname,{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({data,text,callback,id:crypto.randomUUID()}),signal:AbortSignal.timeout(14000)})
 if(!r.ok)throw Error(String(r.status))
 const v=await r.json();fr=v.fr
 document.documentElement.lang=fr?'fr':'en'
 const t=(a,b)=>fr?b:a
 document.title=$('h1').textContent=v.mini.title||v.name
 $('#home').textContent=t('Home','Accueil')
 const color=v.mini.accent
 document.body.style.setProperty('--accent',color)
 const rgb=color.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
 document.body.style.setProperty('--on',rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722>.179?'#000':'#fff')
 const stats=$('.metrics');stats.replaceChildren()
 if(v.mini.dashboard){
 if(v.credits!==null)add(stats,'span',t('Credits','Crédits')+' · '+v.credits)
 if(v.orders!==null)add(stats,'span',t('Orders','Commandes')+' · '+v.orders)
 if(v.bookings!==null)add(stats,'span',t('Upcoming bookings','Rendez-vous à venir')+' · '+v.bookings)
 v.member.forEach(x=>add(stats,'span',x))
 }
 messages.replaceChildren()
 v.messages.forEach(value=>add(messages,'p',value))
 if(!v.messages.length)add(messages,'p',t('Choose Home to see your options.','Ouvrez Accueil pour voir les choix.'))
 menu.replaceChildren()
 v.buttons.forEach(b=>{add(menu,'button',b.text).onclick=()=>run(b.text,b.callback_data)})
 form.hidden=false;field.value=''
 $('form button').textContent=t('Send','Envoyer')
 $('aside').hidden=!v.mini.dashboard||!v.recent.length
 $('summary').textContent=t('Recent requests','Demandes récentes')
 const recent=$('#recent');recent.replaceChildren()
 v.recent.forEach(e=>add(recent,'article',e.label+' · '+({new:t('Received','Reçu'),accepted:t('Accepted','Accepté'),cancelled:t('Cancelled','Annulé'),done:t('Completed','Terminé')})[e.status]))
 }catch(e){messages.textContent=!data||e.message==='401'?(fr?'Rouvrez cette application dans Telegram.':'Reopen this app from Telegram.'):(fr?'Vérifiez votre historique avant de réessayer.':'Check your history before retrying.');menu.replaceChildren()}
 finally{busy=false;field.disabled=false;document.querySelectorAll('button').forEach(b=>b.disabled=false)}
}
$('#home').onclick=()=>run('/start')
form.onsubmit=e=>{e.preventDefault();run(field.value)}
run('/start')
</script></html>`
}
