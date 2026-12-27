import { useRef, useState, type RefObject } from 'react'
import { ChevronRight, Plus, Search, X, Undo2, Redo2, TriangleAlert } from 'lucide-react'
import { block, description, kinds, label, scenario, type Flow, type Step, type Kind } from '../engine'
import { tFor, Art } from './common'
import { Button, IconButton } from './kit'

const groups: Record<Kind, string> = {
  reply: 'messages',
  assistant: 'messages',
  support: 'messages',
  schedule: 'messages',
  crypto: 'monitor',
  price: 'monitor',
  stock: 'monitor',
  rss: 'monitor',
  summary: 'monitor',
  quiz: 'people',
  contest: 'people',
  referral: 'people',
  moderate: 'people',
  lead: 'people',
  booking: 'people',
  member: 'sales',
  channel: 'sales',
  shop: 'sales',
  deal: 'sales',
  forward: 'apps',
  hook: 'apps',
  script: 'apps',
}
const fold = (v: string) =>
  v
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
export function BlockLibrary({
  fr,
  previewOnly,
  add,
  disabled,
}: {
  fr: boolean
  previewOnly?: boolean
  add: (kind: Kind) => void
  disabled: boolean
}) {
  const t = tFor(fr),
    locale = fr ? 'fr' : 'en'
  const dialog = useRef<HTMLDialogElement>(null)
  const [query, search] = useState(''),
    [group, filter] = useState('')
  const choices = [
    ['', t('All', 'Tous')],
    ['messages', t('Replies', 'Réponses')],
    ['monitor', t('Alerts', 'Alertes')],
    ['people', t('Community', 'Communauté')],
    ['sales', t('Sales', 'Ventes')],
    ['apps', t('Advanced', 'Avancé')],
  ]
  const results = kinds.filter(
    (k) =>
      (!previewOnly || k !== 'script') &&
      (!group || groups[k] === group) &&
      fold([label(k, locale), description(k, locale), label(k, 'en'), k].join(' ')).includes(
        fold(query.trim()),
      ),
  )
  function reset() {
    search('')
    filter('')
  }
  return (
    <>
      <Button
        className="crAddBlock"
        disabled={disabled}
        aria-haspopup="dialog"
        onClick={() => {
          reset()
          dialog.current?.showModal()
          dialog.current?.querySelector('input')?.focus()
        }}
      >
        <Plus size={18} />
        {t('Add block', 'Ajouter un bloc')}
      </Button>
      <dialog ref={dialog} className="crLibrary" aria-labelledby="library-title">
        <div className="row spread">
          <h2 id="library-title">{t('What should your bot do?', 'Que doit faire votre bot ?')}</h2>
          <IconButton label={t('Close', 'Fermer')} onClick={() => dialog.current?.close()}>
            <X />
          </IconButton>
        </div>
        <div className="crSearch">
          <Search size={18} />
          <input
            type="search"
            aria-label={t('Find a block', 'Rechercher un bloc')}
            placeholder={t('Find a reply, alert, quiz…', 'Rechercher une réponse, une alerte, un quiz…')}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        <div className="crGroup">
          {choices.map(([id, text]) => (
            <button type="button" aria-pressed={id === group} onClick={() => filter(id)} key={id}>
              {text}
            </button>
          ))}
        </div>
        <div className="crResults" key={group + ':' + query}>
          {results.map((k) => (
            <button
              type="button"
              aria-label={label(k, locale)}
              key={k}
              onClick={() => {
                dialog.current?.close()
                add(k)
              }}
            >
              <Art k={k} />
              <span>
                <b>{label(k, locale)}</b>
                <small>{description(k, locale)}</small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
          {!results.length && (
            <div className="crNone" role="status">
              {t('No matching blocks', 'Aucun bloc trouvé')}{' '}
              <Button onClick={reset}>{t('Show all', 'Tout afficher')}</Button>
            </div>
          )}
        </div>
      </dialog>
    </>
  )
}

export function ruleSummary(s: Step, fr: boolean) {
  const t = tFor(fr)
  if (s.tracking) return s.key + ' · ' + t('Track over time', 'Suivi dans le temps')
  if (['crypto', 'price', 'stock'].includes(s.kind))
    return (
      s.key +
      (s.below ? t(' below ', ' en dessous de ') : t(' above ', ' au-dessus de ')) +
      s.amount.toLocaleString(fr ? 'fr-FR' : 'en-US', { maximumFractionDigits: 12 })
    )
  if (s.kind === 'schedule') return s.key + ' UTC'
  if (s.kind === 'assistant') return t('Incoming messages', 'Messages reçus')
  if (s.kind === 'quiz') return t('Answer in chat', 'Réponse dans la discussion')
  if (s.kind === 'moderate') return t('Filter messages', 'Filtrage des messages')
  return s.key
}
export function fieldProblem(flow: Flow, fr: boolean) {
  const result = scenario.safeParse(flow)
  if (result.success) return null
  const t = tFor(fr),
    path = result.error.issues[0]?.path ?? []
  const step = flow.steps[Number(path[1])],
    key = String(path[2] ?? path[0])
  const prompts: Record<string, string> = {
    name: t('Give your bot a name.', 'Donnez un nom au bot.'),
    welcome: t('Write a welcome message.', 'Écrivez un message d’accueil.'),
    symbol: t(
      'Use 2 to 40 letters, numbers or hyphens, like BTC.',
      'Utilisez 2 à 40 lettres, chiffres ou tirets, par exemple BTC.',
    ),
    key: t('Enter what triggers this block.', 'Indiquez ce qui déclenche le bloc.'),
    text: t('Add the message or instructions.', 'Ajoutez le message ou les consignes.'),
    amount: ['member', 'channel', 'shop'].includes(step?.kind)
      ? t(
          'Set a positive whole price within the allowed range.',
          'Choisissez un prix entier positif dans les limites autorisées.',
        )
      : t('Enter a number of 0 or more.', 'Indiquez un nombre supérieur ou égal à 0.'),
    time: t('Select a time in UTC.', 'Choisissez une heure UTC.'),
    tracking: t(
      'Set a duration or a reporting interval.',
      'Indiquez une durée ou un intervalle entre les bilans.',
    ),
    questions: t(
      'Check the command and fill in each question with distinct choices.',
      'Vérifiez la commande et complétez chaque question avec des choix différents.',
    ),
  }
  return {
    step,
    key,
    text:
      (step ? label(step.kind, fr ? 'fr' : 'en') + ' · ' : '') +
      (prompts[key] ??
        t(
          'Check the offer and access rules under Monetize.',
          'Vérifiez les offres et les accès dans Revenus.',
        )),
    business: !prompts[key],
  }
}
export function EditIssue({
  flow,
  fr,
  fix,
}: {
  flow: Flow
  fr: boolean
  fix: (s: Step | undefined, business: boolean, key: string) => void
}) {
  const issue = fieldProblem(flow, fr)
  if (!issue) return null
  return (
    <div className="crIssue" role="alert">
      <TriangleAlert size={18} />
      <span>{issue.text}</span>
      <button type="button" onClick={() => fix(issue.step, issue.business, issue.key)}>
        {fr ? 'Corriger' : 'Fix'}
      </button>
    </div>
  )
}

// Keep at most 40 snapshots in memory. Group rapid changes in the same input.
export function useEditHistory(flow: Flow, write: (f: Flow) => void, fr: boolean, enabled: boolean) {
  const previous = useRef<Flow[]>([]),
    future = useRef<Flow[]>([])
  const last = useRef<{ field: Element | null; time: number }>({ field: null, time: 0 })
  const change = (next: Flow) => {
    if (!enabled) return write(next)
    const field = document.activeElement,
      time = Date.now()
    const typing =
      field instanceof HTMLTextAreaElement ||
      (field instanceof HTMLInputElement && ['text', 'number', 'time'].includes(field.type))
    if (!typing || last.current.field !== field || time - last.current.time > 800)
      previous.current = [...previous.current.slice(-39), flow]
    last.current = { field, time }
    future.current = []
    write(next)
  }
  function move(from: RefObject<Flow[]>, to: RefObject<Flow[]>) {
    const next = from.current.pop()
    if (!next) return
    last.current = { field: null, time: 0 }
    to.current.push(flow)
    write(next)
  }
  const t = tFor(fr)
  const controls = enabled && (
    <div className="crUndo">
      <IconButton
        label={t('Undo', 'Annuler la modification')}
        disabled={!previous.current.length}
        onClick={() => move(previous, future)}
      >
        <Undo2 size={17} />
      </IconButton>
      <IconButton
        label={t('Redo', 'Rétablir la modification')}
        disabled={!future.current.length}
        onClick={() => move(future, previous)}
      >
        <Redo2 size={17} />
      </IconButton>
    </div>
  )
  return { change, controls }
}
export function newStep(kind: Kind, flow: Flow) {
  const s = block(kind, flow.locale)
  if (s.key.startsWith('/')) {
    const root = s.key
    let i = 2
    while (flow.steps.some((other) => other.key === s.key)) s.key = root + '_' + i++
  }
  return s
}
