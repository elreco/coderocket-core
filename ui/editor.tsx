import { MiniDesigner } from './mini'
import { ChatBubble, ChatComposer, ChatKeys, ChatPaper, avatarLetters, localTime } from './telegram-chat'
import { Automations } from './customers'
import { BlockLibrary, EditIssue, ruleSummary, useEditHistory, newStep } from './guidance'
import { Options } from './experience'
import {
  depositStep,
  menu,
  screen,
  localLedger,
  sampleCalendar,
  type Entry,
  type Effect,
} from '../engine'
import { QuestionEditor } from './questions'
import { MessageCircle, Play, MessagesSquare } from 'lucide-react'
import { Monetization, lockStep } from './business'
import type { SalesProps } from './sales'
import { containsCredential } from '../lib/credentials'
import { Picker, ModelPicker, connectionOptions } from './controls'
import { useState, useRef, useEffect, useLayoutEffect } from 'react'
import { DndContext, closestCenter, useSensor, useSensors, PointerSensor } from '@dnd-kit/core'
import { useSortable, SortableContext, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Trash2, ArrowRight, Plus, ChevronDown, RotateCcw } from 'lucide-react'
import {
  canRestrict,
  canUnlock,
  receipt,
  sells,
  type Wallet,
  formKinds,
  maxSteps,
  parseQuestion,
  label,
  connectors,
  run,
  localBuild,
  type Step,
  type Flow,
  type Signal,
  type Memory,
  span,
  scenario,
} from '../engine'
import { Art, tFor, api } from './common'
import { Button, Field, IconButton, Tabs } from './kit'
type EditProps = {
  flow: Flow
  change: (f: Flow) => void
  fr: boolean
  previewOnly?: boolean
  viewKey?: string
  sales?: SalesProps
  /** Omit to use the server's default without a provider picker. */
  providers?: string[]
  attempt: (fn: () => Promise<any>) => void
}
function Period({
  value,
  label,
  fr,
  change,
}: {
  value: number
  label: string
  fr: boolean
  change: (minutes: number) => void
}) {
  const t = tFor(fr)
  const [unit, setUnit] = useState(
    value > 0 && value % 1440 === 0 ? 1440 : value > 0 && value % 60 === 0 ? 60 : 1,
  )
  const unitTitle = t('Unit', 'Unité') + ' · ' + label
  return (
    <div className="row fields">
      <Field title={label}>
        <input
          type="number"
          step={1}
          min={0}
          max={Math.floor(5256000 / unit)}
          value={value / unit}
          onChange={(e) => change(Number(e.target.value) * unit)}
        />
      </Field>
      <Field title={t('Unit', 'Unité')}>
        <Picker
          label={unitTitle}
          value={String(unit)}
          options={[
            { value: '1', label: 'Minutes' },
            { value: '60', label: t('Hours', 'Heures') },
            { value: '1440', label: t('Days', 'Jours') },
          ]}
          onChange={(u) => {
            change((value / unit) * Number(u))
            setUnit(Number(u))
          }}
        />
      </Field>
    </div>
  )
}
function Rule({
  s,
  memberships,
  inUse,
  fr,
  update,
  remove,
  expanded,
  toggle,
  move,
}: {
  s: Step
  memberships: Step[]
  inUse: boolean
  fr: boolean
  update: (s: Step) => void
  remove?: () => void
  expanded: boolean
  toggle: () => void
  move: (by: number) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: s.id,
  })
  const t = tFor(fr),
    price = ['price', 'stock', 'crypto'].includes(s.kind),
    paid = ['member', 'channel', 'shop'].includes(s.kind)
  const copy = useRef<HTMLTextAreaElement>(null)
  function insert(value: string) {
    const field = copy.current
    if (!field) return
    const a = field.selectionStart,
      b = field.selectionEnd
    const text = field.value.slice(0, a) + value + field.value.slice(b)
    if (text.length > 2000) return
    update({ ...s, text })
    field.focus()
    requestAnimationFrame(() => field.setSelectionRange(a + value.length, a + value.length))
  }
  const keyLabel = price
    ? t('Symbol or item key', 'Symbole ou référence')
    : s.kind === 'schedule'
      ? t('Time (UTC)', 'Heure (UTC)')
      : s.kind === 'quiz'
        ? t('Correct answer', 'Bonne réponse')
        : s.kind === 'moderate'
          ? t('Blocked phrase', 'Expression interdite')
          : ['rss', 'summary', 'hook'].includes(s.kind)
            ? t('Event key', 'Clé événement')
            : t('Command', 'Commande')
  return (
    <div
      className={'surface rule' + (isDragging ? ' dragging' : '')}
      id={'block-' + s.id}
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <div className="row">
        <button
          className="grip icon"
          {...attributes}
          {...listeners}
          aria-label={t('Move block', 'Déplacer le bloc')}
          aria-keyshortcuts="ArrowUp ArrowDown"
          title={t('Drag or use ↑ and ↓', 'Glisser ou utiliser ↑ et ↓')}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault()
              move(e.key === 'ArrowUp' ? -1 : 1)
            }
          }}
        >
          <GripVertical />
        </button>
        <button className="row grow ruleTitle" onClick={toggle} aria-expanded={expanded}>
          <Art k={s.kind} />
          <span className="crRuleLabel">
            <b>{label(s.kind, fr ? 'fr' : 'en')}</b>
            <small>{ruleSummary(s, fr)}</small>
          </span>
          {s.requires && <span className="pill">{t('Premium', 'Premium')}</span>}
          <ChevronDown size={16} />
        </button>
        {remove && (
          <IconButton label={t('Remove', 'Retirer')} onClick={remove}>
            <Trash2 />
          </IconButton>
        )}
      </div>
      {expanded && (
        <div className="stack ruleBody">
          <div className={price ? 'row fields priceFields' : 'row fields'}>
            {s.kind !== 'assistant' && (
              <Field title={keyLabel}>
                <input
                  data-part="key"
                  required
                  value={s.key}
                  maxLength={120}
                  type={s.kind === 'schedule' ? 'time' : 'text'}
                  onChange={(e) => update({ ...s, key: e.target.value })}
                />
              </Field>
            )}
            {price && (
              <Field title={t('Monitor', 'Suivi')}>
                <Picker
                  label={t('Monitor', 'Suivi')}
                  value={s.tracking ? 'time' : 'level'}
                  options={[
                    { value: 'level', label: t('Threshold alert', 'Alerte au seuil') },
                    { value: 'time', label: t('Over time', 'Dans le temps') },
                  ]}
                  onChange={(v) => {
                    const next = { ...s }
                    if (v === 'time') next.tracking = { durationMinutes: 0, everyMinutes: 60 }
                    else delete next.tracking
                    update(next)
                  }}
                />
              </Field>
            )}
            {price && !s.tracking && (
              <Field title={t('Direction', 'Sens')}>
                <Picker
                  label={t('Direction', 'Sens')}
                  value={s.below ? 'lt' : 'gt'}
                  onChange={(v) => update({ ...s, below: v === 'lt' })}
                  options={[
                    { value: 'gt', label: t('Above', 'Au-dessus'), icon: 'gt' },
                    { value: 'lt', label: t('Below', 'En dessous'), icon: 'lt' },
                  ]}
                />
              </Field>
            )}
            {(paid || (price && !s.tracking)) && (
              <Field
                title={
                  s.offer?.pickup
                    ? s.offer.pickup.currency + t(' · minor units', ' · centimes')
                    : paid
                      ? 'Telegram Stars'
                      : t('Threshold', 'Seuil')
                }
              >
                <input
                  type="number"
                  step={paid ? 1 : 'any'}
                  min={paid ? 1 : 0}
                  data-part="amount"
                  required
                  value={s.amount}
                  onChange={(e) => update({ ...s, amount: Number(e.target.value) })}
                />
              </Field>
            )}
            {s.kind === 'forward' && (
              <Field title={t('Connection', 'Connexion')}>
                <Picker
                  label={t('Connection', 'Connexion')}
                  value={s.connector}
                  options={connectionOptions(connectors, fr)}
                  onChange={(v) => update({ ...s, connector: v as Step['connector'] })}
                />
              </Field>
            )}
          </div>
          {s.tracking && (
            <>
              <Period
                value={s.tracking.durationMinutes}
                label={t('Duration', 'Durée')}
                fr={fr}
                change={(durationMinutes) =>
                  update({ ...s, tracking: { ...s.tracking!, durationMinutes } })
                }
              />
              <Period
                value={s.tracking.everyMinutes}
                label={t('Report every', 'Bilan toutes les')}
                fr={fr}
                change={(everyMinutes) => update({ ...s, tracking: { ...s.tracking!, everyMinutes } })}
              />
              <small>
                {t(
                  'Set duration to 0 for ongoing updates, or interval to 0 for a final report only. Reports use the next available sample after each interval.',
                  'Durée à 0 pour un suivi continu ou intervalle à 0 pour un bilan final seul. Chaque bilan utilise le premier relevé disponible après l’échéance.',
                )}
              </small>
              {!s.tracking.durationMinutes && !s.tracking.everyMinutes && (
                <small role="alert">
                  {t('Enter a duration or an interval.', 'Indiquez une durée ou un intervalle.')}
                </small>
              )}
            </>
          )}
          {!s.offer?.pickup && !s.offer?.credits && (
            <Field
              title={
                s.kind === 'script'
                  ? 'JavaScript · text'
                  : s.kind === 'assistant' || s.kind === 'summary'
                    ? t('Instructions', 'Consignes')
                    : s.kind === 'quiz'
                      ? t('Question', 'Question')
                      : t('Message', 'Message')
              }
            >
              <textarea
                maxLength={2000}
                data-part="text"
                ref={copy}
                required
                value={s.text}
                rows={2}
                onChange={(e) => update({ ...s, text: e.target.value })}
              />
            </Field>
          )}
          <Options s={s} fr={fr} update={update} />
          {!s.calendar && !s.store && formKinds.includes(s.kind) && (
            <div className="stack">
              <QuestionEditor step={s} update={update} fr={fr} />
              {(s.questions?.length || 0) < (s.kind === 'booking' ? 1 : 8) && (
                <Button
                  onClick={() =>
                    update({
                      ...s,
                      questions: [...(s.questions || []), t('Your answer?', 'Votre réponse ?')],
                    })
                  }
                >
                  <Plus />
                  {t('Add a question', 'Ajouter une question')}
                </Button>
              )}
            </div>
          )}
          {!s.calendar && !s.store && canRestrict(s.kind) && memberships.length > 0 && (
            <Field title={t('Who can use this block?', 'Qui a accès à ce bloc ?')}>
              <Picker
                label={t('Who can use this block?', 'Qui a accès à ce bloc ?')}
                value={s.requires || 'everyone'}
                onChange={(v) => {
                  update(lockStep(s, v === 'everyone' ? undefined : v))
                }}
                options={[
                  { value: 'everyone', label: t('Everyone', 'Tout le monde'), icon: 'everyone' },
                  ...memberships.map((m) => ({
                    value: m.id,
                    label:
                      (m.kind === 'member'
                        ? t('Members only', 'Membres uniquement')
                        : t('Purchase', 'Achat')) +
                      ' · ' +
                      m.key +
                      ' · ' +
                      m.amount +
                      ' Stars',
                    icon: 'members',
                  })),
                ]}
              />
            </Field>
          )}
          {inUse && (
            <small>
              {t(
                'Other blocks require this membership. Change their access before removing it.',
                'D’autres blocs exigent cet abonnement. Modifiez leur accès avant de le retirer.',
              )}
            </small>
          )}
          {price && (
            <div className="crChips">
              <small>{t('Insert in message', 'Insérer dans le message')}</small>
              <button type="button" onClick={() => insert('{key}')}>
                + {t('Item', 'Référence')}
              </button>
              <button type="button" onClick={() => insert('{value}')}>
                + {t('Value', 'Valeur')}
              </button>
            </div>
          )}
          {s.kind === 'channel' && (
            <small>
              {t(
                'Connect a private channel in Settings. Telegram manages billing and membership.',
                'Connectez un canal privé dans Réglages. Telegram gère le paiement et les membres.',
              )}
            </small>
          )}
          {paid && s.kind !== 'channel' && !s.offer?.pickup && (
            <small>
              {t(
                'Only sent after confirmed payment.',
                'Envoyé après confirmation de paiement uniquement.',
              )}
            </small>
          )}
        </div>
      )}
    </div>
  )
}
export function Builder({
  flow,
  change: write,
  fr,
  providers,
  attempt,
  previewOnly,
  sales,
  viewKey,
}: EditProps) {
  const t = tFor(fr)
  const { change, controls } = useEditHistory(flow, write, fr, !previewOnly)
  const [view, select] = useState(() => {
      try {
        const v = viewKey && sessionStorage.getItem('cr.view.' + viewKey)
        if (v === 'business' || v === 'chat') return v as string
      } catch {}
      return 'flow'
    }),
    [open, setOpen] = useState(flow.steps[0]?.id),
    [thinking, think] = useState(false),
    [instruction, setInstruction] = useState(''),
    [thread, setThread] = useState<string[]>([]),
    [model, setModel] = useState(providers?.[0])
  const editor = useRef<HTMLDivElement>(null)
  const latest = useRef(flow)
  useLayoutEffect(() => {
    latest.current = flow
  }, [flow])
  function setView(v: string) {
    select(v)
    try {
      if (viewKey) sessionStorage.setItem('cr.view.' + viewKey, v)
    } catch {}
  }
  function focusBlock(s?: Step, key = '') {
    setOpen(s?.id ?? '')
    requestAnimationFrame(() => {
      const box = s ? document.getElementById('block-' + s.id) : editor.current
      const part = ['symbol', 'time'].includes(key) ? 'key' : key
      const target =
        box?.querySelector<HTMLElement>('[data-part="' + part + '"]') ??
        box?.querySelector<HTMLElement>('.ruleTitle, [data-part=name]')
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'center' })
    })
  }
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  function chat() {
    if (!instruction.trim() || thinking) return
    attempt(async () => {
      think(true)
      try {
        if (containsCredential([instruction, flow])) throw new Error('credential')
        const updated =
          model === 'Local'
            ? localBuild(instruction, flow.locale, flow)
            : await api('generate', { flow, prompt: instruction, locale: flow.locale, provider: model })
        if (latest.current !== flow) {
          setThread([
            ...thread,
            instruction,
            t(
              'Your draft changed while I was working. Review it and try again.',
              'Le brouillon a changé entre-temps. Vérifiez-le puis réessayez.',
            ),
          ])
          return
        }
        if (JSON.stringify(flow) === JSON.stringify(updated)) {
          setThread([
            ...thread,
            instruction,
            t(
              'No change detected. Try “above 80000” or “add quiz”.',
              'Aucune modification. Essayez « au-dessus de 80000 » ou « ajoute quiz ».',
            ),
          ])
          return
        }
        change(updated)
        setOpen(updated.steps[0]?.id)
        setThread([
          ...thread,
          instruction,
          updated.name +
            ' · ' +
            updated.steps
              .map(
                (s: Step) =>
                  label(s.kind, flow.locale) +
                  ' ' +
                  s.key +
                  (['crypto', 'price', 'stock'].includes(s.kind)
                    ? (s.below ? ' < ' : ' > ') + s.amount
                    : ''),
              )
              .join(', '),
        ])
        setInstruction('')
      } finally {
        think(false)
      }
    })
  }
  return (
    <div className="stack builder" ref={editor}>
      <div className="crModes">
        <Tabs
          name={t('Editing mode', 'Mode d’édition')}
          selected={view}
          onSelect={setView}
          items={[
            ['flow', t('Visual editor', 'Éditeur visuel')],
            ['chat', t('Chat', 'Conversation')],
            ['business', t('Monetize', 'Revenus')],
          ]}
        />
        {controls}
      </div>
      <EditIssue
        flow={flow}
        fr={fr}
        fix={(step, business, key) => {
          setView(business ? 'business' : 'flow')
          if (!business) focusBlock(step, key)
          else requestAnimationFrame(() => editor.current?.scrollIntoView({ block: 'start' }))
        }}
      />
      {view === 'flow' ? (
        <>
          <div className="surface stack crIntroBlock">
            <div className="crBlockCap">
              <span>
                <MessageCircle size={18} />
              </span>
              <div>
                <b>{t('First impression', 'Premier contact')}</b>
                <small>
                  {t(
                    'What people see when they press Start.',
                    'Ce que les visiteurs voient en appuyant sur Démarrer.',
                  )}
                </small>
              </div>
            </div>
            <Field title={t('Bot name', 'Nom du bot')}>
              <input
                data-part="name"
                required
                value={flow.name}
                maxLength={60}
                onChange={(e) => change({ ...flow, name: e.target.value })}
              />
            </Field>
            <Field title={t('Welcome · /start', 'Accueil · /start')}>
              <textarea
                maxLength={1200}
                rows={2}
                data-part="welcome"
                required
                value={flow.welcome}
                onChange={(e) => change({ ...flow, welcome: e.target.value })}
              />
            </Field>
            <div className="crOptionsRow">
              <button
                type="button"
                className="btn quiet small"
                aria-pressed={!!flow.guided}
                onClick={() => change({ ...flow, guided: !flow.guided })}
              >
                {flow.guided
                  ? t('Guided menus on', 'Menus guidés activés')
                  : t('Enable guided menus', 'Activer les menus guidés')}
              </button>
            </div>
            <MiniDesigner flow={flow} change={change} fr={fr} />
            <Automations flow={flow} change={change} fr={fr} />
            {flow.sample && (
              <div className="crConfig stack">
                <b>{t('Sample data', 'Données d’exemple')}</b>
                <small>
                  {flow.steps.some((s) => s.store)
                    ? t(
                        'Which products, currency and prices do you use? Check stock, delivery fees and the sample promo code below.',
                        'Quels articles, devise et prix proposez-vous ? Vérifiez le stock, les frais et le code promo ci-dessous.',
                      )
                    : flow.steps.some((s) => s.calendar)
                      ? t(
                          'Which services and staff are available? Confirm opening hours, days off and the time zone below.',
                          'Quelles prestations et quels intervenants ? Vérifiez les horaires, fermetures et le fuseau ci-dessous.',
                        )
                      : t(
                          'Replace the sample content with your own.',
                          'Remplacez les exemples par vos contenus.',
                        )}
                </small>
                <Button onClick={() => change({ ...flow, sample: undefined })}>
                  {t('I’ve checked the details', 'J’ai vérifié ces informations')}
                </Button>
              </div>
            )}
          </div>
          <DndContext
            id="blocks"
            // Keep drag announcements outside the subtree hidden by a modal select.
            accessibility={{ container: typeof document === 'undefined' ? undefined : document.body }}
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={({ active, over }) => {
              if (over && active.id !== over.id) {
                const i = flow.steps.findIndex((s) => s.id === active.id),
                  j = flow.steps.findIndex((s) => s.id === over.id)
                change({ ...flow, steps: arrayMove(flow.steps, i, j) })
              }
            }}
          >
            <SortableContext items={flow.steps} strategy={verticalListSortingStrategy}>
              {flow.steps.map((s, i) => (
                <Rule
                  key={s.id}
                  s={s}
                  memberships={flow.steps.filter(canUnlock)}
                  inUse={flow.steps.some((m) => m.requires === s.id)}
                  fr={fr}
                  move={(by) => {
                    const target = i + by
                    if (target >= 0 && target < flow.steps.length)
                      change({ ...flow, steps: arrayMove(flow.steps, i, target) })
                  }}
                  expanded={s.id === open}
                  toggle={() => setOpen(open === s.id ? '' : s.id)}
                  update={(item) =>
                    change({
                      ...flow,
                      ...((item.store && !s.store) || (item.calendar && !s.calendar)
                        ? { sample: true, guided: true }
                        : {}),
                      steps: flow.steps.map((v, j) => (j === i ? item : v)),
                    })
                  }
                  remove={
                    flow.steps.length > 1 && !flow.steps.some((m) => m.requires === s.id)
                      ? () => change({ ...flow, steps: flow.steps.filter((v) => v !== s) })
                      : undefined
                  }
                />
              ))}
            </SortableContext>
          </DndContext>
          <BlockLibrary
            fr={fr}
            previewOnly={previewOnly}
            disabled={flow.steps.length >= maxSteps}
            add={(kind) => {
              const step: Step = newStep(kind, flow)
              if (kind === 'booking') {
                step.calendar = sampleCalendar(flow.locale === 'fr')
                step.text = flow.locale === 'fr' ? 'Réservation confirmée' : 'Booking confirmed'
              }
              change({
                ...flow,
                ...(step.calendar ? { sample: true, guided: true } : {}),
                steps: [...flow.steps, step],
              })
              focusBlock(step)
            }}
          />
          {flow.steps.length >= maxSteps && (
            <small>
              {t(
                'This scenario has reached the technical limit of 24 blocks.',
                'Ce scénario a atteint la limite technique de 24 blocs.',
              )}
            </small>
          )}
        </>
      ) : view === 'business' ? (
        <Monetization
          {...{
            flow,
            change,
            fr,
            attempt,
            sales,
            model: providers?.find((v) => v !== 'Local') ?? model,
          }}
        />
      ) : (
        <div className="stack surface">
          <div className="crBlockCap">
            <span>
              <MessagesSquare size={18} />
            </span>
            <b>{t('Edit in chat', 'Modifier par conversation')}</b>
          </div>
          <p>
            {model === 'Local'
              ? t(
                  'Local rules understand thresholds, names, welcomes and blocks. Try “above 80000”, “rename News” or “add quiz”.',
                  'Le mode local comprend les seuils, noms, accueils et blocs. Essayez « au-dessus de 80000 », « renomme Actus » ou « ajoute quiz ».',
                )
              : t(
                  'Review proposed changes in the visual editor before saving.',
                  'Vérifiez les modifications dans l’éditeur visuel avant de sauvegarder.',
                )}
          </p>
          {!thread.length && (
            <div className="crChips">
              {[
                t('Write a shorter welcome', 'Raccourcis le message d’accueil'),
                t('Add a quiz', 'Ajoute un quiz'),
                t('Add a contact form', 'Ajoute un formulaire de contact'),
              ].map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => {
                    setInstruction(idea)
                    editor.current?.querySelector('textarea')?.focus()
                  }}
                >
                  {idea}
                </button>
              ))}
            </div>
          )}
          {thread.map((m, i) => (
            <div key={i} className={'bubble ' + (i % 2 ? '' : 'mine')}>
              {m}
            </div>
          ))}
          <Field title={t('Describe a change', 'Décrire une modification')}>
            <textarea
              rows={3}
              placeholder={t(
                'For example, welcome new members in two sentences…',
                'Par exemple, accueille les membres en deux phrases…',
              )}
              maxLength={6000}
              disabled={thinking}
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  chat()
                }
              }}
            />
          </Field>
          <div className="row spread">
            {providers && providers.length > 1 && model ? (
              <ModelPicker fr={fr} providers={providers} value={model} onChange={setModel} />
            ) : (
              <span />
            )}
            <Button tone="ink" onClick={chat} disabled={thinking || !instruction.trim()}>
              {thinking ? t('Updating…', 'Modification…') : t('Apply', 'Appliquer')}
              <ArrowRight />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
