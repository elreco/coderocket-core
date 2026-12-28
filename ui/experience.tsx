import {
  connectors,
  type Step,
  type Catalog,
  type Calendar,
  friendly,
  sampleCalendar,
  sampleStore,
} from '../engine'
import { Button, Field, IconButton } from './kit'
import { Picker, connectionOptions } from './controls'
import { Trash2, Plus, CalendarDays, ShoppingBag } from 'lucide-react'
import { tFor } from './common'
export function Options({ s, fr, update }: { s: Step; fr: boolean; update: (v: Step) => void }) {
  const t = tFor(fr),
    c = s.calendar,
    a = s.store
  const setC = (d: Partial<Calendar>) => update({ ...s, calendar: { ...c!, ...d } })
  const setS = (d: Partial<Catalog>) => update({ ...s, store: { ...a!, ...d } })
  const txt = (label: string, value: string, set: (v: string) => void, max = 56, type = 'text') => (
    <Field title={label}>
      <input type={type} value={value} maxLength={max} onChange={(e) => set(e.target.value)} />
    </Field>
  )
  const num = (
    label: string,
    value: number,
    set: (n: number) => void,
    min = 0,
    max = 999999,
    step = 1,
  ) => (
    <Field title={label}>
      <input
        type="number"
        step={step}
        min={min}
        max={max}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => set(e.target.valueAsNumber)}
      />
    </Field>
  )
  const choice = (
    name: string,
    value: string,
    values: string[],
    onChange: (v: string) => void,
    labels?: string[],
  ) => (
    <div className="stack">
      <b>{name}</b>
      <Picker
        label={name}
        value={value}
        options={values.map((v, i) => ({ label: labels?.[i] || v, value: v }))}
        onChange={onChange}
      />
    </div>
  )
  const remove = (fn: () => void, label: string) => (
    <IconButton label={t('Remove ', 'Supprimer ') + label} onClick={fn}>
      <Trash2 size={16} />
    </IconButton>
  )
  return (
    <>
      {(c || a) && (
        <details className="crConfig">
          <summary>{t('Team notifications', 'Notifications de l’équipe')}</summary>
          <div className="stack">
            <small>
              {t(
                'Send requests and contact details to your private destination. Set up credentials under Connections.',
                'Transmettez les demandes et coordonnées à votre destination privée. Configurez les accès dans Connexions.',
              )}
            </small>
            <Picker
              value={s.notify || 'none'}
              label={t('Notify', 'Prévenir')}
              options={[
                { label: t('Studio only', 'Studio uniquement'), value: 'none' },
                ...connectionOptions(connectors, fr),
              ]}
              onChange={(v) => update({ ...s, notify: connectors.find((x) => x === v) })}
            />
            {c && (
              <>
                <Button
                  type="button"
                  aria-pressed={!!s.sync}
                  onClick={() => update({ ...s, sync: !s.sync })}
                >
                  Google Calendar · {s.sync ? t('On', 'Actif') : t('Off', 'Inactif')}
                </Button>
                <small>
                  {t(
                    'One-way sync. Manage availability here. Events added manually in Google do not block slots.',
                    'Synchronisation vers Google. Gérez les disponibilités ici. Les événements ajoutés dans Google ne bloquent pas de créneau.',
                  )}
                </small>
              </>
            )}
          </div>
        </details>
      )}
      {[
        'reply',
        'support',
        'member',
        'channel',
        'shop',
        'deal',
        'referral',
        'lead',
        'booking',
        'forward',
        'contest',
      ].includes(s.kind) && (
        <Field title={t('Menu button', 'Bouton du menu')}>
          <input
            maxLength={56}
            placeholder={friendly({ ...s, button: undefined }, fr)}
            value={s.button || ''}
            onChange={(e) => update({ ...s, button: e.target.value || undefined })}
          />
        </Field>
      )}
      {['reply', 'deal'].includes(s.kind) && (
        <details className="crConfig">
          <summary>{t('Photos, videos or documents', 'Photos, vidéos ou documents')}</summary>
          <p>
            {t(
              'Use public HTTPS links without tracking parameters. Documents need their own album.',
              'Utilisez des liens HTTPS publics sans paramètres. Regroupez les documents dans un album séparé.',
            )}
          </p>
          {s.media?.map((v, i) => (
            <div className="stack" key={i}>
              {choice(t('Format', 'Format'), v.type, ['photo', 'video', 'document'], (type) =>
                update({
                  ...s,
                  media: s.media!.map((m, n) => (n === i ? { ...m, type: type as typeof v.type } : m)),
                }),
              )}
              {txt(
                'URL',
                v.url,
                (url) => update({ ...s, media: s.media!.map((m, n) => (n === i ? { ...m, url } : m)) }),
                512,
                'url',
              )}
              {remove(
                () =>
                  update({
                    ...s,
                    media: s.media!.length === 1 ? undefined : s.media!.filter((_, n) => n !== i),
                  }),
                v.type,
              )}
            </div>
          ))}
          {(s.media?.length || 0) < 10 && (
            <Button
              onClick={() => update({ ...s, media: [...(s.media || []), { type: 'photo', url: '' }] })}
            >
              <Plus />
              {t('Add media', 'Ajouter un média')}
            </Button>
          )}
        </details>
      )}
      {!a &&
        !c &&
        !s.questions &&
        !s.requires &&
        !s.meter &&
        (s.kind === 'booking' || s.kind === 'lead') && (
          <Button
            onClick={() =>
              update({
                ...s,
                ...(s.kind === 'lead'
                  ? { store: sampleStore(fr, false) }
                  : {
                      calendar: sampleCalendar(fr),
                      text:
                        s.text.replace('{text}', '').replace(/[ ·]+$/, '') ||
                        t('Booking confirmed', 'Réservation confirmée'),
                    }),
              })
            }
          >
            {s.kind === 'lead' ? (
              <>
                <ShoppingBag />
                {t('Create a catalog with sample products', 'Créer un catalogue avec des exemples')}
              </>
            ) : (
              <>
                <CalendarDays />
                {t('Set up a calendar with sample hours', 'Configurer un calendrier avec des exemples')}
              </>
            )}
          </Button>
        )}
      {c && (
        <div className="stack crConfig">
          <b>{t('Services and duration', 'Prestations et durée')}</b>
          {c.services.map((v, i) => (
            <div className="crManageRow" key={i}>
              {txt(t('Service', 'Prestation'), v.name, (name) =>
                setC({ services: c.services.map((x, j) => (j === i ? { ...v, name } : x)) }),
              )}
              {num(
                'Minutes',
                v.minutes,
                (minutes) =>
                  setC({ services: c.services.map((x, j) => (j === i ? { ...v, minutes } : x)) }),
                10,
                480,
              )}
              {c.services.length > 1 &&
                remove(() => setC({ services: c.services.filter((_, j) => j !== i) }), v.name)}
            </div>
          ))}
          {c.services.length < 12 && (
            <Button onClick={() => setC({ services: [...c.services, { name: '', minutes: 30 }] })}>
              <Plus />
              {t('Add a service', 'Ajouter une prestation')}
            </Button>
          )}
          <details open>
            <summary>{t('People and availability', 'Équipe et disponibilités')}</summary>
            {c.people.map((person, i) => (
              <div key={i} className="row">
                {txt(t('Team member', 'Intervenant'), person, (v) =>
                  setC({ people: c.people.map((x, k) => (k === i ? v : x)) }),
                )}
                {c.people.length > 1 &&
                  remove(() => setC({ people: c.people.filter((_, j) => i !== j) }), person)}
              </div>
            ))}
            {c.people.length < 12 && (
              <Button onClick={() => setC({ people: [...c.people, ''] })}>
                <Plus />
                {t('Add a team member', 'Ajouter un intervenant')}
              </Button>
            )}
            {c.deposit ? (
              <div className="crConfig stack">
                <b>{t('On-site service deposit', 'Acompte sur place')}</b>
                {choice(t('Currency', 'Devise'), c.deposit.currency, ['EUR', 'USD', 'GBP'], (currency) =>
                  setC({ deposit: { ...c.deposit!, currency: currency as 'EUR' | 'USD' | 'GBP' } }),
                )}
                {num(
                  t('Amount in cents', 'Montant en centimes'),
                  c.deposit.amount,
                  (amount) => setC({ deposit: { ...c.deposit!, amount } }),
                  100,
                  9999999,
                )}
                {txt(
                  t('Cancellation and refund terms', 'Conditions d’annulation et de remboursement'),
                  c.deposit.terms,
                  (terms) => setC({ deposit: { ...c.deposit!, terms } }),
                  480,
                )}
                <small>
                  {t(
                    'Offered after booking. The slot stays reserved even if unpaid. Match the booking ID in Payments. Refunds are handled by your provider.',
                    'Proposé après réservation. Le créneau reste réservé sans paiement. Rapprochez l’identifiant avec les paiements. Remboursements chez votre prestataire.',
                  )}
                </small>
                <Button onClick={() => setC({ deposit: undefined })}>
                  {t('Remove deposit', 'Retirer l’acompte')}
                </Button>
              </div>
            ) : (
              <details>
                <summary>
                  {t('Deposit for in-person services', 'Acompte pour prestations en présentiel')}
                </summary>
                <p>
                  {t(
                    'Physical services only. Never for digital goods, online classes or access. Connect a BotFather payment provider and support first.',
                    'Services physiques uniquement. Interdit pour les contenus numériques, cours en ligne ou accès. Connectez un prestataire BotFather et une assistance.',
                  )}
                </p>
                <Button
                  onClick={() =>
                    setC({ deposit: { onsite: true, currency: 'EUR', amount: 1000, terms: '' } })
                  }
                >
                  {t('I provide an in-person service', 'Je propose un service en présentiel')}
                </Button>
              </details>
            )}
            {txt(t('Time zone', 'Fuseau horaire'), c.zone, (zone) => setC({ zone }), 64)}
            <small>
              {t(
                'Use a city such as Europe/London. Times follow daylight saving changes.',
                'Exemple : Europe/Paris. Les heures suivent les changements de saison.',
              )}
            </small>
            <div className="crDays">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <button
                  type="button"
                  key={d}
                  aria-pressed={c.days.includes(d)}
                  onClick={() =>
                    setC({ days: c.days.includes(d) ? c.days.filter((n) => n !== d) : [...c.days, d] })
                  }
                >
                  {
                    (fr
                      ? ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam']
                      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])[d]
                  }
                </button>
              ))}
            </div>
            <div className="crPair">
              {txt(t('Opens', 'Ouverture'), c.open, (open) => setC({ open }), 5, 'time')}
              {txt(t('Closes', 'Fermeture'), c.close, (close) => setC({ close }), 5, 'time')}
              {num(
                t('Interval (min)', 'Intervalle (min)'),
                c.interval,
                (interval) => setC({ interval }),
                10,
                240,
              )}
              {num(
                t('Days ahead', 'Jours ouverts à la réservation'),
                c.horizon,
                (horizon) => setC({ horizon }),
                1,
                60,
              )}
              {num(
                t('Reminder (min before, 0 off)', 'Rappel (min avant, 0 désactive)'),
                c.reminder,
                (reminder) => setC({ reminder }),
                0,
                10080,
              )}
              {txt(
                t('Block a date', 'Fermer une date'),
                '',
                (v) => v && setC({ closed: [...new Set([...c.closed, v])] }),
                10,
                'date',
              )}
            </div>
            {c.closed.map((v) => (
              <Button key={v} onClick={() => setC({ closed: c.closed.filter((x) => x !== v) })}>
                {v} ×
              </Button>
            ))}
          </details>
        </div>
      )}
      {a && (
        <div className="stack crConfig">
          <b>{t('Physical goods · pay on handover', 'Produits physiques · paiement à la remise')}</b>
          <small>
            {t(
              'Use a Stars offer for any digital goods. Stock is your initial quantity plus restocks. Confirmed orders are deducted automatically.',
              'Pour le numérique, utilisez une offre Stars. Stock initial et réassorts cumulés. Les commandes sont déduites automatiquement.',
            )}
          </small>
          <div className="crPair">
            {choice(
              t('Currency', 'Devise'),
              a.currency,
              ['EUR', 'USD', 'GBP', 'CAD', 'AUD', 'CHF', 'INR', 'BRL', 'AED'],
              (v) => setS({ currency: v as Catalog['currency'] }),
            )}
            {choice(
              t('Fulfilment', 'Remise'),
              a.fulfilment,
              ['pickup', 'delivery', 'both'],
              (v) => setS({ fulfilment: v as Catalog['fulfilment'] }),
              fr ? ['Retrait', 'Livraison', 'Les deux'] : ['Pickup', 'Delivery', 'Both'],
            )}
            {a.fulfilment !== 'pickup' &&
              num(
                t('Delivery fee', 'Frais de livraison') + ' · ' + a.currency,
                a.delivery / 100,
                (n) => setS({ delivery: Math.round(n * 100) }),
                0,
                10000,
                0.01,
              )}
          </div>
          {a.products.map((p, i) => {
            const set = (v: Partial<typeof p>) =>
              setS({ products: a.products.map((x) => (x.id === p.id ? { ...p, ...v } : x)) })
            return (
              <details key={p.id} open={!p.name || undefined}>
                <summary>
                  {p.name || t('New product', 'Nouvel article')} {p.variant} ·{' '}
                  {(p.price / 100).toFixed(2)} {a.currency}
                </summary>
                <div className="crPair">
                  {txt(t('Product', 'Produit'), p.name, (name) => set({ name }))}
                  {txt(t('Category', 'Catégorie'), p.category, (category) => set({ category }))}
                  {txt(t('Variant', 'Variante'), p.variant, (variant) => set({ variant }), 36)}
                  {num(
                    t('Unit price', 'Prix unitaire'),
                    p.price / 100,
                    (v) => set({ price: Math.round(v * 100) }),
                    0.01,
                    99999.99,
                    0.01,
                  )}
                  {num('Stock', p.stock, (stock) => set({ stock }))}
                  {num(t('Sale (%)', 'Remise (%)'), p.sale, (sale) => set({ sale }), 0, 99)}
                </div>
                {txt('Description', p.description, (description) => set({ description }), 300)}
                {txt(
                  'Photo · HTTPS',
                  p.photo || '',
                  (url) => set({ photo: url || undefined }),
                  512,
                  'url',
                )}
                <div className="row">
                  {a.products.length < 48 && (
                    <Button
                      onClick={() =>
                        setS({
                          products: [
                            ...a.products,
                            { ...p, variant: '', name: '', id: crypto.randomUUID() },
                          ],
                        })
                      }
                    >
                      {t('New variant', 'Nouvelle variante')}
                    </Button>
                  )}
                  {a.products.length > 1 &&
                    remove(() => setS({ products: a.products.filter((_, n) => n !== i) }), p.name)}
                </div>
              </details>
            )
          })}
          {a.products.length < 48 && (
            <Button
              onClick={() =>
                setS({
                  products: [
                    ...a.products,
                    {
                      id: crypto.randomUUID(),
                      category: a.products[0].category,
                      price: 100,
                      name: '',
                      description: '',
                      variant: '',
                      stock: 1,
                      sale: 0,
                    },
                  ],
                })
              }
            >
              <Plus />
              {t('Add a product', 'Ajouter un article')}
            </Button>
          )}
          {a.loyalty ? (
            <div className="crManageRow">
              {num(
                t('Completed orders', 'Commandes terminées'),
                a.loyalty.orders,
                (orders) => setS({ loyalty: { ...a.loyalty!, orders } }),
                1,
                1000,
              )}
              {num(
                t('Loyalty discount (%)', 'Remise fidélité (%)'),
                a.loyalty.percent,
                (percent) => setS({ loyalty: { ...a.loyalty!, percent } }),
                1,
                99,
              )}
              {remove(() => setS({ loyalty: undefined }), 'loyalty')}
            </div>
          ) : (
            <Button onClick={() => setS({ loyalty: { orders: 3, percent: 10 } })}>
              {t('Reward repeat customers', 'Récompenser les clients fidèles')}
            </Button>
          )}
          {a.loyalty && (
            <small>
              {t(
                'Applies to future purchases once the threshold is met. Only the better of loyalty and coupon discounts applies.',
                'Sur les achats suivants, une fois le seuil atteint. Seule la meilleure remise entre fidélité et coupon est retenue.',
              )}
            </small>
          )}
          {a.coupon ? (
            <div className="crManageRow">
              {txt(
                t('Promo code', 'Code promo'),
                a.coupon.code,
                (v) => setS({ coupon: { ...a.coupon!, code: v.toUpperCase() } }),
                20,
              )}
              {num(
                t('Discount (%)', 'Réduction (%)'),
                a.coupon.percent,
                (percent) => setS({ coupon: { ...a.coupon!, percent } }),
                1,
                99,
              )}
              {remove(() => setS({ coupon: undefined }), 'coupon')}
            </div>
          ) : (
            <Button onClick={() => setS({ coupon: { code: 'HELLO', percent: 10 } })}>
              {t('Add a promo code', 'Ajouter un code promo')}
            </Button>
          )}
        </div>
      )}
    </>
  )
}
