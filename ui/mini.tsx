import { useState } from 'react'
import { Smartphone, ArrowUp, RotateCcw } from 'lucide-react'
import {
  creditTotal,
  localLedger,
  run,
  scenario,
  type Memory,
  type Entry,
  type Flow,
  type Effect,
} from '../engine'
import { Button, Field, IconButton } from './kit'
import { tFor } from './common'
export function MiniDesigner({
  flow,
  change,
  fr,
}: {
  flow: Flow
  change: (flow: Flow) => void
  fr: boolean
}) {
  const t = tFor(fr),
    mini = flow.mini
  const update = (patch: Partial<NonNullable<Flow['mini']>>) =>
    change({ ...flow, mini: { ...mini!, ...patch } })
  return (
    <details className="crConfig">
      <summary>Telegram Mini App · {mini ? t('On', 'Active') : t('Optional', 'Facultative')}</summary>
      <div className="stack">
        <small>
          {t(
            'Open a mobile view of the same bot from a private chat. Orders and access stay in sync. Payments and AI replies continue in Telegram.',
            'Ouvrez une vue mobile du même bot depuis le chat privé. Les commandes et les accès sont partagés. Paiements et réponses IA se poursuivent dans Telegram.',
          )}
        </small>
        {mini ? (
          <>
            <Field title={t('App title and launch button', 'Titre et bouton d’ouverture')}>
              <input
                maxLength={38}
                value={mini.title}
                onChange={(e) => update({ title: e.target.value })}
              />
            </Field>
            <div className="row wrap">
              <Field title={t('Accent', 'Couleur')}>
                <input
                  className="crColor"
                  type="color"
                  value={mini.accent}
                  onChange={(e) => update({ accent: e.target.value })}
                />
              </Field>
              <Button
                aria-pressed={mini.dashboard}
                type="button"
                onClick={() => update({ dashboard: !mini.dashboard })}
              >
                {mini.dashboard
                  ? t('Hide customer dashboard', 'Masquer le tableau client')
                  : t('Show customer dashboard', 'Afficher le tableau client')}
              </Button>
            </div>
            <small>
              {t(
                'Mobile preview · Sample data, no messages sent',
                'Aperçu mobile · Exemples, aucun envoi',
              )}
            </small>
            {scenario.safeParse(flow).success ? (
              <Preview key={JSON.stringify([flow.steps, flow.welcome, flow.locale])} flow={flow} />
            ) : (
              <small>
                {t(
                  'Finish editing the fields to preview.',
                  'Complétez les champs pour afficher l’aperçu.',
                )}
              </small>
            )}
            <small>
              {t(
                'Publish your changes, then send /start. On self-hosted servers, configure MINI_ORIGIN with an HTTPS address.',
                'Publiez les modifications, puis envoyez /start. En auto-hébergement, configurez MINI_ORIGIN avec une adresse HTTPS.',
              )}
            </small>
            <Button type="button" onClick={() => change({ ...flow, mini: undefined })}>
              {t('Remove Mini App', 'Désactiver la Mini App')}
            </Button>
          </>
        ) : (
          <Button
            type="button"
            onClick={() =>
              change({
                ...flow,
                mini: {
                  title: flow.name.slice(0, 38) || t('Open', 'Ouvrir'),
                  accent: '#1685bd',
                  dashboard: true,
                },
              })
            }
          >
            <Smartphone size={16} />
            {t('Add Mini App', 'Ajouter la Mini App')}
          </Button>
        )}
      </div>
    </details>
  )
}
function Preview({ flow }: { flow: Flow }) {
  const app = flow.mini!,
    t = tFor(flow.locale === 'fr')
  const [input, write] = useState(''),
    [entries, log] = useState<Entry[]>([]),
    [v, set] = useState<{ memory: Memory; effects: Effect[] }>(() =>
      run(flow, { type: 'message', text: '/start' }),
    )
  const send = (text: string, callback?: string) => {
    const now = Date.now(),
      next = run(
        flow,
        { type: 'message', text, callback },
        v.memory,
        [],
        undefined,
        {},
        now,
        localLedger(entries, now),
      )
    const e = next.effects.find((e) => e.entry)?.entry
    if (e) log([e, ...entries.filter((r) => r.id !== e.id)])
    set(next)
    write('')
  }
  const rgb = app.accent
    .slice(1)
    .match(/../g)!
    .map((x) => parseInt(x, 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
  const primary = {
    backgroundColor: app.accent,
    color: rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722 > 0.179 ? '#000' : '#fff',
  }
  return (
    <div className="crPocket stack">
      <div className="row spread">
        <strong>{app.title}</strong>
        <IconButton label={t('Home', 'Accueil')} onClick={() => send('/start')}>
          <RotateCcw size={16} />
        </IconButton>
      </div>
      {app.dashboard && flow.steps.some((s) => s.offer?.credits) && (
        <small>
          {t('Credits', 'Crédits')} · {creditTotal({}, v.memory)}
        </small>
      )}
      {app.dashboard && flow.steps.some((s) => s.store) && (
        <small>
          {t('Orders', 'Commandes')} ·{' '}
          {entries.filter((e) => e.kind === 'order' && e.status !== 'cancelled').length}
        </small>
      )}
      {app.dashboard && flow.steps.some((s) => s.calendar) && (
        <small>
          {t('Upcoming bookings', 'Rendez-vous à venir')} ·{' '}
          {
            entries.filter((e) => e.kind === 'booking' && e.status !== 'cancelled' && e.at! > Date.now())
              .length
          }
        </small>
      )}
      <div className="surface stack" style={{ borderTop: '5px solid ' + app.accent }}>
        <span aria-live="polite">
          {v.effects
            .map((e) =>
              e.type === 'say' ? e.text : t('Continue in Telegram', 'Continuez dans Telegram'),
            )
            .join('\n')}
        </span>
        <div className="crTiles">
          {v.effects
            .find((e) => e.type === 'say' && e.buttons)
            ?.buttons?.map((b, i) => (
              <button
                key={b.callback_data}
                type="button"
                style={{ borderColor: app.accent, ...(i ? {} : primary) }}
                onClick={() => send(b.text, b.callback_data)}
              >
                {b.text}
              </button>
            ))}
        </div>
        <div className="row">
          <input
            aria-label="Message"
            value={input}
            placeholder="Message"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                if (input.trim()) send(input)
              }
            }}
            onChange={(e) => write(e.target.value)}
          />
          <IconButton label={t('Send', 'Envoyer')} disabled={!input.trim()} onClick={() => send(input)}>
            <ArrowUp size={18} />
          </IconButton>
        </div>
      </div>
      {app.dashboard && entries.slice(0, 5).map((e) => <small key={e.id}>{e.summary}</small>)}
    </div>
  )
}