export function Simulator({
  flow,
  fr,
  onSimulate,
  showcase = false,
  onEntry,
}: {
  showcase?: boolean
  onEntry?: (entry?: Entry) => void
  flow: Flow
  fr: boolean
  onSimulate?: () => void
}) {
  const t = tFor(fr),
    [text, setText] = useState(''),
    [lines, setLines] = useState<string[][]>([]),
    [paid, setPaid] = useState<string[]>([])
  const clock = useRef<number | null>(null)
  const [samples, setSamples] = useState<Record<string, string>>({})
  const [buttons, setButtons] = useState<Effect['buttons']>()
  const entries = useRef<Entry[]>([])
  const [example, setExample] = useState(0)
  const records = useRef(new Set<string>())
  const wallet = useRef<Wallet>({}),
    usedInvoices = useRef(new Set<string>()),
    sequence = useRef(0)
  const memory = useRef<Memory>({}),
    history = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = history.current
    if (!el) return
    const last = el.lastElementChild
    const start =
      last && last.classList.contains('tgAttached') && last.clientHeight > el.clientHeight - 14
    el.scrollTop = start
      ? el.scrollTop + last.getBoundingClientRect().top - el.getBoundingClientRect().top - 7
      : el.scrollHeight
  }, [lines, buttons])
  const [hint, setHint] = useState('')
  const config = JSON.stringify([
    flow.welcome,
    flow.steps,
    flow.locale,
    flow.guided,
    flow.sample,
    flow.mini,
    flow.followups,
  ])
  const prior = useRef(config)
  function reset() {
    setPaid([])
    setLines([])
    memory.current = {}
    clock.current = null
    setSamples({})
    records.current.clear()
    entries.current = []
    onEntry?.()
    setButtons(undefined)
    setExample(0)
    wallet.current = {}
    usedInvoices.current.clear()
    setText('')
    setHint('')
  }
  useLayoutEffect(() => {
    // Preserve the preview shell, focus and name-only changes. Never replay effects after editing.
    if (prior.current === config) return
    prior.current = config
    if (!lines.length) return
    reset()
    setHint(t('Draft updated. Start a fresh test.', 'Brouillon modifié. Relancez le test.'))
  }, [config])
  function test(event: Signal, initial = false) {
    if (!scenario.safeParse(flow).success) {
      setHint(
        t('Fix the highlighted fields before testing.', 'Corrigez les champs signalés avant le test.'),
      )
      return
    }
    if (!initial) onSimulate?.()
    const result = run(
      flow,
      event,
      memory.current,
      paid,
      undefined,
      wallet.current,
      clock.current ?? Date.now(),
      localLedger(entries.current, clock.current ?? Date.now()),
    )
    if (event.type === 'message') setButtons(result.effects.find((e) => e.buttons)?.buttons)
    for (const e of result.effects)
      if (e.entry) {
        entries.current = [e.entry, ...entries.current.filter((v) => v.id !== e.entry!.id)]
        onEntry?.(e.entry)
      }
    memory.current = result.memory
    const additions = result.effects.map((e) => {
      if (e.type === 'record' && e.step) {
        const id = e.step.id + ':' + (e.step.kind === 'contest' ? 'user' : e.text.toLowerCase())
        const unique = ['booking', 'contest'].includes(e.step.kind)
        const reply =
          unique && records.current.has(id)
            ? t('Already registered.', 'Déjà enregistré.')
            : e.step.text.replaceAll('{text}', () => e.text)
        if (unique) records.current.add(id)
        return [reply, 'bot']
      }
      return [
        e.type === 'say'
          ? e.text
          : e.type === 'invoice'
            ? t('Simulate payment', 'Simuler le paiement') +
              ' · ' +
              e.text +
              (e.step?.kind === 'member' ? t(' every 30 days', ' tous les 30 jours') : '')
            : e.type === 'ai'
              ? showcase && samplesAI.includes(e.text)
                ? t('Simulated AI · ', 'IA simulée · ') + sampleReplies[samplesAI.indexOf(e.text)]
                : t(
                    'AI preview · A connected provider would answer here.',
                    'Aperçu IA · Un fournisseur connecté répondrait ici.',
                  )
              : '[' + e.type + '] ' + t('Preview only', 'Simulation'),
        e.type === 'invoice' ? e.step!.id : 'bot',
        e.type === 'invoice' ? String(++sequence.current) : '',
      ]
    })
    setHint(
      additions.length
        ? ''
        : !memory.current.active
          ? t('Press Start bot to receive events.', 'Appuyez sur Démarrer pour recevoir les événements.')
          : event.type === 'message'
            ? t(
                'No matching reply yet. Try a command below.',
                'Aucune réponse prévue. Essayez une commande ci-dessous.',
              )
            : t('No new alert for this event.', 'Aucune nouvelle alerte pour cet événement.'),
    )
    const time = localTime()
    setLines(
      [
        ...lines,
        ...(event.callback ? [] : [[event.text || event.key + ' · ' + event.value, 'user', '', time]]),
        ...additions.map(([message, side, ticket]) => [message, side, ticket || '', time]),
      ].slice(-65),
    )
    setText('')
  }
  useEffect(() => {
    if (showcase) test({ type: 'message', text: '/start' }, true)
  }, [showcase])
  const samplesAI = fr
    ? [
        'Raccourcis « Nous sommes heureux de vous annoncer que la boutique ouvre vendredi. »',
        'Raccourcis « Nous aimerions savoir si vous êtes disponible à midi. »',
        'Raccourcis « Nous vous prions de réserver votre place. »',
      ]
    : [
        'Shorten “We’re happy to announce the shop opens Friday.”',
        'Shorten “We’d like to know if you are free at noon.”',
        'Shorten “We would like to ask you to book your seat.”',
      ]
  const sampleReplies = fr
    ? ['La boutique ouvre vendredi.', 'Libre à midi ?', 'Réservez votre place.']
    : ['The shop opens Friday.', 'Free at noon?', 'Book your seat.']
  function send(v: string) {
    if (v.trim()) test({ type: 'message', text: v })
  }
  const commands = Array.from(
    new Set([
      '/start',
      ...flow.steps.map((s) => s.key).filter((v) => v.startsWith('/')),
      ...flow.steps.filter((v) => v.offer?.trialDays).map((v) => '/trial ' + v.key.slice(1)),
      ...(flow.steps.some(sells) ? ['/offers', '/balance', '/terms'] : []),
      '/stop',
    ]),
  )
  const form = memory.current.form
  const prompt = form && flow.steps.find((s) => s.id === form.step)?.questions?.[form.answers.length]
  const tap = (text: string, callback: string) => test({ type: 'message', text, callback })
  const avatar = (
    <span className="tgAvatar" aria-hidden="true">
      {avatarLetters(flow.name)}
    </span>
  )
  const attached = lines.at(-1)?.[1] === 'bot'
  return (
    <aside
      id="simulator"
      className="sim surface telegramChat"
      tabIndex={-1}
      aria-label={t('Telegram simulator', 'Simulateur Telegram')}
    >
      <div className="row simTop">
        {avatar}
        <div className="grow">
          <b>{flow.name || t('New bot', 'Nouveau bot')}</b>
          <small>bot · {t('Telegram simulator', 'Simulateur Telegram')}</small>
        </div>
        <IconButton label={t('Reset', 'Réinitialiser')} onClick={reset}>
          <RotateCcw />
        </IconButton>
      </div>
      <div className="tgCanvas">
        <ChatPaper />
        <div ref={history} className="transcript" role="log" aria-live="polite">
          {!!lines.length && <span className="tgDay">{t('Today', 'Aujourd’hui')}</span>}
          {!lines.length && (
            <div className="welcome">
              {avatar}
              <strong>{t('Try your bot', 'Testez votre bot')}</strong>
              <p>
                {t(
                  'Start a private test. No messages or payments leave this preview.',
                  'Lancez un test privé. Aucun message ni paiement réel ne sera envoyé.',
                )}
              </p>
              <Button tone="primary" onClick={() => send('/start')}>
                <Play size={16} fill="currentColor" />
                {t('Start bot', 'Démarrer')}
              </Button>
            </div>
          )}
          {lines.map(([s, side, ticket, time], i) =>
            side === 'user' || side === 'bot' ? (
              <ChatBubble
                key={i}
                text={s}
                mine={side === 'user'}
                time={time}
                keys={attached && i === lines.length - 1 ? buttons : undefined}
                onTap={tap}
              />
            ) : (
              <Button
                key={i}
                disabled={
                  usedInvoices.current.has(ticket) ||
                  (paid.includes(side) && !flow.steps.find((v) => v.id === side)?.offer?.credits)
                }
                onClick={() => {
                  const booking = entries.current.find((e) => e.id === side)
                  const offer = booking
                    ? depositStep(booking, flow)
                    : flow.steps.find((v) => v.id === side)
                  if (!offer || usedInvoices.current.has(ticket)) return
                  usedInvoices.current.add(ticket)
                  if (offer.offer?.credits)
                    wallet.current[side] = (wallet.current[side] || 0) + offer.offer.credits
                  if (!offer.offer?.pickup && !paid.includes(side)) setPaid([...paid, side])
                  if (flow.guided || flow.mini)
                    setButtons(screen(flow, memory.current, Date.now(), '', menu(flow)).buttons)
                  setLines([...lines, [receipt(offer, fr), 'bot', '', localTime()]])
                }}
              >
                {s}
              </Button>
            ),
          )}
          {!attached && !!buttons?.length && <ChatKeys keys={buttons} onTap={tap} />}
        </div>
        {flow.steps
          .filter((s) => s.tracking)
          .map((s) => {
            const state = memory.current.tracking?.[s.id]
            const { everyMinutes, durationMinutes } = s.tracking!
            const sample = samples[s.id] ?? '100'
            const sampleAt = (elapsed: number) => {
              const now = clock.current ?? Date.now()
              clock.current = Math.max(now, (state?.start ?? now) + elapsed * 60000)
              test({
                type: 'price',
                key: s.key,
                step: s.id,
                text: s.key + ' · ' + sample + (elapsed ? ' · +' + span(elapsed, fr) : ''),
                value: Number(sample),
              })
            }
            const disabled = !sample || !Number.isFinite(Number(sample)) || !memory.current.active
            const next = ((state?.interval || 0) + 1) * everyMinutes
            return (
              <div className="row simForm fields" key={s.id}>
                {state?.done ? (
                  <small>
                    {t(
                      'Report complete. Send /start to restart.',
                      'Suivi terminé. Relancez avec /start.',
                    )}
                  </small>
                ) : (
                  <>
                    <Field title={t('Simulated value', 'Valeur simulée') + ' · ' + s.key}>
                      <input
                        type="number"
                        step="any"
                        value={sample}
                        onChange={(e) => setSamples({ ...samples, [s.id]: e.target.value })}
                      />
                    </Field>
                    <Button disabled={disabled} onClick={() => sampleAt(0)}>
                      {t('Sample', 'Relever')} {s.key}
                    </Button>
                    {state && everyMinutes > 0 && (!durationMinutes || next < durationMinutes) && (
                      <Button disabled={disabled} onClick={() => sampleAt(next)}>
                        +{span(everyMinutes, fr)}
                      </Button>
                    )}
                    {state && durationMinutes > 0 && (
                      <Button disabled={disabled} onClick={() => sampleAt(durationMinutes)}>
                        {t('End', 'Fin')} · {span(durationMinutes, fr)}
                      </Button>
                    )}
                  </>
                )}
              </div>
            )
          })}
        {hint && (
          <small role="status" className="crTestHint">
            {hint}
          </small>
        )}
        <div className="simActions">
          {showcase && !buttons?.length && lines.length > 0 && (
            <button type="button" onClick={() => send('/start')}>
              {t('Home', 'Accueil')}
            </button>
          )}
          {showcase && flow.steps.some((x) => x.kind === 'assistant') && lines.length > 0 && (
            <button
              type="button"
              onClick={() => {
                send(samplesAI[example % 3])
                setExample(example + 1)
              }}
            >
              {t('Try a rewrite', 'Tester une reformulation')} · {(example % 3) + 1}
            </button>
          )}
          {prompt &&
            !showcase &&
            !buttons?.length &&
            [...parseQuestion(prompt).options, '/cancel'].map((v, i) => (
              <button key={'choice' + i} onClick={() => send(v)}>
                {v}
              </button>
            ))}
          {!prompt &&
            !showcase &&
            commands.map((k) => (
              <button key={k} onClick={() => send(k)}>
                {k}
              </button>
            ))}
          {flow.steps
            .filter((s) => !s.tracking && ['crypto', 'price', 'stock'].includes(s.kind))
            .map((s) => (
              <button
                key={s.id}
                onClick={() =>
                  test({ type: 'price', key: s.key, text: '', value: s.amount + (s.below ? -1 : 1) })
                }
              >
                {t('Trigger', 'Déclencher')} {s.key}
              </button>
            ))}
          {flow.steps
            .filter((s) => ['rss', 'summary', 'schedule', 'hook'].includes(s.kind))
            .map((s) => (
              <button
                key={s.id}
                onClick={() =>
                  test({
                    type: s.kind === 'summary' ? 'rss' : (s.kind as Signal['type']),
                    key: s.key,
                    text: t('New article · Design tools', 'Nouvel article · Outils design'),
                    id: 'preview-1',
                  })
                }
              >
                {t('Trigger', 'Déclencher')} {s.key}
              </button>
            ))}
          {Object.values(memory.current.business?.trials ?? {}).some((v) => v > Date.now()) && (
            <button
              onClick={() => {
                const business = memory.current.business!
                business.trials = Object.fromEntries(Object.keys(business.trials!).map((id) => [id, 1]))
                setLines([...lines, [t('Trial expired', 'Essai expiré'), 'bot', '', localTime()]])
              }}
            >
              {t('Expire trial', 'Expirer l’essai')}
            </button>
          )}
          {paid.some((id) => flow.steps.find((v) => v.id === id)?.kind === 'member') && (
            <button
              onClick={() =>
                setPaid(paid.filter((id) => flow.steps.find((v) => v.id === id)?.kind !== 'member'))
              }
            >
              {t('Expire pass', 'Expirer l’accès')}
            </button>
          )}
        </div>
        <ChatComposer fr={fr} text={text} write={setText} send={send} />
      </div>
    </aside>
  )
}
