import { useState } from 'react'
import { ArrowDownLeft, CircleDollarSign, Users, RefreshCw, Search, ChevronDown } from 'lucide-react'
import { type BusinessStats, moneyText } from '../engine'
import { api, tFor } from './common'
import { Button, Field } from './kit'

export type Order = {
  chat: string
  charge: string
  step: string
  currency: string
  amount: number
  units: number
  status: string
  expires: string | number | null
  created: string | null
  promo: string | null
  partner: string | null
  commission: number
  reference: string | null
}
export type Revenue = BusinessStats & {
  converted: number
  transactions: number
  currencies: {
    currency: string
    gross: number | string
    refunds: number | string
    commissions: number | string
  }[]
}
export type SalesProps = {
  id: string
  revenue: Revenue
  orders: Order[]
  act: (action: string, params?: object) => void
  attempt: (fn: () => Promise<any>) => void
}
export function Sales(props: { fr: boolean; data?: SalesProps }) {
  return <SalesPanel key={props.data?.id} {...props} />
}
function SalesPanel({ fr, data }: { fr: boolean; data?: SalesProps }) {
  const t = tFor(fr)
  const [offset, setOffset] = useState(0),
    [filter, setFilter] = useState(''),
    [page, setPage] = useState<Order[]>(),
    [selected, select] = useState('')
  const r = data?.revenue
  if (!data || !r)
    return (
      <p>
        {t(
          'Save the bot to track real transactions. Simulator activity is excluded.',
          'Enregistrez le bot pour suivre ses transactions réelles. Le simulateur est exclu.',
        )}
      </p>
    )
  const date = (v: string | number) =>
    new Date(
      typeof v === 'number' ? v * 1000 : v.includes('T') ? v : v.replace(' ', 'T') + 'Z',
    ).toLocaleString(fr ? 'fr-FR' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })
  const rows = page ?? data.orders
  const load = (start: number, q = filter) =>
    data.attempt(async () => {
      const result = await api('orders', { id: data.id, offset: start, chat: q.trim() || undefined })
      setPage(result)
      setOffset(start)
      select('')
    })
  const visitors = r.visitors
  const rate = visitors
    ? new Intl.NumberFormat(fr ? 'fr' : 'en', { style: 'percent', maximumFractionDigits: 1 }).format(
        r.converted / visitors,
      )
    : '—'
  const state = (o: Order) =>
    o.status === 'refunded'
      ? t('Refunded', 'Remboursé')
      : o.status === 'expired'
        ? t('Expired', 'Expiré')
        : o.status === 'canceled'
          ? t('Ends at expiry', 'Fin à échéance')
          : o.expires
            ? t('Active', 'Actif')
            : t('Paid', 'Payé')
  return (
    <div className="crSales stack">
      <div className="bizRow">
        <h3>{t('Sales & customers', 'Ventes et clients')}</h3>
        <Button
          onClick={() => {
            setPage(undefined)
            setFilter('')
            setOffset(0)
            select('')
            data.act('detail')
          }}
        >
          <RefreshCw size={14} />
          {t('Refresh sales', 'Actualiser les ventes')}
        </Button>
      </div>
      <div className="bizMetrics">
        {[
          [t('Customers', 'Clients'), r.buyers],
          [t('Conversion', 'Conversion'), rate],
          [t('Subscribers', 'Abonnés'), r.subscribers],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <small>
        {t(
          'Conversion counts current chats with a non-refunded purchase. Access lasts until expiry.',
          'La conversion mesure les discussions conservées avec un achat non remboursé. Les pass restent actifs jusqu’à échéance.',
        )}
      </small>
      <div className="bizFlow">
        {[
          [t('Chats', 'Discussions'), r.visitors],
          [t('Trials', 'Essais'), r.trials],
          [t('Invoice requests', 'Demandes de facture'), r.checkouts],
          [t('Buyers', 'Acheteurs'), r.converted],
        ].map(([k, v]) => (
          <div key={k}>
            <span>{k}</span>
            <progress max={visitors || 1} value={v} />
            <b>{v}</b>
          </div>
        ))}
      </div>
      <small>
        {t(
          'Each chat counts once per stage. Purchases are independent of trials.',
          'Chaque chat compte une fois par étape. Les achats ne nécessitent pas d’essai.',
        )}
      </small>
      {r.currencies.length === 0 && (
        <div className="bizEmpty">
          <CircleDollarSign />
          <b>{t('No transactions yet', 'Aucune transaction')}</b>
          <small>
            {t('Only confirmed purchases appear here.', 'Seuls les achats confirmés apparaissent ici.')}
          </small>
        </div>
      )}
      {r.currencies.map((c) => {
        const fmt = (n: number | string) => moneyText(Number(n), c.currency, fr)
        return (
          <section className="bizBox stack" key={c.currency}>
            <div className="bizRow">
              <b>{t('Sales after refunds', 'Ventes après remboursements')}</b>
              <strong>{fmt(Number(c.gross) - Number(c.refunds))}</strong>
            </div>
            <div className="bizRow">
              <span>{t('Gross sales', 'Ventes brutes')}</span>
              {fmt(c.gross)}
            </div>
            <div className="bizRow">
              <span>{t('Refunds', 'Remboursements')}</span>
              {fmt(c.refunds)}
            </div>
            <div className="bizRow">
              <span>{t('Partner share', 'Part des partenaires')}</span>
              {fmt(c.commissions)}
            </div>
          </section>
        )
      })}
      <small>
        {t(
          'Amounts are before provider fees and taxes. Partner shares are estimates, paid separately by you. No CodeRocket commission.',
          'Montants avant frais du prestataire et taxes. Vous réglez séparément les parts estimées des partenaires. Aucune commission CodeRocket.',
        )}
      </small>
      {r.transactions > 0 && (
        <>
          <h3>
            {t('Transaction history', 'Historique des transactions')} · {r.transactions}
          </h3>
          <form
            className="bizFieldRow"
            onSubmit={(e) => {
              e.preventDefault()
              load(0)
            }}
          >
            <Field title={t('Customer chat ID', 'Identifiant du chat client')}>
              <input
                maxLength={20}
                inputMode="numeric"
                pattern="[0-9]*"
                value={filter}
                placeholder={t('All customers', 'Tous les clients')}
                onChange={(e) => setFilter(e.target.value)}
              />
            </Field>
            <Button type="submit">
              <Search size={16} />
              {t('Find', 'Rechercher')}
            </Button>
          </form>
          {!rows.length && <p>{t('No matches', 'Aucun résultat')}</p>}
          {rows.map((o) => {
            const fmt = (n: number) => moneyText(n, o.currency, fr),
              external = o.currency !== 'XTR'
            const choose = (action: string) => select(o.charge + ':' + action)
            const action = ['refund', 'confirmRefund', 'cancel'].find(
              (v) => selected === o.charge + ':' + v,
            )
            return (
              <details key={o.charge} className="bizBox">
                <summary className="bizRow">
                  <span>
                    <Users size={15} /> {o.chat}
                  </span>
                  <span>{state(o)}</span>
                  <b>{fmt(o.amount)}</b>
                  <ChevronDown size={14} />
                </summary>
                <div className="bizDetail stack">
                  <small>
                    {o.created ? date(o.created) : '—'} · {o.charge}
                  </small>
                  {!!o.reference && (
                    <small>
                      {t('Provider reference', 'Référence prestataire')} · {o.reference}
                    </small>
                  )}
                  {o.expires && (
                    <span>
                      {t('Expires', 'Échéance')} · {date(o.expires)}
                    </span>
                  )}
                  {o.promo && (
                    <span>
                      {t('Promotion', 'Promotion')} · {o.promo}
                    </span>
                  )}
                  {o.units > 0 && (
                    <span>
                      {o.units} {t('credits', 'crédits')}
                    </span>
                  )}
                  {o.partner && (
                    <span>
                      {t('Partner', 'Partenaire')} · {o.partner} ·{' '}
                      {fmt(o.status === 'refunded' ? 0 : o.commission)}
                    </span>
                  )}
                  {o.status !== 'refunded' &&
                    (!action ? (
                      <div className="bizRow">
                        {o.expires && o.status === 'active' && (
                          <Button onClick={() => choose('cancel')}>
                            {t('End renewal', 'Arrêter le renouvellement')}
                          </Button>
                        )}
                        <Button onClick={() => choose(external ? 'confirmRefund' : 'refund')}>
                          <ArrowDownLeft size={16} />
                          {external
                            ? t('Record external refund', 'Enregistrer un remboursement externe')
                            : t('Refund', 'Rembourser')}
                        </Button>
                      </div>
                    ) : (
                      <div role="group" className="stack bizWarn">
                        <b>
                          {o.chat} · {fmt(o.amount)}
                        </b>
                        <p>
                          {action === 'cancel'
                            ? t(
                                'Stop future renewals? Access continues until expiry.',
                                'Arrêter les renouvellements ? L’accès dure jusqu’à échéance.',
                              )
                            : external
                              ? t(
                                  'Only confirm after refunding the full amount in the provider dashboard. This entry does not transfer money.',
                                  'Confirmez uniquement après remboursement intégral chez le prestataire. Cette action enregistre le remboursement sans transférer d’argent.',
                                )
                              : t(
                                  'Refund this real Stars payment and revoke its benefits? This cannot be undone.',
                                  'Rembourser ce paiement réel en Stars et retirer les droits associés ? Cette action est irréversible.',
                                )}
                        </p>
                        <div className="bizRow">
                          <Button onClick={() => select('')}>{t('Back', 'Retour')}</Button>
                          <Button
                            tone="danger"
                            onClick={() => {
                              select('')
                              setPage(undefined)
                              setOffset(0)
                              setFilter('')
                              data.act(action, { charge: o.charge })
                            }}
                          >
                            {t('Confirm', 'Confirmer')}
                          </Button>
                        </div>
                      </div>
                    ))}
                </div>
              </details>
            )
          })}
          {(!!offset || rows.length === 100) && (
            <div className="bizRow">
              <Button disabled={!offset} onClick={() => load(offset - 100)}>
                {t('Previous', 'Précédent')}
              </Button>
              <Button disabled={rows.length < 100} onClick={() => load(offset + 100)}>
                {t('Next', 'Suivant')}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
