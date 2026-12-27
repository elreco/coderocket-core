import { SectionTabs } from '../ui/section-tabs'
import { Sales, type SalesProps, type Order, type Revenue } from '../ui/sales'
import { recipes } from '../ui/recipes'
import { containsCredential } from '../lib/credentials'
import { ModelPicker } from '../ui/controls'
import { useEffect, useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Blocks,
  Settings2,
  ListChecks,
  ArrowRight,
  ArrowLeft,
  Download,
  Sun,
  Moon,
  Copy,
  Play,
  Square,
  FolderOpen,
  Save,
  Layers,
  Plus,
  RefreshCw,
  Check,
  Radio,
  Terminal,
  Plug,
  FileUp,
  History,
  ChevronRight,
  TriangleAlert,
} from 'lucide-react'
import '@fontsource-variable/dm-sans/index.css'
import './tokens.css'
import './style.css'
import './editor.css'
import '../ui/controls.css'
import { api, Art, tFor } from '../ui/common'
import { Button, IconButton, Tabs, Field, Telegram, Section } from '../ui/kit'
import { ProfileButton } from '../ui/profile'
import { blankBot, eventDesk } from '../ui/starter'
import { Builder, Simulator } from '../ui/editor'
import {
  unsupportedMessage,
  kinds,
  template,
  description,
  label,
  scenario,
  block,
  type Flow,
  type Kind,
} from '../engine'

const fr = location.pathname.startsWith('/fr')
const l = fr ? 'fr' : 'en',
  t = tFor(fr)
