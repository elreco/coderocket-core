import { useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUpRight,
  Rocket,
  Download,
  Moon,
  Sun,
  Undo2,
  Redo2,
  Plus,
  LockKeyhole,
  MessagesSquare,
  Check,
  ArrowRight,
} from 'lucide-react'
import { strToU8, unzipSync, zipSync } from 'fflate'
import { unsupportedMessage, scenario, template, localBuild, type Flow } from '../engine'
import { Builder, Simulator } from '../ui/editor'
import { Button, IconButton } from '../ui/kit'
import { Picker } from '../ui/controls'
import { ShareTemplate, reconstruct } from '../ui/share'
import { recipes } from '../ui/recipes'
import { containsCredential } from '../lib/credentials'
import { tFor } from '../ui/common'
import '@fontsource-variable/dm-sans/index.css'
import './tokens.css'
import './style.css'
import './editor.css'
import '../ui/controls.css'
import './demo.css'

declare const __KIT__: string, __HOSTED__: boolean
const fr = document.documentElement.lang === 'fr',
  lang = fr ? 'fr' : 'en',
  t = tFor(fr),
  base = fr ? '/fr' : ''
const library = recipes(fr)
const first =
  library.find((r) => r.slug === new URLSearchParams(location.search).get('template')) ?? library[0]
const shared =
  __HOSTED__ && library.some((r) => r.slug === new URLSearchParams(location.search).get('template'))
    ? reconstruct(first, location.hash, fr)
    : null
