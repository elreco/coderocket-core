import { Monetization, lockStep } from './business'
import type { SalesProps } from './sales'
import { containsCredential } from '../lib/credentials'
import { Picker, ModelPicker, connectionOptions } from './controls'
import { useState, useRef, useEffect } from 'react'
import { DndContext, closestCenter, useSensor, useSensors, PointerSensor } from '@dnd-kit/core'
import { useSortable, SortableContext, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  GripVertical,
  Trash2,
  ArrowRight,
  Plus,
  ChevronDown,
  RotateCcw,
  Send,
  CheckCheck,
} from 'lucide-react'
import {
  block,
  canRestrict,
  canUnlock,
  receipt,
  sells,
  type Wallet,
  formKinds,
  maxSteps,
  parseQuestion,
  label,
  kinds,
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
import { Button, Field, IconButton, Tabs, Telegram } from './kit'
type EditProps = {
  flow: Flow
  change: (f: Flow) => void
  fr: boolean
  previewOnly?: boolean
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
          <b>{label(s.kind, fr ? 'fr' : 'en')}</b>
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
                value={s.text}
                rows={2}
                onChange={(e) => update({ ...s, text: e.target.value })}
              />
            </Field>
          )}
          {formKinds.includes(s.kind) && (
            <div className="stack">
              {s.questions?.map((q, i) => (
                <div key={i} className="row">
                  <label className="grow field">
                    {t('Question', 'Question')} {i + 1}
                    <input
                      value={q}
                      maxLength={240}
                      placeholder={t('Service? | Design | Support', 'Service ? | Design | Assistance')}
                      onChange={(e) =>
                        update({
                          ...s,
                          questions: s.questions!.map((prev, j) => (i === j ? e.target.value : prev)),
                        })
                      }
                    />
                  </label>
                  <IconButton
                    label={t('Remove question', 'Retirer la question') + ' ' + (i + 1)}
                    onClick={() => {
                      const edited = { ...s, questions: s.questions!.filter((_, j) => j !== i) }
                      if (!edited.questions.length) update({ ...s, questions: undefined })
                      else update(edited)
                    }}
                  >
                    <Trash2 />
                  </IconButton>
                </div>
              ))}
              {!!s.questions?.length && (
                <small>
                  {t(
                    'Separate choices with | or leave the answer open. /cancel stops the conversation.',
                    'Séparez les choix par | ou laissez une réponse libre. /cancel annule la demande.',
                  )}
                </small>
              )}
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
          {canRestrict(s.kind) && memberships.length > 0 && (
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
            <small>
              {t('Variables', 'Variables')} · {'{key} · {value}'}
            </small>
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
export function Builder({ flow, change, fr, providers, attempt, previewOnly, sales }: EditProps) {
  const t = tFor(fr)
  const [view, setView] = useState('flow'),
    [open, setOpen] = useState(flow.steps[0]?.id),
    [picker, setPicker] = useState(false),
    [instruction, setInstruction] = useState(''),
    [thread, setThread] = useState<string[]>([]),
    [model, setModel] = useState(providers?.[0])
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  function chat() {
    if (!instruction.trim()) return
    attempt(async () => {
      if (containsCredential([instruction, flow])) throw new Error('credential')
      const updated =
        model === 'Local'
          ? localBuild(instruction, flow.locale, flow)
          : await api('generate', { flow, prompt: instruction, locale: flow.locale, provider: model })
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
    })
  }
  return (
    <div className="stack builder">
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
      {view === 'flow' ? (
        <>
          <div className="surface stack">
            <Field title={t('Bot name', 'Nom du bot')}>
              <input
                value={flow.name}
                maxLength={60}
                onChange={(e) => change({ ...flow, name: e.target.value })}
              />
            </Field>
            <Field title={t('Welcome · /start', 'Accueil · /start')}>
              <textarea
                maxLength={1200}
                rows={2}
                value={flow.welcome}
                onChange={(e) => change({ ...flow, welcome: e.target.value })}
              />
            </Field>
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
                    change({ ...flow, steps: flow.steps.map((v, j) => (j === i ? item : v)) })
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
          <Button
            disabled={flow.steps.length >= maxSteps}
            aria-expanded={picker}
            onClick={() => setPicker(!picker)}
          >
            <Plus />
            {t('Add block', 'Ajouter un bloc')}
          </Button>
          {flow.steps.length >= maxSteps && (
            <small>
              {t(
                'This scenario has reached the technical limit of 24 blocks.',
                'Ce scénario a atteint la limite technique de 24 blocs.',
              )}
            </small>
          )}
          {picker && (
            <div className="picker surface">
              {kinds
                .filter((k) => !previewOnly || k !== 'script')
                .map((k) => (
                  <button
                    key={k}
                    className="row"
                    onClick={() => {
                      const s = block(k, flow.locale)
                      change({ ...flow, steps: [...flow.steps, s] })
                      setOpen(s.id)
                      setPicker(false)
                    }}
                  >
                    <Art k={k} />
                    {label(k, flow.locale)}
                  </button>
                ))}
            </div>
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
          <h3>{t('Edit in chat', 'Modifier par conversation')}</h3>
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
          {thread.map((m, i) => (
            <div key={i} className={'bubble ' + (i % 2 ? '' : 'mine')}>
              {m}
            </div>
          ))}
          <Field title={t('Describe a change', 'Décrire une modification')}>
            <textarea
              rows={3}
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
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
            <Button tone="ink" onClick={chat}>
              {t('Apply', 'Appliquer')}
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
}: {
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
  const records = useRef(new Set<string>())
  const wallet = useRef<Wallet>({}),
    usedInvoices = useRef(new Set<string>()),
    sequence = useRef(0)
  const memory = useRef<Memory>({}),
    history = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = history.current
    if (el) el.scrollTop = el.scrollHeight
  }, [lines])
  function test(event: Signal) {
    onSimulate?.()
    const result = run(
      flow,
      event,
      memory.current,
      paid,
      undefined,
      wallet.current,
      clock.current ?? Date.now(),
    )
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
              ? t(
                  'AI preview · A connected provider would answer here.',
                  'Aperçu IA · Un fournisseur connecté répondrait ici.',
                )
              : '[' + e.type + '] ' + t('Preview only', 'Simulation'),
        e.type === 'invoice' ? e.step!.id : 'bot',
        e.type === 'invoice' ? String(++sequence.current) : '',
      ]
    })
    setLines(
      [...lines, [event.text || event.key + ' · ' + event.value, 'user'], ...additions].slice(-65),
    )
    setText('')
  }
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
  return (
    <aside id="simulator" className="sim surface">
      <div className="row simTop">
        <Telegram size={36} />
        <div className="grow">
          <b>{flow.name}</b>
          <small>{t('Telegram simulator', 'Simulateur Telegram')}</small>
        </div>
        <IconButton
          label={t('Reset', 'Réinitialiser')}
          onClick={() => {
            setPaid([])
            setLines([])
            memory.current = {}
            clock.current = null
            setSamples({})
            records.current.clear()
            wallet.current = {}
            usedInvoices.current.clear()
            setText('')
          }}
        >
          <RotateCcw />
        </IconButton>
      </div>
      <div ref={history} className="transcript" role="log" aria-live="polite">
        {!lines.length && (
          <div className="welcome">
            <Telegram size={58} />
            <p>
              {t(
                'Run your draft here. No messages leave the simulator.',
                'Testez le brouillon ici. Aucun message ne quitte le simulateur.',
              )}
            </p>
            <Button tone="primary" onClick={() => send('/start')}>
              {t('Start bot', 'Démarrer')}
              <ArrowRight />
            </Button>
          </div>
        )}
        {lines.map(([s, side, ticket], i) =>
          side === 'user' || side === 'bot' ? (
            <div className={'bubble ' + (side === 'user' ? 'mine' : '')} key={i}>
              {s}
              {side === 'user' && <CheckCheck size={14} />}
            </div>
          ) : (
            <Button
              key={i}
              disabled={
                usedInvoices.current.has(ticket) ||
                (paid.includes(side) && !flow.steps.find((v) => v.id === side)?.offer?.credits)
              }
              onClick={() => {
                const offer = flow.steps.find((v) => v.id === side)
                if (!offer || usedInvoices.current.has(ticket)) return
                usedInvoices.current.add(ticket)
                if (offer.offer?.credits)
                  wallet.current[side] = (wallet.current[side] || 0) + offer.offer.credits
                if (!offer.offer?.pickup && !paid.includes(side)) setPaid([...paid, side])
                setLines([...lines, [receipt(offer, fr), 'bot']])
              }}
            >
              {s}
            </Button>
          ),
        )}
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
                  {t('Report complete. Send /start to restart.', 'Suivi terminé. Relancez avec /start.')}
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
      <div className="simActions">
        {prompt &&
          [...parseQuestion(prompt).options, '/cancel'].map((v, i) => (
            <button key={'choice' + i} onClick={() => send(v)}>
              {v}
            </button>
          ))}
        {commands.map((k) => (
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
              setLines([...lines, [t('Trial expired', 'Essai expiré'), 'bot']])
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
      <form
        className="row simForm"
        onSubmit={(e) => {
          e.preventDefault()
          send(text)
        }}
      >
        <input
          placeholder={t('Message', 'Message')}
          aria-label="Message Telegram"
          className="grow"
          maxLength={4096}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <IconButton type="submit" label={t('Send', 'Envoyer')}>
          <Send />
        </IconButton>
      </form>
    </aside>
  )
}
