import { useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUpRight,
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
const blank = t('New bot', 'Nouveau bot')
type Draft = { slug: string; flow: Flow }
function Playground() {
  const [timeline, setTimeline] = useState<Draft[]>(() => [{ slug: first.slug, flow: first.build() }])
  const [index, setIndex] = useState(0)
  const { slug, flow } = timeline[index]
  const current = library.find((r) => r.slug === slug)
  const [creating, create] = useState(false),
    [idea, setIdea] = useState(''),
    [error, setError] = useState(''),
    [done, saved] = useState(false)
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
              href={(fr ? '/demo' : '/fr/demo') + (current ? '?template=' + slug : '')}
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
            <Button tone="primary" onClick={() => attempt(download)}>
              <Download />
              {t('Export code', 'Exporter')}
            </Button>
          </div>
        </div>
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
            <Simulator key={JSON.stringify(flow)} flow={flow} fr={fr} />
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