const blank = t('New bot', 'Nouveau bot')
type Draft = { slug: string; flow: Flow }
function Playground() {
  const [timeline, setTimeline] = useState<Draft[]>(() => [
    { slug: first.slug, flow: shared ?? first.build() },
  ])
  const [index, setIndex] = useState(0)
  const { slug, flow } = timeline[index]
  const current = library.find((r) => r.slug === slug)
  const [creating, create] = useState(false),
    [idea, setIdea] = useState(''),
    [error, setError] = useState(''),
    [done, saved] = useState(false)
  const transfer = useRef<HTMLDialogElement>(null)
  const simulated = useRef(false)
  const exported = useRef(false)
  const [storageError, setStorageError] = useState(false)
  const [replaceDraft, setReplaceDraft] = useState(false)
  const [dark, theme] = useState(false)
  const lastEdit = useRef({ at: 0, field: null as Element | null })
  function reset() {
    setError('')
    saved(false)
    create(false)
    lastEdit.current = { at: 0, field: null }
  }
  function update(f: Flow, source?: string) {
    const field = document.activeElement,
      now = Date.now()
    const coalesce =
      !source &&
      field?.matches('input,textarea') &&
      field === lastEdit.current.field &&
      now - lastEdit.current.at < 600
    const next = [
      ...timeline.slice(0, index + (coalesce ? 0 : 1)),
      { slug: source || slug, flow: f },
    ].slice(-80)
    setTimeline(next)
    setIndex(next.length - 1)
    reset()
    if (!source) lastEdit.current = { field, at: now }
  }
  function attempt(fn: () => unknown) {
    setError('')
    Promise.resolve()
      .then(fn)
      .catch((e) =>
        setError(
          e.message === 'unsupported'
            ? unsupportedMessage(fr)
            : e.message === 'credential'
              ? t(
                  'Remove API keys and tokens. Configure them locally after export.',
                  'Retirez les clés et tokens. Configurez-les en local après export.',
                )
              : t(
                  'Check the bot name, commands, thresholds and messages.',
                  'Vérifiez le nom du bot, les commandes, les seuils et les messages.',
                ),
        ),
      )
  }
  function prepareTransfer() {
    const bot = scenario.parse(flow)
    if (containsCredential(bot)) throw Error('credential')
    setStorageError(false)
    try {
      setReplaceDraft(!!sessionStorage.getItem('draft'))
    } catch {
      setStorageError(true)
    }
    transfer.current?.showModal()
  }
  function continueToCloud() {
    // Same tab, explicit action only. Keep the bot out of referrers, URLs and telemetry.
    try {
      const draft = JSON.stringify(scenario.parse(flow))
      if (containsCredential(flow) || new TextEncoder().encode(draft).length > 140000)
        throw Error('transfer')
      // Optional milestones travel only on a confirmed handoff with prior Cloud consent.
      let share = false
      try {
        const c = JSON.parse(localStorage.getItem('cr.audience.v1') || 'null')
        share =
          !!c?.id &&
          c.expires > Date.now() &&
          navigator.doNotTrack !== '1' &&
          !(navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl
      } catch {}
      sessionStorage.setItem(
        'cr.transfer',
        JSON.stringify(
          share
            ? { simulated: simulated.current, exported: exported.current, recipe: current?.slug }
            : {},
        ),
      )
      try {
        sessionStorage.setItem('draft', draft)
      } catch {
        sessionStorage.removeItem('cr.transfer')
        throw Error('transfer')
      }
      location.assign(base + '/studio?from=demo')
    } catch {
      setStorageError(true)
    }
  }
  function download() {
    const bot = scenario.parse(flow)
    if (containsCredential(bot)) throw new Error('credential')
    const files = unzipSync(Uint8Array.from(atob(__KIT__), (c) => c.charCodeAt(0)))
    files['bot.json'] = strToU8(JSON.stringify(bot, null, 2) + '\n')
    const url = URL.createObjectURL(
      new Blob([new Uint8Array(zipSync(files))], { type: 'application/zip' }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = 'coderocket-bot.zip'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 20000)
    exported.current = true
    saved(true)
  }
  return (
    <>
      <header>
        <div className="shell row spread">
          <a href={base || '/'} className="brand row">
            <img src="/icon.svg" width="36" height="36" alt="" />
            CodeRocket <span className="pill">{t('Demo', 'Démo')}</span>
          </a>
          <div className="row">
            <a
              className="install"
              href={__HOSTED__ ? base + '/core' : base || '/'}
              target="_blank"
              rel="noopener"
            >
              {__HOSTED__ ? 'Core' : 'Studio'} <ArrowUpRight size={16} />
            </a>
            <a
              className="lang"
              href={
                (fr ? '/demo' : '/fr/demo') +
                (current ? '?template=' + slug : '') +
                (shared && slug === first.slug ? location.hash : '')
              }
              target="_blank"
              rel="noopener"
              hrefLang={fr ? 'en' : 'fr'}
            >
              {fr ? 'EN' : 'FR'}
            </a>
            <IconButton
              label={t('Theme', 'Thème')}
              onClick={() => {
                document.documentElement.dataset.theme = dark ? 'light' : 'dark'
                theme(!dark)
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </IconButton>
          </div>
        </div>
      </header>
      {__HOSTED__ && (
        <dialog ref={transfer} className="transferDialog" aria-labelledby="cloudTitle">
          <div className="stack">
            <h2 id="cloudTitle">
              <Rocket size={22} /> {t('Deploy to Cloud', 'Déployer sur le Cloud')}
            </h2>
            <strong>{flow.name}</strong>
            <p>
              {t(
                'Keep your edits and use hosted AI, continuous hosting and Telegram publishing. Start on Free. You decide when to go live.',
                'Conservez vos modifications et profitez de l’IA intégrée, de l’hébergement continu et de la publication Telegram. Démarrez gratuitement et choisissez quand publier.',
              )}
            </p>
            <p>
              {t(
                'Only the current bot configuration moves to Studio. The test chat stays here. Sign in to save the project to your account.',
                'Seule la configuration actuelle passe au Studio. Les conversations de test restent ici. Connectez-vous pour enregistrer le projet dans votre compte.',
              )}
            </p>
            {replaceDraft && (
              <p role="alert">
                {t(
                  'This replaces the unsaved Studio draft in this tab. Saved projects are unaffected.',
                  'Le brouillon non enregistré du Studio dans cet onglet sera remplacé. Vos projets enregistrés sont conservés.',
                )}
              </p>
            )}
            {storageError && (
              <p className="labError" role="alert">
                {t(
                  'This browser could not transfer the draft. Export your code to keep your work.',
                  'Le transfert a échoué. Exportez votre code pour conserver vos modifications.',
                )}
              </p>
            )}
            <div className="row wrap">
              <Button onClick={() => transfer.current?.close()}>{t('Cancel', 'Annuler')}</Button>
              <Button tone="primary" onClick={storageError ? () => attempt(download) : continueToCloud}>
                {storageError
                  ? t('Export code', 'Exporter')
                  : t('Continue to Studio', 'Continuer dans le Studio')}{' '}
                <ArrowRight />
              </Button>
            </div>
          </div>
        </dialog>
      )}
      <main className="shell lab">
        <div className="row spread wrap labHeading">
          <div>
            <h1>{t('Bot playground', 'Atelier de bots')}</h1>
            <p>
              <LockKeyhole size={15} />
              {t(
                'Only in this tab. Export before leaving.',
                'Tout reste dans cet onglet. Exportez avant de partir.',
              )}
            </p>
          </div>
          <div className="row labButtons">
            {__HOSTED__ && <ShareTemplate fr={fr} initial={slug} />}
            <IconButton
              label={t('Undo', 'Annuler')}
              disabled={!index}
              onClick={() => {
                reset()
                setIndex(index - 1)
              }}
            >
              <Undo2 />
            </IconButton>
            <IconButton
              label={t('Redo', 'Rétablir')}
              disabled={index === timeline.length - 1}
              onClick={() => {
                reset()
                setIndex(index + 1)
              }}
            >
              <Redo2 />
            </IconButton>
            <Button tone="ink" onClick={() => create(!creating)} aria-expanded={creating}>
              <Plus />
              {blank}
            </Button>
            <Button tone={__HOSTED__ ? 'quiet' : 'primary'} onClick={() => attempt(download)}>
              <Download />
              {t('Export code', 'Exporter')}
            </Button>
            {__HOSTED__ && (
              <Button className="labDeploy" tone="primary" onClick={() => attempt(prepareTransfer)}>
                <Rocket />
                {t('Deploy to Cloud', 'Déployer sur le Cloud')}
              </Button>
            )}
          </div>
        </div>
        {__HOSTED__ && shared && (
          <section className="row wrap spread crCopy">
            <span>
              {t(
                'Your editable copy · Changes stay in this tab',
                'Votre copie modifiable · Les changements restent ici',
              )}
            </span>
            <Button tone="ink" onClick={() => attempt(prepareTransfer)}>
              {t('Build your own bot with CodeRocket', 'Créer mon bot avec CodeRocket')}
            </Button>
          </section>
        )}
        {creating && (
          <form
            className="createBot row"
            onSubmit={(e) => {
              e.preventDefault()
              attempt(() => {
                if (containsCredential(idea)) throw new Error('credential')
                update(
                  idea.trim() ? localBuild(idea, lang) : { ...template('reply', lang), name: blank },
                  'custom',
                )
                setIdea('')
              })
            }}
          >
            <input
              autoFocus
              aria-label={t('Bot idea', 'Idée de bot')}
              placeholder={t(
                'Try “BTC above 85000”, or leave blank for a basic bot',
                'Ex. « BTC au-dessus de 85000 » ou laissez vide pour un bot simple',
              )}
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              maxLength={2000}
            />
            <Button tone="ink" type="submit">
              {t('Create locally', 'Créer en local')}
              <ArrowRight />
            </Button>
          </form>
        )}
        <div className="labTools">
          <Picker
            label={t('Template', 'Modèle')}
            options={[
              ...(current ? [] : [{ value: 'custom', label: blank }]),
              ...library.map((r) => ({ value: r.slug, label: r.title })),
            ]}
            value={slug}
            onChange={(v) => {
              const r = library.find((item) => item.slug === v)
              if (r) update(r.build(), v)
            }}
          />
          <div className="hint">
            <MessagesSquare size={19} />
            {current?.example ??
              t('Edit your blocks and send /start.', 'Modifiez les blocs puis envoyez /start.')}
          </div>
          <a className="jump" href="#simulator">
            {t('Open simulator', 'Voir le simulateur')} ↓
          </a>
        </div>
        {error && (
          <p className="labError" role="alert">
            {error}
          </p>
        )}
        {done && (
          <div role="status" className="success row">
            <Check size={18} />
            {t(
              'Unzip and open README.md to run your bot. Import bot.json to keep editing in Core.',
              'Décompressez et ouvrez README.md pour lancer le bot. Importez bot.json pour continuer dans Core.',
            )}
          </div>
        )}
        <div className="columns">
          <Builder
            key={slug}
            previewOnly
            flow={flow}
            change={(f) => update(f)}
            fr={fr}
            providers={['Local']}
            attempt={attempt}
          />
          <section className="previewPanel stack">
            <Simulator
              key={JSON.stringify(flow)}
              flow={flow}
              fr={fr}
              onSimulate={() => {
                simulated.current = true
              }}
            />
            <p>
              {t(
                'Local rules only. AI replies, payments and external services are simulated. No live messages.',
                'Règles locales. IA, paiements et services externes simulés. Aucun message réel.',
              )}
            </p>
            {current && (
              <details>
                <summary>{t('Run this bot for real', 'Lancer ce bot en conditions réelles')}</summary>
                {current.business && <p>{current.business}</p>}
                <p>{current.setup}</p>
              </details>
            )}
            <a
              className="install"
              target="_blank"
              rel="noopener"
              href={__HOSTED__ ? base + '/core' : base || '/'}
            >
              {t('Keep building with Core', 'Continuer avec Core')}
              <ArrowUpRight size={16} />
            </a>
          </section>
        </div>
      </main>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<Playground />)
