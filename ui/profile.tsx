import { useEffect, useRef, useState } from 'react'
import { Camera, Check, CircleUserRound, Plus, Trash2, X } from 'lucide-react'
import type { Flow } from '../engine'
import { label } from '../engine'
import { containsCredential } from '../lib/credentials'
import { api, tFor } from './common'
import { Button, IconButton } from './kit'
import { crop, origin } from './portrait'

type Menu = { command: string; description: string }
type Profile = {
  target: string
  username: string
  name: string
  description: string
  short_description: string
  commands: Menu[]
  photo?: string | null
}
type Props = {
  id: string
  fr: boolean
  flow: Flow
  // Static first-party assets supplied by the host, never by a bot or prompt.
  portraits?: readonly { src: string; label: string }[]
}

export function ProfileButton({ id, fr, flow, portraits }: Props) {
  const dialog = useRef<HTMLDialogElement>(null),
    file = useRef<HTMLInputElement>(null)
  const [initial, setInitial] = useState<Profile>(),
    [draft, setDraft] = useState<Profile>()
  const [error, warn] = useState(''),
    [busy, wait] = useState(false),
    [review, confirm] = useState(false)
  const [image, show] = useState<ImageBitmap>(),
    [pos, move] = useState(origin)
  const [picked, setPicked] = useState('')
  const t = tFor(fr)
  useEffect(() => () => image?.close(), [image])
  function update(p: Partial<Profile>) {
    setDraft((d) => d && { ...d, ...p })
    warn('')
    confirm(false)
  }
  async function load() {
    wait(true)
    warn('')
    confirm(false)
    show(undefined)
    setInitial(undefined)
    setDraft(undefined)
    try {
      const p = await api('profile', { id, request: { read: true } })
      setInitial(p)
      setDraft(p)
    } catch {
      warn(
        t(
          'Could not read the Telegram profile. Check the connection and try again.',
          'Lecture du profil impossible. Vérifiez la connexion Telegram et réessayez.',
        ),
      )
    } finally {
      wait(false)
    }
  }
  async function pick(f: File | HTMLImageElement) {
    warn('')
    wait(true)
    try {
      if (f instanceof File) {
        if (!['image/jpeg', 'image/webp', 'image/png'].includes(f.type) || f.size > 8 * 1024 * 1024)
          throw Error()
      } else {
        await f.decode()
      }
      const img = await createImageBitmap(f)
      const photo = img.width * img.height <= 36000000 ? crop(img, origin) : ''
      if (!photo) {
        img.close()
        throw Error()
      }
      show(img)
      setPicked(f instanceof File ? '' : f.getAttribute('src') || '')
      move(origin)
      update({ photo })
    } catch {
      warn(
        f instanceof File
          ? t(
              'Choose a JPG, PNG or WebP under 8 MB, up to 36 megapixels.',
              'Choisissez un JPG, PNG ou WebP de moins de 8 Mo, jusqu’à 36 mégapixels.',
            )
          : t(
              'This avatar could not load. Try another one.',
              'Cet avatar est indisponible. Essayez un autre.',
            ),
      )
    } finally {
      wait(false)
    }
  }
  const fields = {
    photo: t('Picture', 'Photo'),
    name: t('Display name', 'Nom affiché'),
    short_description: t('Bio', 'Bio'),
    description: t('Before Start', 'Avant de démarrer'),
    commands: t('Command menu', 'Menu des commandes'),
  }
  const keys = (Object.keys(fields) as (keyof typeof fields)[]).filter(
    (k) => draft && initial && JSON.stringify(initial[k]) !== JSON.stringify(draft[k]),
  )
  const diff = Object.fromEntries(keys.map((k) => [k, draft?.[k]]))
  const sensitive = containsCredential({ ...diff, photo: undefined })
  const duplicated =
    draft && new Set(draft.commands.map((c) => c.command)).size !== draft.commands.length
  async function apply() {
    if (!draft || !keys.length || sensitive || duplicated || busy) return
    wait(true)
    warn('')
    try {
      const r = await api('profile', { id, request: { target: draft.target, changes: diff } })
      if (!r.complete) {
        setInitial(
          (p) => p && { ...p, ...Object.fromEntries(r.done.map((k: keyof Profile) => [k, draft[k]])) },
        )
        if (r.done.includes('photo')) show(undefined)
        warn(
          t(
            'Telegram did not accept all changes. Applied fields',
            'Telegram n’a pas tout accepté. Champs modifiés',
          ) +
            ' · ' +
            (r.done.map((k: keyof typeof fields) => fields[k]).join(', ') || t('None', 'Aucun')),
        )
      } else {
        setInitial(draft)
        show(undefined)
        warn(t('Public profile updated on Telegram.', 'Profil public mis à jour sur Telegram.'))
      }
    } catch {
      warn(
        t(
          'Could not confirm the update. Reopen the profile to check it.',
          'Mise à jour non confirmée. Rouvrez le profil pour vérifier.',
        ),
      )
    } finally {
      wait(false)
      confirm(false)
    }
  }
  function suggest() {
    const rows: Menu[] = [{ command: 'start', description: t('Start here', 'Démarrer') }]
    for (const step of flow.steps) {
      if (!/^\/[a-z0-9_]{1,32}$/.test(step.key) || rows.some((c) => c.command === step.key.slice(1)))
        continue
      rows.push({ command: step.key.slice(1), description: label(step.kind, fr ? 'fr' : 'en') })
    }
    if (!rows.some((c) => c.command === 'stop'))
      rows.push({ command: 'stop', description: t('Stop messages', 'Arrêter les messages') })
    update({ commands: rows.slice(0, 100) })
  }
  const exit = () => {
    if (
      !busy &&
      (!keys.length ||
        window.confirm(t('Discard profile edits?', 'Abandonner les modifications du profil ?')))
    )
      dialog.current?.close()
  }
  return (
    <>
      <Button
        type="button"
        onClick={() => {
          dialog.current?.showModal()
          void load()
        }}
        aria-haspopup="dialog"
      >
        <Camera size={17} />
        {t('Edit Telegram profile', 'Modifier le profil Telegram')}
      </Button>
      <dialog
        ref={dialog}
        className="crProfile"
        aria-labelledby={'profile-' + id}
        onCancel={(e) => {
          e.preventDefault()
          exit()
        }}
        onClose={() => {
          show(undefined)
          setDraft(undefined)
          setInitial(undefined)
        }}
      >
        <div className="row spread">
          <h2 id={'profile-' + id}>{t('Telegram profile', 'Profil Telegram')}</h2>
          <IconButton label={t('Close', 'Fermer')} disabled={busy} onClick={exit}>
            <X />
          </IconButton>
        </div>
        {busy && !draft && <p role="status">{t('Reading profile…', 'Lecture du profil…')}</p>}
        {!draft && !busy && <Button onClick={load}>{t('Try again', 'Réessayer')}</Button>}
        {draft && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!review) confirm(true)
            }}
          >
            <div className="crIdentity">
              {draft.photo ? (
                <img alt={fields.photo} src={draft.photo} />
              ) : (
                <CircleUserRound size={76} />
              )}
              <div>
                <b>{draft.name}</b>
                <small>@{draft.username}</small>
                <p>{draft.short_description}</p>
              </div>
            </div>
            {!review ? (
              <fieldset disabled={busy} className="crProfileForm">
                {!!portraits?.length && (
                  <div
                    className="crPortraits"
                    role="group"
                    aria-label={t('Avatar options', 'Choix de l’avatar')}
                  >
                    <b>
                      {t(
                        'Pick an avatar or upload your own',
                        'Choisissez un avatar ou importez le vôtre',
                      )}
                    </b>
                    <div className="crPortraitsGrid">
                      {portraits.map(({ src, label }) => {
                        const active = !!image && picked === src
                        return (
                          <button
                            key={src}
                            aria-pressed={active}
                            type="button"
                            onClick={(e) => {
                              const img = e.currentTarget.querySelector('img')
                              if (img && !active) void pick(img)
                            }}
                          >
                            <img src={src} width={54} height={54} alt="" />
                            <span>{label}</span>
                            {active && <Check size={17} aria-hidden="true" />}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
                <div className="row flexible">
                  <input
                    hidden
                    ref={file}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      e.target.value = ''
                      if (f) void pick(f)
                    }}
                  />
                  <Button type="button" onClick={() => file.current?.click()}>
                    <Camera size={17} />
                    {portraits?.length
                      ? t('Upload a photo', 'Importer une photo')
                      : t('Choose photo', 'Choisir une photo')}
                  </Button>
                  {image && (
                    <Button
                      type="button"
                      onClick={() => {
                        show(undefined)
                        update({ photo: initial?.photo })
                      }}
                    >
                      {picked
                        ? t('Undo avatar', 'Annuler le choix')
                        : t('Undo crop', 'Annuler le recadrage')}
                    </Button>
                  )}
                  {initial?.photo !== null && draft.photo !== null && (
                    <Button
                      type="button"
                      onClick={() => {
                        show(undefined)
                        update({ photo: null })
                      }}
                    >
                      {t('Remove photo', 'Retirer la photo')}
                    </Button>
                  )}
                </div>
                {draft.photo === undefined && (
                  <small>{t('Current picture unavailable.', 'Photo actuelle indisponible.')}</small>
                )}
                {image && picked ? (
                  <small>
                    {t(
                      'Review before changing your public picture.',
                      'Vérifiez votre choix avant de modifier la photo publique.',
                    )}
                  </small>
                ) : image ? (
                  <div className="crCrop">
                    {(['zoom', 'x', 'y'] as const).map((k, i) => (
                      <label key={k}>
                        {['Zoom', t('Horizontal', 'Horizontal'), t('Vertical', 'Vertical')][i]}
                        <input
                          type="range"
                          min={i ? 0 : 1}
                          max={i ? 100 : 4}
                          step={i ? 1 : 0.05}
                          value={pos[k]}
                          onChange={(e) => {
                            const next = { ...pos, [k]: +e.target.value }
                            const photo = crop(image, next)
                            if (photo) {
                              move(next)
                              update({ photo })
                            }
                          }}
                        />
                      </label>
                    ))}
                  </div>
                ) : (
                  <small>
                    JPG · PNG · WebP · 8 {fr ? 'Mo' : 'MB'} ·{' '}
                    {t('Cropped locally before upload.', 'Recadrage local avant envoi.')}
                  </small>
                )}
                <label className="field">
                  {fields.name}
                  <input
                    required
                    maxLength={64}
                    value={draft.name}
                    onChange={(e) => update({ name: e.target.value })}
                  />
                </label>
                <label className="field">
                  {fields.short_description} · {draft.short_description.length}/120
                  <input
                    maxLength={120}
                    value={draft.short_description}
                    onChange={(e) => update({ short_description: e.target.value })}
                  />
                </label>
                <label className="field">
                  {t('Intro shown before /start', 'Présentation avant /start')} ·{' '}
                  {draft.description.length}/512
                  <textarea
                    rows={3}
                    maxLength={512}
                    value={draft.description}
                    onChange={(e) => update({ description: e.target.value })}
                  />
                </label>
                <details className="crMenu">
                  <summary>
                    {fields.commands} · {draft.commands.length}
                  </summary>
                  <p>
                    {t(
                      'Only list commands the bot handles. Suggestions replace this draft menu.',
                      'Listez les commandes gérées par le bot. La suggestion remplace ce brouillon de menu.',
                    )}
                  </p>
                  <Button type="button" onClick={suggest}>
                    {t('Suggest from project', 'Reprendre les commandes du projet')}
                  </Button>
                  {draft.commands.map((row, i) => (
                    <div className="row" key={i}>
                      <input
                        required
                        pattern="[a-z0-9_]{1,32}"
                        maxLength={32}
                        placeholder="start"
                        aria-label={t('Command', 'Commande') + ' ' + (i + 1)}
                        value={row.command}
                        onChange={(e) =>
                          update({
                            commands: draft.commands.map((c, j) =>
                              i === j
                                ? { ...c, command: e.target.value.toLowerCase().replace(/^\//, '') }
                                : c,
                            ),
                          })
                        }
                      />
                      <input
                        required
                        maxLength={256}
                        placeholder="Description"
                        aria-label={'Description ' + (i + 1)}
                        value={row.description}
                        onChange={(e) =>
                          update({
                            commands: draft.commands.map((c, j) =>
                              i === j ? { ...c, description: e.target.value } : c,
                            ),
                          })
                        }
                      />
                      <IconButton
                        label={t('Remove command', 'Retirer la commande') + ' ' + (i + 1)}
                        onClick={() => update({ commands: draft.commands.filter((_, j) => j !== i) })}
                      >
                        <Trash2 size={16} />
                      </IconButton>
                    </div>
                  ))}
                  {draft.commands.length < 100 && (
                    <Button
                      type="button"
                      onClick={() =>
                        update({ commands: [...draft.commands, { command: '', description: '' }] })
                      }
                    >
                      <Plus size={16} />
                      {t('Add command', 'Ajouter une commande')}
                    </Button>
                  )}
                </details>
                <small>
                  {t(
                    'Changes affect the default Telegram profile. Your project, @username and translations stay the same.',
                    'Modifie le profil par défaut dans Telegram. Le projet, l’identifiant @ et les traductions restent inchangés.',
                  )}
                </small>
                {sensitive && (
                  <small role="alert">{t('Remove credentials.', 'Retirez les secrets.')}</small>
                )}
                {duplicated && (
                  <small role="alert">
                    {t('Use unique commands.', 'Chaque commande doit être unique.')}
                  </small>
                )}
                <Button
                  tone="ink"
                  disabled={
                    !keys.length ||
                    !draft.name.trim() ||
                    sensitive ||
                    duplicated ||
                    draft.commands.some(
                      (c) => !c.description.trim() || !/^[a-z0-9_]{1,32}$/.test(c.command),
                    )
                  }
                >
                  {t('Review changes', 'Vérifier les modifications')}
                </Button>
              </fieldset>
            ) : (
              <div className="stack">
                <b>{t('Update the public profile now?', 'Modifier le profil public maintenant ?')}</b>
                <p>
                  {t(
                    'Visible immediately on Telegram, even if your project is a draft.',
                    'Visible immédiatement sur Telegram, même si le projet est en brouillon.',
                  )}
                </p>
                {keys.map((k) => (
                  <div key={k}>
                    <b>{fields[k]}</b>
                    <p>
                      {k === 'photo'
                        ? draft.photo
                          ? t('Replace', 'Remplacer')
                          : t('Remove', 'Supprimer')
                        : k === 'commands'
                          ? draft.commands
                              .map((r) => '/' + r.command + ' · ' + r.description)
                              .join('\n') || t('Clear menu', 'Vider le menu')
                          : draft[k] || t('Remove', 'Supprimer')}
                    </p>
                  </div>
                ))}
                <div className="row flexible">
                  <Button type="button" disabled={busy} onClick={() => confirm(false)}>
                    {t('Back', 'Retour')}
                  </Button>
                  <Button tone="primary" type="button" disabled={busy} onClick={apply}>
                    {busy ? '…' : t('Apply on Telegram', 'Appliquer sur Telegram')}
                  </Button>
                </div>
              </div>
            )}
          </form>
        )}
        {error && (
          <div className="crProfileNotice" role="status">
            {error}
          </div>
        )}
      </dialog>
    </>
  )
}
