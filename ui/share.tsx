import { useState, useRef } from 'react'
import { Share2, Copy, ExternalLink } from 'lucide-react'
import { Button, IconButton } from './kit'
import { recipes, type Recipe } from './recipes'
import { scenario, block } from '../engine'
import { tFor } from './common'

// The link builder never receives a draft. Only public recipes and finite choices are serializable.
export const variants = ['standard', 'brief', 'friendly'] as const
const prices = [50, 100, 200, 500]
const assets = [
  ['BTC', 75000],
  ['ETH', 3000],
  ['SOL', 180],
] as const
function presets(r: Recipe, fr: boolean) {
  const t = tFor(fr)
  return [
    t('Original', 'Original'),
    ...(r.kinds.includes('crypto')
      ? assets.map(([k, a]) => k + ' · $' + a)
      : r.kinds.some((k) => k === 'shop' || k === 'member')
        ? prices.map((v) => v + ' XTR')
        : []),
  ]
}
export function reconstruct(r: Recipe, hash: string, fr: boolean) {
  const match = /^#copy-v1-([012])-([0-4])-([01])$/.exec(hash)
  if (!match || !presets(r, fr)[Number(match[2])]) return null
  const v = Number(match[1]),
    i = Number(match[2]) - 1
  const t = tFor(fr),
    bot = r.build()
  if (v)
    bot.welcome =
      (v === 1 ? t('Quick start', 'Premiers pas') : t('Welcome aboard!', 'Bienvenue à bord !')) +
      '\n' +
      bot.welcome
  if (i >= 0) {
    const crypto = bot.steps.find((s) => s.kind === 'crypto')
    if (crypto) {
      crypto.key = assets[i][0]
      crypto.amount = assets[i][1]
      crypto.below = false
    } else {
      const product = bot.steps.find((s) => s.kind === 'member' || s.kind === 'shop')
      if (!product) return null
      product.amount = prices[i]
    }
  }
  if (match[3] === '1')
    bot.steps.push({
      ...block('reply', fr ? 'fr' : 'en'),
      key: '/guide',
      text: t(
        'Use /start to begin and /stop to unsubscribe.',
        'Utilisez /start pour démarrer et /stop pour vous désabonner.',
      ),
    })
  return scenario.parse(bot)
}
export function ShareTemplate({ fr, initial }: { fr: boolean; initial?: string }) {
  const t = tFor(fr),
    library = recipes(fr),
    dialog = useRef<HTMLDialogElement>(null)
  const [slug, setSlug] = useState(initial || ''),
    [variant, setVariant] = useState(0),
    [choice, setChoice] = useState(0),
    [help, setHelp] = useState(false),
    [link, setLink] = useState(''),
    [notice, setNotice] = useState('')
  const r = library.find((r) => r.slug === slug) || library[0]
  const hash = '#copy-v1-' + variant + '-' + choice + '-' + Number(help)
  function start() {
    setLink('')
    setSlug(initial || '')
    setChoice(0)
    setVariant(0)
    setHelp(false)
    setNotice('')
    dialog.current?.showModal()
  }
  const buttons = (title: string, labels: string[], value: number, update: (i: number) => void) => (
    <div role="group" aria-label={title}>
      <b>{title}</b>
      <div className="row wrap flexible">
        {labels.map((v, i) => (
          <Button
            key={i}
            tone={i === value ? 'ink' : 'quiet'}
            aria-pressed={i === value}
            onClick={() => update(i)}
          >
            {v}
          </Button>
        ))}
      </div>
    </div>
  )
  return (
    <>
      <IconButton label={t('Share a template', 'Partager un modèle')} onClick={start}>
        <Share2 size={17} />
      </IconButton>
      <dialog ref={dialog} className="crShare" aria-label={t('Share a template', 'Partager un modèle')}>
        <div className="stack">
          <h2>{t('Share a safe copy', 'Partager une copie publique')}</h2>
          <p>
            {t(
              'Create a fresh public example from these choices. Your draft, messages, credentials, data and integrations stay private. Anyone with the link can make a copy.',
              'Créez un exemple public à partir de ces choix. Brouillon, messages, clés, données et connexions restent privés. Toute personne avec le lien pourra le copier.',
            )}
          </p>
          {!link ? (
            <>
              <details>
                <summary>{r.title}</summary>
                {library.map((v) => (
                  <Button
                    key={v.slug}
                    aria-pressed={r.slug === v.slug}
                    onClick={(e) => {
                      setSlug(v.slug)
                      setChoice(0)
                      e.currentTarget.closest('details')?.removeAttribute('open')
                    }}
                  >
                    {v.title}
                  </Button>
                ))}
              </details>
              {buttons(
                t('Welcome', 'Accueil'),
                [
                  t('Original', 'Original'),
                  t('Quick start', 'Premiers pas'),
                  t('Friendly', 'Chaleureux'),
                ],
                variant,
                setVariant,
              )}
              {presets(r, fr).length > 1 &&
                buttons(t('Public example', 'Exemple public'), presets(r, fr), choice, setChoice)}
              <label className="row">
                <input type="checkbox" checked={help} onChange={(e) => setHelp(e.target.checked)} />
                {t('Add the /guide command', 'Ajouter la commande /guide')}
              </label>
              <Button
                tone="primary"
                onClick={() => {
                  if (reconstruct(r, hash, fr))
                    setLink(location.origin + (fr ? '/fr' : '') + '/demo?template=' + r.slug + hash)
                }}
              >
                {t('Create preview link', 'Créer le lien de démo')}
              </Button>
            </>
          ) : (
            <>
              <b>{r.title}</b>
              <input
                aria-label={t('Public link', 'Lien public')}
                readOnly
                value={link}
                onFocus={(e) => e.target.select()}
              />
              <a target="_blank" rel="noopener noreferrer" href={link}>
                {t('Preview a fresh copy', 'Vérifier la copie')} <ExternalLink size={14} />
              </a>
              <Button
                tone="primary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(link)
                    setNotice(t('Copied', 'Copié'))
                  } catch {
                    setNotice(
                      t('Select the link and copy it manually.', 'Sélectionnez le lien et copiez-le.'),
                    )
                  }
                }}
              >
                <Copy size={15} />
                {t('Copy link', 'Copier le lien')}
              </Button>
              {typeof navigator !== 'undefined' && navigator.share && (
                <Button
                  onClick={async () => {
                    try {
                      await navigator.share({ title: r.title, url: link })
                    } catch {
                      setNotice(t('No share confirmed.', 'Aucun partage confirmé.'))
                    }
                  }}
                >
                  {t('Share with…', 'Partager avec…')}
                </Button>
              )}
              <a
                href={'https://t.me/share/url?url=' + encodeURIComponent(link)}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('Share on Telegram', 'Partager sur Telegram')}
              </a>
              <a
                href={'https://twitter.com/intent/tweet?url=' + encodeURIComponent(link)}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('Share on X', 'Partager sur X')}
              </a>
              <span role="status">{notice}</span>
            </>
          )}
          <Button onClick={() => dialog.current?.close()}>{t('Close', 'Fermer')}</Button>
        </div>
      </dialog>
    </>
  )
}
