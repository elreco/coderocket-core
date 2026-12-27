import {
  Bitcoin,
  Headphones,
  BrainCircuit,
  Trophy,
  ShoppingBag,
  Tags,
  Box,
  Crown,
  ShieldCheck,
  Lightbulb,
  UsersRound,
  Rss,
  Newspaper,
  CalendarClock,
  CalendarDays,
  Contact,
  MessageCircle,
  Webhook,
  Send,
  CodeXml,
  type LucideIcon,
} from 'lucide-react'
import type { Kind } from '../engine'
export const icons: Record<Kind, LucideIcon> = {
  crypto: Bitcoin,
  member: Crown,
  channel: UsersRound,
  assistant: BrainCircuit,
  support: Headphones,
  price: Tags,
  stock: Box,
  deal: Tags,
  moderate: ShieldCheck,
  quiz: Lightbulb,
  contest: Trophy,
  referral: UsersRound,
  rss: Rss,
  summary: Newspaper,
  schedule: CalendarClock,
  shop: ShoppingBag,
  booking: CalendarDays,
  lead: Contact,
  reply: MessageCircle,
  hook: Webhook,
  forward: Send,
  script: CodeXml,
}
export function Art({ k }: { k: Kind }) {
  const Icon = icons[k]
  return (
    <span className={'art ' + k}>
      <Icon size={28} strokeWidth={2} />
    </span>
  )
}
export const tFor = (fr: boolean) => (en: string, f: string) => (fr ? f : en)
export async function api(action: string, params: any = {}) {
  const res = await fetch('/api/app', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...params }),
  })
  const v = await res.json()
  if (!res.ok) throw Error(v.error)
  return v
}
