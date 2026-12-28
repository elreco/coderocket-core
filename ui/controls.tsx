import { useRef } from 'react'
import * as Select from '@radix-ui/react-select'
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  CodeXml,
  Cpu,
  CreditCard,
  Database,
  Globe,
  KeyRound,
  Radio,
  Rss,
  Send,
  Users,
  Webhook,
} from 'lucide-react'
import { tFor } from './common'
import { Telegram } from './kit'

const brands: Record<string, string> = {
  github: 'github.svg',
  google: 'google.svg',
  OpenAI: 'openai.svg',
  Claude: 'claude.svg',
  discord: 'discord.svg',
  sheets: 'sheets.png',
  make: 'make.png',
  n8n: 'n8n.svg',
}
const symbols = {
  Local: Cpu,
  webhook: Webhook,
  rest: CodeXml,
  rss: Rss,
  database: Database,
  source: Globe,
  inbound: Radio,
  channel: Send,
  payments: CreditCard,
  gt: ArrowUpRight,
  lt: ArrowDownRight,
  everyone: Users,
  members: KeyRound,
}
export function Brand({ name, size = 18 }: { name: string; size?: number }) {
  if (name === 'support' || name === 'telegram') return <Telegram size={size} />
  const source = Object.hasOwn(brands, name) && brands[name]
  if (source)
    return (
      <img
        src={'/brands/' + source}
        width={size}
        height={size}
        aria-hidden="true"
        alt=""
        className={'brandMark mark-' + name}
      />
    )
  const Icon = symbols[name as keyof typeof symbols]
  return Icon ? <Icon className="brandMark" size={size} strokeWidth={1.85} aria-hidden="true" /> : null
}

type Choice = { value: string; label: string; icon?: string; hint?: string; short?: string }
type PickerProps = {
  label: string
  value: string
  options: Choice[]
  onChange: (value: string) => void
  compact?: boolean
  model?: boolean
  disabled?: boolean
}
export function Picker({
  label,
  value,
  options,
  onChange,
  compact = false,
  model = false,
  disabled = false,
}: PickerProps) {
  const current = options.find((o) => o.value === value)
  // Updating the flow can replace live regions (notably the simulator). Let
  // Radix restore the accessibility tree before committing that change.
  const open = useRef(false),
    selection = useRef<string | undefined>(undefined)
  return (
    <Select.Root
      value={value}
      onOpenChange={(v) => {
        open.current = v
      }}
      onValueChange={(next) => {
        if (open.current) selection.current = next
        else onChange(next) // Closed-trigger typeahead.
      }}
      disabled={disabled}
    >
      <Select.Trigger
        type="button"
        className={'crSelect' + (compact ? ' compact' : '') + (model ? ' providerSelect' : '')}
        aria-label={label}
        data-value={value}
      >
        {current?.icon && <Brand name={current.icon} />}
        <Select.Value placeholder={label}>{current?.short || current?.label}</Select.Value>
        <Select.Icon asChild>
          <ChevronDown size={15} strokeWidth={2} className="selectArrow" aria-hidden="true" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          className={'crList' + (model ? ' providerList' : '')}
          onCloseAutoFocus={() => {
            const next = selection.current
            selection.current = undefined
            if (next !== undefined) onChange(next)
          }}
          position="popper"
          sideOffset={7}
          align="start"
          collisionPadding={14}
          avoidCollisions
          hideWhenDetached
        >
          <Select.Viewport className="crSelectViewport">
            {options.map((o) => (
              <Select.Item key={o.value} value={o.value} textValue={o.label} className="crChoice">
                {o.icon && (
                  <span className="crMark">
                    <Brand name={o.icon} size={19} />
                  </span>
                )}
                <span className="crDetails">
                  <Select.ItemText>{o.label}</Select.ItemText>
                  {o.hint && <span className="crHint">{o.hint}</span>}
                </span>
                <Select.ItemIndicator className="crSelected">
                  <Check size={17} strokeWidth={2.5} aria-hidden="true" />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  )
}

export function ModelPicker({
  providers,
  fr,
  value,
  onChange,
  hero = false,
}: {
  providers: string[]
  fr: boolean
  value: string
  onChange: (p: string) => void
  hero?: boolean
}) {
  const t = tFor(fr)
  return (
    <Picker
      label={hero ? t('Generator', 'Générateur') : t('Provider', 'Fournisseur')}
      value={value}
      onChange={onChange}
      compact
      model
      options={providers.map((p) => ({
        value: p,
        icon: p,
        label: p === 'Local' ? t('Local builder', 'Mode local') : p,
        short: p === 'Local' ? t('Local', 'Local') : p,
        hint:
          p === 'Local'
            ? t('Templates, no API calls', 'Modèles sans appel API')
            : p === 'Claude'
              ? t('AI by Anthropic', 'IA d’Anthropic')
              : t('Generate with GPT', 'Générer avec GPT'),
      }))}
    />
  )
}

export function connectionOptions(keys: readonly string[], fr: boolean): Choice[] {
  const t = tFor(fr)
  const names: Record<string, string> = {
    source: t('Price / stock JSON', 'Prix / stock JSON'),
    channel: t('Private channel', 'Canal privé'),
    support: t('Payment support', 'Assistance paiements'),
    payments: t('Physical payments · BotFather', 'Paiements physiques · BotFather'),
    inbound: t('Incoming webhook', 'Webhook entrant'),
    calendar: 'Google Calendar',
    slack: 'Slack',
    notion: 'Notion',
    airtable: 'Airtable',
    zapier: 'Zapier',
    sheets: 'Google Sheets',
    database: 'PostgREST',
    rss: 'RSS',
    make: 'Make',
    webhook: 'Webhook',
    rest: 'REST API',
    discord: 'Discord',
    n8n: 'n8n',
  }
  return keys.map((k) => ({ value: k, label: names[k] || k, icon: k }))
}
