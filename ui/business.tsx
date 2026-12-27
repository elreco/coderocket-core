import { useState } from 'react'
import {
  ArrowRight,
  BadgePercent,
  Bot,
  ChevronDown,
  Coins,
  KeyRound,
  RefreshCw,
  ShoppingBag,
  Store,
  Trash2,
  Wallet,
  X,
} from 'lucide-react'
import {
  block,
  canRestrict,
  canUnlock,
  currency,
  label,
  localProposal,
  maxSteps,
  moneyText,
  priceLine,
  proposal,
  quote,
  scenario,
  sells,
  type Flow,
  type Offer,
  type Proposal,
  type Step,
} from '../engine'
import { api, tFor } from './common'
import { Picker } from './controls'
import { Button, Field, IconButton, Tabs } from './kit'
import { Sales, type SalesProps } from './sales'
import { containsCredential } from '../lib/credentials'

type Model = 'subscription' | 'purchase' | 'credits' | 'physical'
type Inputs = {
  flow: Flow
  change: (f: Flow) => void
  fr: boolean
  attempt: (fn: () => Promise<any>) => void
  model?: string
  sales?: SalesProps
}
function NumberBox({
  title,
  n,
  update,
  min = 1,
  max = 1000000,
  optional = false,
}: {
  title: string
  n?: number
  update: (n: number) => void
  min?: number
  max?: number
  optional?: boolean
}) {
  return (
    <Field title={title}>
      <input
        type="number"
        step={1}
        min={min}
        max={max}
        inputMode="numeric"
        placeholder={optional ? '—' : undefined}
        value={n || ''}
        onChange={(e) => update(Number(e.target.value))}
      />
    </Field>
  )
}
export function lockStep(s: Step, requires?: string) {
  const next = { ...s }
  if (requires) next.requires = requires
  else delete next.requires
  if (next.meter) {
    if (next.meter.daily) next.meter = { daily: next.meter.daily }
    else delete next.meter
  }
  return next
}
function newOffer(flow: Flow, model: Model, plan?: Proposal) {
  const s: Step = block(model === 'subscription' ? 'member' : 'shop', flow.locale)
  const fr = flow.locale === 'fr',
    base = { subscription: '/premium', purchase: '/buy', credits: '/credits', physical: '/pickup' }[
      model
    ]
  let key = base,
    i = 1
  while (flow.steps.some((x) => x.key.toLowerCase() === key)) key = base + '_' + ++i
  s.key = key
  s.amount = plan?.amount || (model === 'physical' ? 1500 : 100)
  if (model === 'physical')
    s.offer = { pickup: { currency: 'EUR', item: fr ? 'Retrait en boutique' : 'In-store pickup' } }
  if (model === 'credits') s.offer = { credits: plan?.credits || 20 }
  if (model === 'subscription' && plan?.trialDays) s.offer = { trialDays: plan.trialDays }
  s.text = fr ? 'Merci pour votre achat !' : 'Thanks for your purchase!'
  return s
}
const without = (s: Step, other: Partial<Offer>) => {
  const offer = { ...s.offer, ...other }
  for (const key of Object.keys(offer) as (keyof Offer)[])
    if (offer[key] === undefined) delete offer[key]
  const next = { ...s, offer } as Step
  if (!Object.keys(offer).length) delete next.offer
  return next
}
export function Monetization({ flow, change, fr, attempt, model, sales }: Inputs) {
  const t = tFor(fr),
    steps = flow.steps,
    offers = steps.filter(sells),
    eligible = steps.filter((s) => canRestrict(s.kind))
  const [view, setView] = useState('offers'),
    [current, setCurrent] = useState(offers[0]?.id),
    [coach, setCoach] = useState(false),
    [goal, setGoal] = useState(''),
    [suggestion, setIdea] = useState<Proposal & { draft: Flow; prompt: string }>(),
    [pending, setPending] = useState(false),
    [confirm, ask] = useState('')
  const idea = suggestion?.draft === flow && suggestion.prompt === goal ? suggestion : undefined
  const s = offers.find((x) => x.id === current) ?? offers[0]
  const set = (step: Step) => change({ ...flow, steps: steps.map((x) => (x.id === step.id ? step : x)) })
  const config = (v: Partial<Offer>) => set(without(s, v))
  const amount = (x: Step) => moneyText(x.amount, currency(x), fr)
  const models = [
    [
      'subscription',
      t('Subscription', 'Abonnement'),
      t('30 days · Stars', '30 jours · Stars'),
      RefreshCw,
    ],
    [
      'purchase',
      t('Digital product', 'Produit numérique'),
      t('One-time · Stars', 'Achat unique · Stars'),
      ShoppingBag,
    ],
    ['credits', t('Credit pack', 'Pack de crédits'), t('Pay per use', 'À la consommation'), Coins],
    ['physical', t('In person', 'Sur place'), t('Pickup · Provider', 'Retrait · Prestataire'), Store],
  ] as const
  const add = (kind: Model, plan?: Proposal) => {
    if (steps.length >= maxSteps) return
    const offer = newOffer(flow, kind, plan)
    const next = steps.map((x, i) => {
      if (!plan || i !== plan.index || !canRestrict(x.kind) || x.requires) return x
      const gated = lockStep(x, offer.id)
      if (plan.free && (!gated.meter?.daily || plan.free < gated.meter.daily))
        gated.meter = { ...gated.meter, free: plan.free }
      if (x.key.startsWith('/')) offer.text += ' ' + t('Try ', 'Essayez ') + x.key
      return gated
    })
    change({ ...flow, steps: [...next, offer] })
    setCurrent(offer.id)
    setView('offers')
    setIdea(undefined)
    setCoach(false)
    ask('')
  }
  const recommend = () =>
    attempt(async () => {
      if (containsCredential([flow, goal])) throw Error('credential')
      setPending(true)
      try {
        const r = sales?.revenue
        const stats = r && {
          visitors: r.visitors,
          checkouts: r.checkouts,
          buyers: r.buyers,
          trials: r.trials,
          subscribers: r.subscribers,
        }
        const aiFlow = {
          ...flow,
          name: 'Bot',
          welcome: '-',
          steps: steps.map((v) => ({
            ...v,
            text: '-',
            questions: undefined,
            offer: v.offer ? { ...v.offer, terms: undefined, promo: undefined } : undefined,
          })),
        }
        const result =
          model === 'Local'
            ? localProposal(flow, stats)
            : proposal.parse(
                await api('generate', {
                  prompt: goal.trim() || 'Suggest one test for this bot',
                  locale: flow.locale,
                  provider: model,
                  advice: true,
                  flow: aiFlow,
                  stats,
                }),
              )
        setIdea({ ...result, draft: flow, prompt: goal })
      } finally {
        setPending(false)
      }
    })
  const advice = {
    sample: t(
      'Give visitors a useful sample before asking them to pay. Compare how often they open an invoice.',
      'Proposez un exemple gratuit avant l’achat. Comparez les demandes de facture.',
    ),
    pricing: t(
      'Test one price change at a time and compare purchases after refunds.',
      'Testez un seul changement de prix à la fois et comparez les achats après remboursements.',
    ),
    onboarding: t(
      'Show the upgrade command after the first useful reply. Track how many chats request an invoice.',
      'Présentez la commande d’achat après la première réponse utile. Suivez les demandes de facture.',
    ),
    referrals: t(
      'Try an invitation command and compare attributed sales with partner costs.',
      'Testez une commande d’invitation et comparez les ventes attribuées au coût du parrainage.',
    ),
    retention: t(
      'Ask customers why they renew. Compare renewals and refunds before changing the offer.',
      'Demandez aux clients pourquoi ils renouvellent. Comparez les renouvellements et remboursements avant de modifier l’offre.',
    ),
  }
  const activeOffer = offers.some((x) => x.id === s?.id)
  const promo = s?.offer?.promo,
    pickup = s?.offer?.pickup
  const protectedBy = steps.filter((x) => x.requires === s?.id && s)
  return (
    <div className="surface stack biz">
      <div className="bizHeader">
        <div className="bizRow">
          <span className="bizMark">
            <Wallet size={21} />
          </span>
          <Button aria-expanded={coach} onClick={() => setCoach(!coach)}>
            <Bot size={16} />
            {model === 'Local' ? t('Ideas', 'Idées') : t('Ask AI', 'Conseil IA')}
          </Button>
        </div>
        <h3>{t('Monetization Center', 'Centre de monétisation')}</h3>
        <p>
          {t(
            'Keep your bot free or charge for selected features. You receive payments directly.',
            'Gardez votre bot gratuit ou vendez certaines fonctionnalités. Vous encaissez directement.',
          )}
        </p>
      </div>
      {coach && (
        <section className="bizBox stack">
          <div className="bizRow">
            <b>
              {model === 'Local'
                ? t('Offline suggestions', 'Suggestions hors ligne')
                : 'AI Business Builder'}
            </b>
            <IconButton label={t('Close', 'Fermer')} onClick={() => setCoach(false)}>
              <X />
            </IconButton>
          </div>
          {model !== 'Local' && (
            <>
              <Field title={t('What would you like to improve?', 'Quel est votre objectif ?')}>
                <textarea
                  rows={2}
                  placeholder={t(
                    'Let users try my assistant before buying credits…',
                    'Laisser tester mon assistant avant de vendre des crédits…',
                  )}
                  maxLength={1500}
                  value={goal}
                  onChange={(e) => {
                    setGoal(e.target.value)
                    setIdea(undefined)
                  }}
                />
              </Field>
              <small>
                {t(
                  'Uses your goal, block types, pricing and aggregate counts when available. No customer list or chat history.',
                  'Utilise votre objectif, les types de blocs, les prix et les compteurs disponibles. Aucun fichier client ni historique de conversation.',
                )}
              </small>
            </>
          )}
          <Button tone="ink" disabled={pending} onClick={recommend}>
            {pending ? t('Thinking…', 'Analyse…') : t('Suggest an experiment', 'Proposer un test')}
            <ArrowRight size={15} />
          </Button>
          {idea && (
            <div className="bizResult stack" role="status">
              <b>
                {idea.model === 'free'
                  ? t('Keep it free', 'Restez gratuit')
                  : models.find((m) => m[0] === idea.model)?.[1] + ' · ' + moneyText(idea.amount)}
              </b>
              {idea.model !== 'free' && (
                <span>
                  {label(steps[idea.index].kind, flow.locale)} ·{' '}
                  {idea.model === 'credits'
                    ? idea.credits + t(' credits', ' crédits')
                    : idea.model === 'subscription'
                      ? t('Every 30 days', 'Tous les 30 jours')
                      : t('One payment', 'Paiement unique')}
                  {idea.free > 0 ? ' · ' + idea.free + t(' free per day', ' gratuits par jour') : ''}
                  {idea.trialDays > 0 && idea.model === 'subscription'
                    ? ' · ' + idea.trialDays + t(' trial days', ' jours d’essai')
                    : ''}
                </span>
              )}
              <p>{advice[idea.experiment]}</p>
              {idea.model !== 'free' && (
                <Button
                  disabled={steps.length >= maxSteps}
                  onClick={() => add(idea.model as Model, idea)}
                >
                  {t('Apply to draft', 'Appliquer au brouillon')}
                </Button>
              )}
              <small>
                {t(
                  'A hypothesis to test. Revenue is not guaranteed.',
                  'Une hypothèse à tester. Aucun revenu garanti.',
                )}
              </small>
            </div>
          )}
        </section>
      )}
      <Tabs
        name={t('Monetization', 'Monétisation')}
        items={[
          ['offers', t('Offers', 'Offres')],
          ['access', t('Access', 'Accès')],
          ['sales', t('Sales', 'Ventes')],
        ]}
        selected={view}
        onSelect={(v) => {
          setView(v)
          ask('')
        }}
      />
      {view === 'offers' && (
        <>
          <h4>{t('Add an offer', 'Ajouter une offre')}</h4>
          <div className="bizKinds">
            {models.map(([k, title, hint, Icon]) => (
              <button
                type="button"
                className={'bizKind ' + k}
                key={k}
                onClick={() => add(k)}
                disabled={steps.length >= maxSteps}
              >
                <Icon size={20} />
                <span>
                  <b>{title}</b>
                  <small>{hint}</small>
                </span>
              </button>
            ))}
          </div>
          {flow.steps.some((x) => x.kind === 'channel') && (
            <small>
              {t(
                'Telegram manages paid channel links. Edit them in the visual editor. Their transactions are not included below.',
                'Telegram gère les liens de canaux payants. Modifiez-les dans l’éditeur visuel. Leurs transactions sont exclues du tableau.',
              )}
            </small>
          )}
          {activeOffer && (
            <section className="bizBox stack">
              <div className="bizRow">
                <b>
                  {t('Your offers', 'Vos offres')} · {offers.length}
                </b>
                <IconButton
                  label={t('Remove offer', 'Retirer l’offre')}
                  disabled={protectedBy.length > 0 || steps.length <= 1}
                  onClick={() => ask(s.id)}
                >
                  <Trash2 size={16} />
                </IconButton>
              </div>
              {confirm === s.id && (
                <div className="bizWarn stack">
                  <span>
                    {t(
                      'Remove from this draft? Active subscriptions will not be cancelled.',
                      'Retirer du brouillon ? Les abonnements en cours resteront actifs.',
                    )}
                  </span>
                  <div className="bizRow">
                    <Button onClick={() => ask('')}>{t('Back', 'Retour')}</Button>
                    <Button
                      tone="danger"
                      onClick={() => {
                        change({ ...flow, steps: steps.filter((v) => v.id !== s.id) })
                        ask('')
                      }}
                    >
                      {t('Remove offer', 'Retirer l’offre')}
                    </Button>
                  </div>
                </div>
              )}
              {offers.length > 1 && (
                <Picker
                  label={t('Choose offer', 'Choisir une offre')}
                  value={s.id}
                  onChange={(v) => {
                    setCurrent(v)
                    ask('')
                  }}
                  options={offers.map((o) => ({ value: o.id, label: o.key + ' · ' + amount(o) }))}
                />
              )}
              <div className="bizPreview">
                <b>{priceLine(s, fr)}</b>
                <small>
                  {pickup
                    ? t(
                        'In-person delivery only. No digital access.',
                        'Remise sur place uniquement. Aucun accès numérique.',
                      )
                    : s.kind === 'member'
                      ? t(
                          'Renews automatically until cancelled.',
                          'Renouvelé automatiquement jusqu’à résiliation.',
                        )
                      : t('One-time purchase', 'Achat ponctuel')}
                </small>
              </div>
              {pickup && (
                <>
                  <Field title={t('Item or on-site service', 'Produit ou prestation sur place')}>
                    <input
                      maxLength={32}
                      value={pickup.item}
                      onChange={(e) => config({ pickup: { ...pickup, item: e.target.value } })}
                    />
                  </Field>
                  <Picker
                    label={t('Currency', 'Devise')}
                    options={['EUR', 'GBP', 'USD'].map((v) => ({ label: v, value: v }))}
                    value={pickup.currency}
                    onChange={(v) =>
                      config({ pickup: { ...pickup, currency: v as typeof pickup.currency } })
                    }
                  />
                  <small>
                    {t(
                      'For physical delivery only. Connect your payment provider from BotFather. The receipt directs buyers to /paysupport for pickup.',
                      'Ventes physiques uniquement. Connectez le prestataire obtenu via BotFather. Le reçu renvoie vers /paysupport pour le retrait.',
                    )}
                  </small>
                </>
              )}
              <div className="bizFields">
                <Field title={t('Buy command', 'Commande d’achat')}>
                  <input
                    value={s.key}
                    maxLength={33}
                    onChange={(e) => set({ ...s, key: e.target.value.toLowerCase() })}
                  />
                </Field>
                <NumberBox
                  title={
                    pickup
                      ? t('Price in cents / pence', 'Prix en centimes / pence')
                      : t('Price in Stars', 'Prix en Stars')
                  }
                  n={s.amount}
                  max={pickup ? 99999999 : 10000}
                  min={pickup ? 100 : 1}
                  update={(v) => set({ ...s, amount: v })}
                />
                {s.kind === 'member' && (
                  <NumberBox
                    title={t('Free trial · days', 'Essai gratuit · jours')}
                    n={s.offer?.trialDays}
                    optional
                    max={365}
                    update={(n) => config({ trialDays: n || undefined })}
                  />
                )}
                {s.offer?.credits !== undefined && (
                  <NumberBox
                    title={t('Credits per pack', 'Crédits par pack')}
                    n={s.offer.credits}
                    update={(v) => config({ credits: v })}
                  />
                )}
              </div>
              {!pickup && !s.offer?.credits && (
                <Field title={t('Sent after payment', 'Envoyé après paiement')}>
                  <textarea
                    rows={2}
                    maxLength={2000}
                    value={s.text}
                    onChange={(e) => set({ ...s, text: e.target.value })}
                  />
                </Field>
              )}
              {!pickup && (
                <Button onClick={() => setView('access')}>
                  <KeyRound size={15} />
                  {protectedBy.length
                    ? t('Protected blocks', 'Blocs protégés') + ' · ' + protectedBy.length
                    : t('Choose premium features', 'Choisir les fonctionnalités premium')}{' '}
                  <ArrowRight size={15} />
                </Button>
              )}
              {!!s.offer?.credits && !protectedBy.length && (
                <small className="bizAlert">
                  {t(
                    'Connect at least one feature before selling credits.',
                    'Associez une fonctionnalité avant de vendre des crédits.',
                  )}
                </small>
              )}
              <details key={s.id}>
                <summary>
                  <BadgePercent size={17} /> {t('Promotions & referrals', 'Promotions et parrainages')}{' '}
                  <ChevronDown size={16} />
                </summary>
                <div className="bizDetail stack">
                  {promo ? (
                    <>
                      <div className="bizFields">
                        <Field title={t('Promo code', 'Code promo')}>
                          <input
                            value={promo.code}
                            maxLength={24}
                            onChange={(e) =>
                              config({ promo: { ...promo, code: e.target.value.toUpperCase() } })
                            }
                          />
                        </Field>
                        <NumberBox
                          title={t('Discount %', 'Réduction %')}
                          n={promo.percent}
                          max={99}
                          update={(percent) => config({ promo: { ...promo, percent } })}
                        />
                      </div>
                      <small>
                        {s.key} {promo.code} → {moneyText(quote(s, promo.code), currency(s), fr)}{' '}
                        {s.kind === 'member' && t('every renewal', 'à chaque renouvellement')}
                      </small>
                      <Button onClick={() => config({ promo: undefined })}>
                        {t('Remove code', 'Retirer le code')}
                      </Button>
                    </>
                  ) : (
                    <Button onClick={() => config({ promo: { code: 'WELCOME', percent: 10 } })}>
                      {t('Add promo code', 'Ajouter un code promo')}
                    </Button>
                  )}
                  <NumberBox
                    title={t('Referral share %', 'Part du parrain %')}
                    optional
                    n={s.offer?.commission}
                    max={100}
                    update={(commission) => config({ commission: commission || undefined })}
                  />
                  <small>
                    {t(
                      'First referral wins. Each confirmed sale records a share for manual settlement. Refunds are excluded.',
                      'Le premier parrain est retenu. Chaque vente confirmée enregistre une part à régler manuellement, hors remboursements.',
                    )}
                  </small>
                  {!!s.offer?.commission && !steps.some((x) => x.kind === 'referral') && (
                    <Button
                      disabled={steps.length >= maxSteps}
                      onClick={() =>
                        change({ ...flow, steps: [...steps, block('referral', flow.locale)] })
                      }
                    >
                      {t('Add referral link', 'Ajouter le lien de parrainage')}
                    </Button>
                  )}
                </div>
              </details>
              <Field title={t('Terms shown before payment', 'Conditions affichées avant paiement')}>
                <textarea
                  maxLength={600}
                  rows={2}
                  value={s.offer?.terms ?? ''}
                  placeholder={t('Delivery and refund terms…', 'Livraison et remboursements…')}
                  onChange={(e) => config({ terms: e.target.value || undefined })}
                />
              </Field>
              <small>
                {t(
                  'Set up /paysupport before launch. Test your offer with the simulator.',
                  'Configurez /paysupport avant publication. Testez votre offre dans le simulateur.',
                )}
              </small>
            </section>
          )}
        </>
      )}
      {view === 'access' && (
        <>
          <p>
            {t(
              'Choose who can use each block. Leave limits blank for unlimited access. Daily counters reset at 00:00 UTC.',
              'Choisissez les accès par bloc. Un champ vide signifie aucune limite. Remise à zéro quotidienne à 00 h UTC.',
            )}
          </p>
          {!eligible.length && (
            <small>
              {t(
                'Add a feature in the visual editor to protect it.',
                'Ajoutez une fonctionnalité dans l’éditeur visuel pour la protéger.',
              )}
            </small>
          )}
          {eligible.map((x, i) => {
            const gate = offers.find((o) => o.id === x.requires),
              title = label(x.kind, flow.locale) + ' · ' + (x.key || i + 1)
            const limit = (key: 'daily' | 'free' | 'cost', n: number) => {
              const meter = { ...x.meter }
              if (n) meter[key] = n
              else delete meter[key]
              const next = { ...x, meter } as Step
              if (!Object.keys(meter).length) delete next.meter
              set(next)
            }
            return (
              <section className="stack bizBox" key={x.id}>
                <b>{title}</b>
                <Picker
                  label={title}
                  value={x.requires || 'free'}
                  options={[
                    { value: 'free', label: t('Free for everyone', 'Gratuit pour tous') },
                    ...offers
                      .filter(canUnlock)
                      .map((o) => ({ value: o.id, label: o.key + ' · ' + amount(o) })),
                  ]}
                  onChange={(v) => set(lockStep(x, v === 'free' ? undefined : v))}
                />
                <div className="bizFields">
                  {gate && (
                    <NumberBox
                      title={t('Free uses / day', 'Usages gratuits / jour')}
                      n={x.meter?.free}
                      optional
                      update={(n) => limit('free', n)}
                    />
                  )}
                  <NumberBox
                    title={t('Total limit / day', 'Limite totale / jour')}
                    n={x.meter?.daily}
                    optional
                    update={(n) => limit('daily', n)}
                  />
                  {gate?.offer?.credits && (
                    <NumberBox
                      title={t('Credits per use', 'Crédits par usage')}
                      n={x.meter?.cost ?? 1}
                      update={(n) => limit('cost', n)}
                    />
                  )}
                </div>
              </section>
            )
          })}
        </>
      )}
      {view === 'sales' && <Sales data={sales} fr={fr} />}
      {!scenario.safeParse(flow).success && (
        <small className="bizAlert" role="alert">
          {t(
            'Check prices, unique commands and limits. Total daily uses must exceed the free allowance.',
            'Vérifiez prix, commandes uniques et limites. Le plafond doit dépasser le nombre d’usages gratuits.',
          )}
        </small>
      )}
    </div>
  )
}