document.documentElement.lang = l
type Entry = {
  id: string
  name: string
  rev: number
  live: number | null
  running: number
  mode: string
}
type Plugin = { name: string; description: string; command: string }
type Home = { providers: string[]; templates: Flow[]; plugins: Plugin[]; bots: Entry[] }
type Project = Entry & {
  draft: Flow
  username?: string
  telegramConfigured: boolean
  history: { rev: number; created: string }[]
  logs: { id: number; kind: string; detail: string; created: string }[]
  records: { id: number; value: string; kind: string; chat: string; mode: string }[]
  orders: Order[]
  revenue: Revenue
}
const errors: Record<string, string> = {
  unsupported: unsupportedMessage(fr),
  conflict: t(
    'This draft changed in another window. Reload before saving.',
    'Une autre fenêtre a modifié ce brouillon. Rechargez la page.',
  ),
  validation: t('Check the block fields and the name.', 'Vérifiez les champs des blocs et le nom.'),
  token: t(
    'Set TELEGRAM_TOKEN in .env and recreate the container.',
    'Ajoutez TELEGRAM_TOKEN au fichier .env et recréez le conteneur.',
  ),
  webhook: t(
    'A webhook already owns this bot. Disconnect it first.',
    'Ce bot utilise déjà un webhook. Déconnectez-le avant de continuer.',
  ),
  in_use: t('This Telegram bot is already connected.', 'Ce bot Telegram est déjà connecté.'),
  identity: t(
    'The token belongs to a different bot. Duplicate the draft to connect a new bot.',
    'Le jeton correspond à un autre bot. Dupliquez le brouillon pour le connecter.',
  ),
  connector: t('Check CONNECTORS_JSON in .env.', 'Vérifiez CONNECTORS_JSON dans .env.'),
  credits: t(
    'Link every credit pack to a feature under Monetize → Access.',
    'Associez chaque pack de crédits à une fonctionnalité dans Revenus → Accès.',
  ),
  support: t(
    'Set a payment support contact in PAYMENT_SUPPORT.',
    'Définissez un contact pour les paiements avec PAYMENT_SUPPORT.',
  ),
  inbound: t(
    'Set INBOUND_SECRET to at least 32 characters.',
    'Définissez INBOUND_SECRET avec au moins 32 caractères.',
  ),
  ai: t('Add a provider key for this block.', 'Ajoutez une clé de fournisseur pour ce bloc.'),
  plugin: t('Install the referenced plugin first.', 'Installez le plugin requis.'),
  credential: t(
    'Remove tokens and API keys. Use the local environment file.',
    'Retirez les tokens et clés API. Utilisez le fichier d’environnement local.',
  ),
  ai_unavailable: t(
    'Provider unavailable. Check your API key and model.',
    'Fournisseur indisponible. Vérifiez la clé et le modèle.',
  ),
  generation: t(
    'The generated scenario was invalid. Please rephrase your request.',
    'Scénario généré invalide. Reformulez la demande.',
  ),
}
function App() {
  const [home, setHome] = useState<Home>({ providers: ['Local'], templates: [], bots: [], plugins: [] })
  const [project, setProject] = useState<Project>()
  const [flow, setFlow] = useState<Flow>()
  const [panel, setPanel] = useState('build')
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const opening = loadState === 'loading'
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('')
  const [prompt, setPrompt] = useState(''),
    [model, setModel] = useState('Local'),
    [filter, setFilter] = useState('all')
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'light')
  const upload = useRef<HTMLInputElement>(null)
  const dirty = !!project && JSON.stringify(flow) !== JSON.stringify(project.draft)
  const safe = () =>
    !dirty || confirm(t('Discard unsaved changes?', 'Abandonner les modifications non enregistrées ?'))
  const valid = scenario.safeParse(flow).success
  const id = project?.id,
    rev = project?.rev
  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(''), 3200)
    return () => clearTimeout(timeout)
  }, [notice])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('theme', theme)
  }, [theme])
  useEffect(() => {
    if (!dirty) return
    function leave(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', leave)
    return () => window.removeEventListener('beforeunload', leave)
  }, [dirty])
  function attempt(fn: () => Promise<unknown>) {
    if (busy) return
    setError('')
    setNotice('')
    setBusy(true)
    Promise.resolve()
      .then(fn)
      .catch((e) =>
        setError(
          errors[e.message] ||
            t(
              'Could not complete the action. Check the configuration.',
              'Opération impossible. Vérifiez la configuration.',
            ),
        ),
      )
      .finally(() => setBusy(false))
  }
  function selectPanel(value: string, target = project?.id) {
    const next = ['build', 'run', 'history', 'logs', 'settings'].includes(value) ? value : 'build'
    setPanel(next)
    const query = new URLSearchParams()
    if (target) query.set('id', target)
    if (target && next !== 'build') query.set('panel', next)
    history.replaceState(null, '', location.pathname + (query.size ? '?' + query.toString() : ''))
  }
  function open(p?: Project, panel = 'build') {
    setProject(p)
    setFlow(p?.draft)
    selectPanel(panel, p?.id || '')
    setError('')
    window.scrollTo(0, 0)
  }
  async function refresh() {
    setHome(await api('list'))
  }
  function loadStudio() {
    setLoadState('loading')
    attempt(async () => {
      try {
        const query = new URLSearchParams(location.search)
        const id = query.get('id')
        await refresh()
        if (id) open(await api('detail', { id }), query.get('panel') || 'build')
        setLoadState('ready')
      } catch {
        setLoadState('failed')
      }
    })
  }
  useEffect(loadStudio, [])
  function create(flow: Flow) {
    attempt(async () => open(await api('create', { flow })))
  }
  function execute(action: string, params: object = {}, message = '') {
    attempt(async () => {
      const next = await api(action, { id, rev, ...params })
      if (action === 'duplicate' || action === 'restore') open(next)
      else {
        setProject(next)
        if (action === 'save') setFlow(next.draft)
      }
      setNotice(message)
    })
  }
  const sales: SalesProps | undefined = project
    ? { id: project.id, orders: project.orders, revenue: project.revenue, attempt, act: execute }
    : undefined
  const back = () => {
    if (safe())
      attempt(async () => {
        await refresh()
        open()
        setPrompt('')
      })
  }
  const start = (mode: string) =>
    execute(
      'start',
      { mode },
      mode === 'local'
        ? t(
            'Local runner started. Send /start to subscribe.',
            'Exécution locale démarrée. Envoyez /start pour vous abonner.',
          )
        : t('Telegram polling enabled.', 'Écoute Telegram activée.'),
    )
  const status = (p: Entry) =>
    p.running ? p.mode + ' · v' + p.live : p.live ? t('Paused', 'En pause') : t('Draft', 'Brouillon')
  return (
    <>
      <header>
        <div className="shell row spread">
          <button
            className="brand row"
            onClick={
              loadState === 'failed'
                ? () => {
                    selectPanel('build', '')
                    loadStudio()
                  }
                : back
            }
          >
            <img src="/icon.svg" width="36" height="36" alt="" />
            CodeRocket <span className="pill">Core</span>
          </button>
          <div className="row">
            <a className="lang" href={fr ? '/fr/demo' : '/demo'}>
              {t('Demo', 'Démo')}
            </a>
            <span className="localHint">
              <i />
              {t('On this device', 'Sur cet appareil')}
            </span>
            <a className="lang" href={(fr ? '/' : '/fr') + location.search} hrefLang={fr ? 'en' : 'fr'}>
              {fr ? 'EN' : 'FR'}
            </a>
            <IconButton
              label={t('Theme', 'Thème')}
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
            >
              {theme === 'light' ? <Moon /> : <Sun />}
            </IconButton>
          </div>
        </div>
      </header>
      <main className="shell" aria-busy={opening || busy}>
        {!opening && (error || notice || busy) && (
          <div className={'toast row ' + (error ? 'error' : '')} role={error ? 'alert' : 'status'}>
            {error ? <TriangleAlert /> : busy ? <RefreshCw className="spin" /> : <Check />}
            {error || (busy ? t('Working…', 'En cours…') : notice)}
            <button
              aria-label={t('Close', 'Fermer')}
              onClick={() => {
                setError('')
                setNotice('')
              }}
            >
              ×
            </button>
          </div>
        )}
        <fieldset disabled={busy}>
          {opening ? (
            <div role="status" className="openingStudio row">
              <RefreshCw size={17} className="spin" aria-hidden="true" />
              {t('Opening Studio…', 'Ouverture du Studio…')}
            </div>
          ) : loadState === 'failed' ? (
            <section className="surface stack" role="alert">
              <h2>{t('Couldn’t open Studio.', 'Impossible d’ouvrir le Studio.')}</h2>
              <p>
                {t(
                  'Check that Core is running and this project still exists.',
                  'Vérifiez que Core est démarré et que ce projet existe encore.',
                )}
              </p>
              <div className="row wrap">
                <Button tone="primary" onClick={loadStudio}>
                  {t('Retry', 'Réessayer')}
                </Button>
                {location.search && (
                  <a className="btn quiet" href={location.pathname}>
                    {t('My bots', 'Mes bots')}
                  </a>
                )}
              </div>
            </section>
          ) : !project || !flow ? (
            <div className="home">
              {home.bots.length > 0 && (
                <section>
                  <h2>
                    <FolderOpen />
                    {t('My bots', 'Mes bots')}
                  </h2>
                  <div className="grid">
                    {home.bots.map((b) => (
                      <button
                        key={b.id}
                        className="card row"
                        onClick={() => attempt(async () => open(await api('detail', { id: b.id })))}
                      >
                        <span className="grow">
                          <b>{b.name}</b>
                          <small>
                            {status(b)} · {t('Saved', 'Sauvegardé')} v{b.rev}
                          </small>
                        </span>
                        <ChevronRight />
                      </button>
                    ))}
                  </div>
                </section>
              )}
              <section className="intro">
                <div className="kicker row">
                  <Telegram size={23} />
                  {t('TELEGRAM BOT STUDIO', 'STUDIO DE BOTS TELEGRAM')}
                </div>
                <h1>{t('What bot do you want to build?', 'Quel bot voulez-vous créer ?')}</h1>
                <form
                  className="surface prompt"
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!prompt.trim()) return
                    if (containsCredential(prompt)) return setError(errors.credential)
                    attempt(async () => {
                      const flow = await api('generate', { prompt, locale: l, provider: model })
                      open(await api('create', { flow }))
                    })
                  }}
                >
                  <textarea
                    aria-label={t('Bot idea', 'Idée de bot')}
                    rows={3}
                    maxLength={4000}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder={t(
                      'Alert me when BTC rises above $70,000…',
                      'Préviens-moi quand le BTC dépasse 70 000 $…',
                    )}
                  />
                  <div className="row spread">
                    <ModelPicker fr={fr} providers={home.providers} value={model} onChange={setModel} />
                    <Button tone="primary" type="submit" disabled={!prompt.trim()}>
                      {t('Create bot', 'Créer le bot')}
                      <ArrowRight />
                    </Button>
                  </div>
                </form>
                <small>
                  {model === 'Local'
                    ? t(
                        'Local rules work offline. Or start from a template below.',
                        'Les règles locales fonctionnent hors ligne. Vous pouvez aussi choisir un modèle.',
                      )
                    : t(
                        'Your request goes to your chosen provider using your own key.',
                        'La demande utilise votre propre clé auprès du fournisseur choisi.',
                      )}
                </small>
              </section>
              <div className="row spread wrap">
                <h2>
                  <Layers />
                  {t('Templates', 'Modèles')}
                </h2>
                <Button onClick={() => create(blankBot(fr))}>
                  {t('Start from scratch', 'Partir de zéro')}
                </Button>
                <Button onClick={() => create(eventDesk(fr))}>
                  {t('Event signups', 'Inscriptions événement')}
                </Button>
                <input
                  hidden
                  ref={upload}
                  type="file"
                  accept=".json"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (!file) return
                    attempt(async () => {
                      if (file.size > 300000) throw Error('validation')
                      const parsed = scenario.safeParse(JSON.parse(await file.text()))
                      if (!parsed.success) throw Error('validation')
                      if (
                        parsed.data.steps.some((s) => s.kind === 'script') &&
                        !confirm(
                          t(
                            'This flow contains sandboxed scripts. Import it for review?',
                            'Ce scénario contient des scripts isolés. L’importer pour révision ?',
                          ),
                        )
                      )
                        return
                      open(await api('create', { flow: parsed.data }))
                    })
                  }}
                />
                <Button onClick={() => upload.current?.click()}>
                  <FileUp />
                  {t('Import JSON', 'Importer un JSON')}
                </Button>
              </div>
              <Tabs
                name={t('Library', 'Bibliothèque')}
                selected={filter}
                onSelect={setFilter}
                items={groupNames()}
              />
              <div className="grid">
                {filter === 'workflows' || filter === 'business'
                  ? recipes(fr)
                      .filter((r) => filter !== 'business' || r.business)
                      .map((r) => (
                        <button className="card" key={r.slug} onClick={() => create(r.build())}>
                          <Art k={r.kinds[0]} />
                          <b>{r.title}</b>
                          <small>{filter === 'business' ? r.business : r.summary}</small>
                        </button>
                      ))
                  : filter === 'community'
                    ? home.templates.map((f) => (
                        <button className="card" key={f.name} onClick={() => create(f)}>
                          <Art k={f.steps[0].kind} />
                          <b>{f.name}</b>
                          <small>{f.steps.map((s) => label(s.kind, l)).join(' · ')}</small>
                        </button>
                      ))
                    : kinds
                        .filter((k) => filter === 'all' || group(k) === filter)
                        .map((k) => (
                          <button className="card" key={k} onClick={() => create(template(k, l))}>
                            <Art k={k} />
                            <b>{label(k, l)}</b>
                            <small>{description(k, l)}</small>
                          </button>
                        ))}
              </div>
            </div>
          ) : (
            <>
              <div className="row spread wrap top">
                <button className="row return" onClick={back}>
                  <ArrowLeft />
                  {t('My bots', 'Mes bots')}
                </button>
                <div className="row wrap">
                  <IconButton
                    label={t('Duplicate', 'Dupliquer')}
                    disabled={dirty}
                    onClick={() => execute('duplicate')}
                  >
                    <Copy />
                  </IconButton>
                  <Button
                    disabled={dirty}
                    onClick={() => {
                      location.href = '/api/export?id=' + id + '&rev=' + rev
                    }}
                  >
                    <Download />
                    {t('Export code', 'Exporter le code')}
                  </Button>
                  <Button
                    disabled={!dirty || !valid}
                    tone="primary"
                    onClick={() => execute('save', { flow }, t('Version saved', 'Version enregistrée'))}
                  >
                    <Save />
                    {t('Save', 'Enregistrer')}
                  </Button>
                </div>
              </div>
              <div className="row wrap title">
                <h1>{flow.name || '…'}</h1>
                <span className="pill">{status(project)}</span>
                <small>
                  v{rev}
                  {dirty ? t(' · Unsaved', ' · Modifié') : ''}
                </small>
              </div>
              <div className="row wrap spread nav">
                <SectionTabs
                  icons={{
                    build: Blocks,
                    run: Play,
                    history: History,
                    logs: ListChecks,
                    settings: Settings2,
                  }}
                  name={t('Studio sections', 'Sections du studio')}
                  selected={panel}
                  onSelect={(v) => {
                    selectPanel(v)
                    setNotice('')
                    setError('')
                  }}
                  items={[
                    ['build', t('Build', 'Créer')],
                    ['run', t('Run', 'Exécuter')],
                    ['history', t('History', 'Historique')],
                    ['logs', t('Logs', 'Journaux')],
                    ['settings', t('Settings', 'Réglages')],
                  ]}
                />
                {panel === 'build' && (
                  <Button tone="ink" disabled={dirty} onClick={() => selectPanel('run')}>
                    <Play />
                    {t('Run bot', 'Lancer le bot')}
                  </Button>
                )}
              </div>
              {dirty && (
                <p className="hint">
                  {!valid
                    ? t(
                        'Complete the highlighted block fields before saving.',
                        'Complétez les champs des blocs avant de sauvegarder.',
                      )
                    : t(
                        'Save this draft before running or exporting it.',
                        'Enregistrez le brouillon avant de le lancer ou de l’exporter.',
                      )}
                </p>
              )}
              {panel === 'build' ? (
                <div className="columns">
                  <div className="stack">
                    <Builder
                      key={id}
                      viewKey={id}
                      {...{
                        flow,
                        change: setFlow,
                        sales,
                        fr,
                        attempt,
                        providers: ['Local', ...home.providers.filter((v) => v !== 'Local')],
                      }}
                    />
                    {home.plugins.length > 0 && (
                      <Section title="Plugins">
                        {home.plugins.map((p) => (
                          <Button
                            key={p.name}
                            disabled={flow.steps.length >= 24}
                            onClick={() =>
                              setFlow({
                                ...flow,
                                steps: [
                                  ...flow.steps,
                                  {
                                    ...block('script', flow.locale),
                                    key: p.command,
                                    text: 'plugin:' + p.name,
                                  },
                                ],
                              })
                            }
                          >
                            <Plus />
                            {p.description}
                          </Button>
                        ))}
                      </Section>
                    )}
                  </div>
                  <Simulator flow={flow} fr={fr} />
                </div>
              ) : panel === 'history' ? (
                <Section title={t('Version history', 'Historique des versions')}>
                  {project.history.map((v) => (
                    <div className="row spread wrap item" key={v.rev}>
                      <History />
                      <b>v{v.rev}</b>
                      <small className="grow">{v.created} UTC</small>
                      <Button
                        disabled={dirty || v.rev === rev}
                        onClick={() =>
                          execute(
                            'restore',
                            { version: v.rev },
                            t('Restored as a new draft', 'Restaurée dans une nouvelle version'),
                          )
                        }
                      >
                        {t('Restore', 'Restaurer')} v{v.rev}
                      </Button>
                    </div>
                  ))}
                </Section>
              ) : panel === 'settings' ? (
                <div className="columns">
                  <Section title={t('Connections', 'Connexions')}>
                    <p>
                      {t(
                        'Add your keys to .env and recreate the container. Credentials stay on this server.',
                        'Ajoutez vos clés à .env puis recréez le conteneur. Les clés restent sur ce serveur.',
                      )}
                    </p>
                    <code>docker compose up -d --force-recreate</code>
                    <b>
                      Telegram ·{' '}
                      {project.telegramConfigured
                        ? t('Token configured', 'Jeton configuré')
                        : t('No token', 'Aucun jeton')}
                    </b>
                    {project.telegramConfigured && <ProfileButton id={project.id} fr={fr} flow={flow} />}
                    <small>TELEGRAM_TOKEN · TELEGRAM_TOKENS_JSON</small>
                    <code>{id}</code>
                    <b>{t('Available providers', 'Fournisseurs disponibles')}</b>
                    <p>{home.providers.join(' · ')}</p>
                    <small>OPENAI_API_KEY · ANTHROPIC_API_KEY</small>
                  </Section>
                  <Section title={t('Connectors', 'Connecteurs')}>
                    <Plug />
                    <p>
                      {t(
                        'Use CONNECTORS_JSON to configure HTTPS sources and destinations. See README for the formats.',
                        'Configurez les sources et destinations HTTPS dans CONNECTORS_JSON. Les formats sont dans le README.',
                      )}
                    </p>
                    <small>
                      rss · source · n8n · make · discord · webhook · sheets · database · rest · channel
                      · payments
                    </small>
                    <b>{t('Inbound events', 'Événements entrants')}</b>
                    <code>POST /hooks/{id}</code>
                    <small>Authorization · Bearer INBOUND_SECRET</small>
                  </Section>
                </div>
              ) : (
                <div className="stack">
                  {panel === 'run' && (
                    <div className="columns">
                      <div className="stack">
                        <Section title={t('Run saved version', 'Exécuter la version enregistrée')}>
                          <p>
                            {t(
                              'Local mode delivers to this studio. Telegram mode sends real messages and may use your paid APIs.',
                              'Le mode local livre ici. Le mode Telegram envoie des messages réels et peut utiliser vos API payantes.',
                            )}
                          </p>
                          <Button tone="primary" disabled={dirty} onClick={() => start('local')}>
                            <Terminal />
                            {t('Run locally', 'Lancer localement')} v{rev}
                          </Button>
                          <Button
                            disabled={dirty || !project.telegramConfigured}
                            onClick={() => {
                              if (
                                confirm(
                                  t(
                                    'Start sending real Telegram messages with this bot?',
                                    'Activer les envois réels de ce bot sur Telegram ?',
                                  ),
                                )
                              )
                                start('telegram')
                            }}
                          >
                            <Telegram />
                            {t('Run on Telegram', 'Lancer sur Telegram')}
                          </Button>
                          {!project.telegramConfigured && (
                            <small>
                              {t(
                                'Add a bot token in Settings to use Telegram.',
                                'Ajoutez un jeton dans Réglages pour utiliser Telegram.',
                              )}
                            </small>
                          )}
                          {Boolean(project.running) && (
                            <Button tone="danger" onClick={() => execute('pause')}>
                              <Square />
                              {t('Pause', 'Suspendre')}
                            </Button>
                          )}
                        </Section>
                      </div>
                      {project.running && project.mode === 'local' ? (
                        <Events
                          key={id + '-' + project.live}
                          submit={(event) =>
                            attempt(async () => {
                              const result = await api('event', { id, event })
                              setProject(await api('detail', { id }))
                              setNotice(
                                result.count +
                                  ' ' +
                                  t('notification(s) queued', 'notification(s) en file'),
                              )
                            })
                          }
                        />
                      ) : (
                        <Section title={t('Current status', 'État actuel')}>
                          <Radio />
                          <b>{status(project)}</b>
                          <p>
                            {project.username
                              ? '@' + project.username
                              : t(
                                  'Run locally to inject a test event.',
                                  'Lancez en local pour injecter un événement.',
                                )}
                          </p>
                        </Section>
                      )}
                    </div>
                  )}
                  <Section title={t('Local logs', 'Journaux locaux')}>
                    <Button onClick={() => execute('detail')}>
                      <RefreshCw />
                      {t('Refresh', 'Actualiser')}
                    </Button>
                    <div className="logs">
                      {project.logs.map((entry) => (
                        <div className="row wrap item" key={entry.id}>
                          <small>{entry.created} UTC</small>
                          <b>{entry.kind}</b>
                          <span>{entry.detail}</span>
                        </div>
                      ))}
                    </div>
                  </Section>
                  {panel === 'logs' && (
                    <>
                      <Section title={t('Collected records', 'Données collectées')}>
                        {project.records.map((r) => (
                          <div className="row wrap item" key={r.id}>
                            <b>{r.kind}</b>
                            <small>
                              {r.mode} · {r.chat}
                            </small>
                            <span>{r.value}</span>
                          </div>
                        ))}
                      </Section>
                      <Section title={t('Sales', 'Ventes')}>
                        <Sales fr={fr} data={sales} />
                      </Section>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </fieldset>
      </main>
    </>
  )
}
function Events({ submit }: { submit: (event: unknown) => void }) {
  const [type, choose] = useState('message'),
    [message, setMessage] = useState('/start'),
    [key, setKey] = useState('BTC'),
    [value, setValue] = useState('71000')
  return (
    <Section title={t('Send a local event', 'Envoyer un événement local')}>
      <Tabs
        name={t('Event', 'Événement')}
        selected={type}
        onSelect={choose}
        items={[
          ['message', 'Message'],
          ['price', t('Price', 'Prix')],
          ['hook', 'Webhook'],
          ['rss', 'RSS'],
        ]}
      />
      {type !== 'message' && (
        <Field title={t('Key', 'Clé')}>
          <input value={key} onChange={(e) => setKey(e.target.value)} />
        </Field>
      )}
      {type === 'price' ? (
        <Field title={t('Value', 'Valeur')}>
          <input type="number" value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
      ) : (
        <Field title="Message">
          <input value={message} onChange={(e) => setMessage(e.target.value)} />
        </Field>
      )}
      <Button
        tone="ink"
        onClick={() =>
          submit(
            type === 'message'
              ? { type, text: message }
              : type === 'price'
                ? { type, key, value: Number(value) }
                : { type, key, text: message, id: crypto.randomUUID() },
          )
        }
      >
        <Play />
        {t('Send event', 'Envoyer')}
      </Button>
    </Section>
  )
}
function group(k: Kind) {
  return ['price', 'stock', 'crypto', 'rss', 'summary', 'schedule', 'hook'].includes(k)
    ? 'alerts'
    : ['shop', 'deal', 'channel', 'member', 'booking', 'lead'].includes(k)
      ? 'sell'
      : 'chat'
}
function groupNames() {
  return [
    ['all', t('All', 'Tout')],
    ['alerts', t('Alerts', 'Alertes')],
    ['sell', t('Sales blocks', 'Blocs de vente')],
    ['business', t('Business templates', 'Modèles business')],
    ['chat', t('Interactions', 'Interactions')],
    ['workflows', t('Use cases', 'Cas d’usage')],
    ['community', t('Community', 'Communauté')],
  ]
}
createRoot(document.getElementById('root')!).render(<App />)
