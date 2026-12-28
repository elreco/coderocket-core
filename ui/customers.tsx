import { useEffect, useState } from 'react'
import { api, tFor } from './common'
import { Button, Field, Section } from './kit'
import { Picker } from './controls'
import type { Person, Entry, Flow, Followup } from '../engine'

type Contact = {
  profile: Person
  note: string
  credits: number
  entries: Entry[]
  orders: {
    step: string
    created: string
    amount: number
    currency: string
    status: string
    expires?: string
    units: number
  }[]
  interactions: { kind: string; data: string; created: string }[]
}

function download(list: Person[]) {
  const encode = (x: unknown) =>
    '"' +
    String(x ?? '')
      .replace(/^[\s]*[+@=\-]/, "'$&")
      .replaceAll('"', '""') +
    '"'
  const csv = [
    ['chat', 'active', 'updates_opt_in', 'interactions', 'last_seen_utc', 'tags', 'human'],
    ...list.map((p) => [
      p.chat,
      p.active,
      p.consent,
      p.events,
      p.updated ? new Date(p.updated).toISOString() : '',
      p.tags.join(', '),
      p.human,
    ]),
  ]
    .map((row) => row.map(encode).join(','))
    .join('\r\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }))
  link.download = 'customers.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
export function Customers({ id, fr, refresh }: { id: string; fr: boolean; refresh: () => void }) {
  const t = tFor(fr),
    [rows, setRows] = useState<Person[]>([]),
    [busy, setBusy] = useState(false),
    [query, search] = useState(''),
    [segment, filter] = useState('all'),
    [msg, say] = useState(''),
    [detail, show] = useState<Contact>(),
    [draft, edit] = useState(''),
    [tags, tag] = useState(''),
    [note, write] = useState(''),
    [limit, more] = useState(25)
  const p = detail?.profile
  const when = (v: string | number) =>
    new Date(typeof v === 'string' && !v.includes('T') ? v.replace(' ', 'T') + 'Z' : v).toLocaleString(
      fr ? 'fr-FR' : 'en-GB',
      { dateStyle: 'medium', timeStyle: 'short' },
    )
  async function act(action = 'people', extra: Record<string, unknown> = {}) {
    if (busy) return
    setBusy(true)
    say('')
    try {
      if (action === 'forget') {
        await api(action, { id, chat: p!.chat })
        show(undefined)
        setRows(rows.filter((r) => r.chat !== p!.chat))
        refresh()
        return
      }
      if (action === 'people') {
        const all: Person[] = []
        for (;;) {
          const result = await api(action, { id, offset: all.length })
          all.push(...result.people)
          if (!result.more || !result.people.length) break
        }
        setRows(all)
        return
      }
      const result: Contact = await api(action, { id, chat: p?.chat, ...extra })
      show(result)
      write(result.note)
      tag(result.profile.tags.join(', '))
      edit('')
      setRows((v) => v.map((r) => (r.chat === result.profile.chat ? result.profile : r)))
      if (action === 'humanReply') say(t('Queued for delivery.', 'Envoi en attente.'))
      else if (action !== 'contact') say(t('Saved.', 'Enregistré.'))
    } catch {
      say(
        t(
          'Could not complete the request. Refresh and retry.',
          'Action impossible. Actualisez et réessayez.',
        ),
      )
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    void act()
  }, [id])
  const visible = rows.filter(
    (r) =>
      (segment === 'all' || (segment === 'human' ? r.human : r.consent)) &&
      [r.chat, ...r.tags].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  )
  const save = (human: boolean) =>
    act('saveContact', {
      data: {
        human,
        tags: [
          ...new Set(
            tags
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          ),
        ],
        note,
      },
    })
  const statuses = {
    new: t('New', 'Reçu'),
    accepted: t('Accepted', 'Accepté'),
    done: t('Completed', 'Terminé'),
    cancelled: t('Cancelled', 'Annulé'),
  }
  return (
    <Section title={t('Customers', 'Clients')}>
      <div className="crPeople stack" aria-busy={busy}>
        <div className="row wrap">
          {detail && (
            <Button
              disabled={busy}
              onClick={() => {
                show(undefined)
                say('')
              }}
            >
              ← {t('List', 'Liste')}
            </Button>
          )}
          <Button disabled={busy} onClick={() => act(detail ? 'contact' : 'people')}>
            {busy ? t('Loading…', 'Chargement…') : t('Refresh customers', 'Actualiser les clients')}
          </Button>
          {!detail && (
            <Button disabled={!visible.length || busy} onClick={() => download(visible)}>
              CSV · {visible.length}
            </Button>
          )}
        </div>
        {msg && <small role="status">{msg}</small>}
        {detail && p ? (
          <>
            <div>
              <h4>
                {t('Chat', 'Conversation')} · {p.chat}
              </h4>
              <small>
                {p.events} {t('interactions', 'interactions')} · {detail.credits}{' '}
                {t('credits', 'crédits')} ·{' '}
                {p.consent
                  ? t('Updates allowed', 'Envois autorisés')
                  : t('No updates', 'Sans envois facultatifs')}
              </small>
            </div>
            <Field title={t('Tags · comma separated', 'Étiquettes séparées par une virgule')}>
              <input value={tags} onChange={(e) => tag(e.target.value)} />
            </Field>
            <Field title={t('Internal note', 'Note interne')}>
              <textarea value={note} maxLength={1500} onChange={(e) => write(e.target.value)} />
            </Field>
            <div className="row wrap">
              <Button disabled={busy} onClick={() => save(p.human)}>
                {t('Save', 'Enregistrer')}
              </Button>
              <Button disabled={busy || !p.active} onClick={() => save(!p.human)}>
                {p.human ? t('Resume bot', 'Réactiver le bot') : t('Take over chat', 'Prendre la main')}
              </Button>
            </div>
            {p.human && (
              <>
                <small>
                  {t(
                    'New messages come here. Commands remain available.',
                    'Les nouveaux messages arrivent ici. Les commandes restent disponibles.',
                  )}
                </small>
                <textarea
                  aria-label={t('Reply', 'Réponse')}
                  value={draft}
                  maxLength={2400}
                  onChange={(e) => edit(e.target.value)}
                />
                <Button
                  disabled={busy || !p.active || !draft.trim()}
                  onClick={() => act('humanReply', { text: draft })}
                >
                  {t('Send to Telegram', 'Envoyer sur Telegram')}
                </Button>
              </>
            )}
            {detail.entries.map((e) => (
              <div key={e.id} className="stack item">
                <b>
                  {statuses[e.status]} · {when(e.created)}
                </b>
                <span>{e.summary}</span>
                {e.deposit && (
                  <small>
                    {t('Deposit', 'Acompte')} · {e.deposit.amount / 100} {e.deposit.currency} ·{' '}
                    {detail.orders.find((o) => o.step === e.id)?.status || t('Not received', 'Non reçu')}
                  </small>
                )}
                {e.contact && <span>{e.contact}</span>}
                {['new', 'accepted'].includes(e.status) && (
                  <div className="row wrap">
                    {(['accepted', 'done', 'cancelled'] as const).map((s) =>
                      s === e.status ? null : (
                        <Button
                          disabled={busy}
                          tone={s === 'cancelled' ? 'danger' : 'quiet'}
                          key={s}
                          onClick={() => {
                            if (
                              confirm(
                                t('Update this request?', 'Mettre à jour cette demande ?') +
                                  ' ' +
                                  statuses[s],
                              )
                            )
                              void act('statusChange', { entry: e.id, status: s })
                          }}
                        >
                          {statuses[s]}
                        </Button>
                      ),
                    )}
                  </div>
                )}
              </div>
            ))}
            {!!detail.orders.length && (
              <details>
                <summary>{t('Payments & subscriptions', 'Paiements et abonnements')}</summary>
                {detail.orders.map((o, i) => (
                  <div className="item" key={i}>
                    {o.created && when(o.created)} · {o.currency === 'XTR' ? o.amount : o.amount / 100}{' '}
                    {o.currency} · {o.status} {o.expires && '→ ' + when(o.expires)}
                  </div>
                ))}
              </details>
            )}
            <details open={p.human}>
              <summary>
                {t('Recorded interactions', 'Interactions enregistrées')} · {detail.interactions.length}
              </summary>
              {detail.interactions.map((e, i) => (
                <div className="item" key={i}>
                  <small>
                    {when(e.created)} · {e.kind}
                  </small>
                  <p>{e.data}</p>
                </div>
              ))}
            </details>
            <small>
              {t(
                'Up to 100 recent records per section. Customers control updates with /updates.',
                '100 entrées récentes par rubrique. Le client gère ses préférences avec /updates.',
              )}
            </small>
            <Button
              disabled={busy}
              tone="danger"
              onClick={() => {
                if (
                  confirm(
                    t(
                      'Erase this profile, messages and upcoming bookings? Payment records are retained.',
                      'Effacer ce profil, les messages et les rendez-vous à venir ? Les paiements sont conservés.',
                    ),
                  )
                )
                  void act('forget')
              }}
            >
              {t('Erase customer data', 'Effacer les données du client')}
            </Button>
          </>
        ) : rows.length ? (
          <>
            <div className="row wrap">
              <input
                type="search"
                aria-label={t('Filter customers', 'Filtrer les clients')}
                value={query}
                onChange={(e) => search(e.target.value)}
                placeholder={t('Chat ID or tag', 'Identifiant ou étiquette')}
              />
              <Picker
                value={segment}
                label={t('Group', 'Groupe')}
                onChange={filter}
                options={[
                  { value: 'all', label: t('Everyone', 'Tous') },
                  { value: 'human', label: t('Team inbox', 'Équipe') },
                  { value: 'consent', label: t('Opted in', 'Inscrits aux messages') },
                ]}
              />
            </div>
            {visible.slice(0, limit).map((r) => (
              <button
                type="button"
                className="crPerson"
                key={r.chat}
                disabled={busy}
                onClick={() => act('contact', { chat: r.chat })}
              >
                <b>
                  {r.chat}
                  {r.human ? ' · ' + t('Team', 'Équipe') : ''}
                </b>
                <small>{r.tags.join(' · ') || (r.updated && when(r.updated))}</small> →
              </button>
            ))}
            {!visible.length && <small>{t('No match.', 'Aucun résultat.')}</small>}
            {visible.length > limit && (
              <Button onClick={() => more(limit + 25)}>{t('See more', 'Voir plus')}</Button>
            )}
          </>
        ) : (
          !busy && (
            <small>
              {t(
                'When someone starts your bot, their requests and orders will appear here.',
                'Dès le premier échange avec votre bot, retrouvez ici les demandes et les commandes.',
              )}
            </small>
          )
        )}
      </div>
    </Section>
  )
}

export function Automations({
  flow,
  change,
  fr,
}: {
  flow: Flow
  change: (flow: Flow) => void
  fr: boolean
}) {
  const t = tFor(fr),
    items = flow.followups || [],
    options = {
      welcome: t('After opt-in', 'Après inscription'),
      cart: t('Inactive cart', 'Panier abandonné'),
      order: t('Order placed', 'Commande passée'),
      appointment: t('Before appointment', 'Avant le rendez-vous'),
      renewal: t('Before access expires', 'Avant expiration'),
      expiry: t('After access expires', 'Après expiration'),
      scheduled: t('Specific time', 'Heure précise'),
      external: t('Incoming event', 'Événement entrant'),
    }
  function update(rows: Followup[]) {
    change({ ...flow, followups: rows.length ? rows : undefined })
  }
  return (
    <details className="crConfig">
      <summary>
        {t('Automated messages', 'Messages automatiques')} · {items.length}
      </summary>
      <div className="stack">
        <small>
          {t(
            'Only for subscribers via /updates. Stop with /unsubscribe. Leave the tag empty for all subscribers. Add a second delay to build a sequence.',
            'Uniquement sur inscription via /updates. Arrêt avec /unsubscribe. Sans étiquette, tous les inscrits sont concernés. Ajoutez un deuxième délai pour créer une séquence.',
          )}
        </small>
        {items.map((r, i) => {
          const patch = (data: Partial<Followup>) =>
            update(items.map((x) => (x.id === r.id ? { ...x, ...data } : x)))
          const d = new Date(r.at)
          return (
            <div key={r.id} className="stack item">
              <Picker
                label={t('Trigger', 'Déclencheur')}
                value={r.event}
                onChange={(event) =>
                  patch({
                    event: event as Followup['event'],
                    percent: undefined,
                    delay: event === 'scheduled' ? 0 : r.delay,
                    at: event === 'scheduled' ? Date.now() + 3600000 : 0,
                  })
                }
                options={Object.entries(options).map(([value, label]) => ({ value, label }))}
              />
              {r.event === 'scheduled' ? (
                <Field
                  title={
                    t('Your time', 'Heure locale') +
                    ' · ' +
                    Intl.DateTimeFormat().resolvedOptions().timeZone
                  }
                >
                  <input
                    type="datetime-local"
                    value={
                      r.at
                        ? new Date(r.at - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
                        : ''
                    }
                    onChange={(e) => patch({ at: new Date(e.target.value).getTime() || 0 })}
                  />
                </Field>
              ) : (
                <Field title={t('Delay in minutes', 'Délai en minutes')}>
                  <input
                    type="number"
                    value={r.delay}
                    min={0}
                    max={43200}
                    onChange={(e) => patch({ delay: Number(e.target.value) })}
                  />
                </Field>
              )}
              {r.event === 'cart' && (
                <Field
                  title={t(
                    'Personal discount (%) · valid for 7 days, 0 to skip',
                    'Remise personnelle (%) · valable 7 jours, 0 pour ignorer',
                  )}
                >
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={r.percent || 0}
                    onChange={(e) => patch({ percent: Number(e.target.value) || undefined })}
                  />
                </Field>
              )}
              <Field title={t('Customer tag (optional)', 'Étiquette client (facultative)')}>
                <input value={r.tag} maxLength={35} onChange={(e) => patch({ tag: e.target.value })} />
              </Field>
              <Field title={t('Message', 'Message')}>
                <textarea
                  maxLength={1200}
                  value={r.text}
                  onChange={(e) => patch({ text: e.target.value })}
                />
              </Field>
              <Button onClick={() => update(items.filter((_, n) => n !== i))}>
                {t('Remove', 'Retirer')}
              </Button>
            </div>
          )
        })}
        <Button
          disabled={items.length >= 16}
          onClick={() =>
            update([
              ...items,
              {
                id: crypto.randomUUID(),
                event: 'welcome',
                at: 0,
                tag: '',
                delay: 5,
                text: t('Thanks for joining!', 'Merci pour votre inscription !'),
              },
            ])
          }
        >
          {t('Add message', 'Ajouter un message')}
        </Button>
      </div>
    </details>
  )
}
