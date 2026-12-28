import { Picker } from './controls'
import { Plus, Trash2, X } from 'lucide-react'
import type { Step } from '../engine'
import { tFor } from './common'
import { IconButton } from './kit'

// Persist the existing portable question format, including imported templates.
// Preserve spaces while typing. The engine trims answers when the bot runs.
export function QuestionEditor({
  step,
  fr,
  update,
}: {
  step: Step
  fr: boolean
  update: (s: Step) => void
}) {
  const t = tFor(fr),
    list = step.questions ?? []
  if (!list.length)
    return (
      <small>
        {t(
          'Ask questions one at a time to collect a complete request.',
          'Posez des questions une par une pour recueillir une demande complète.',
        )}
      </small>
    )
  return (
    <div className="crQuestions">
      <small>
        {t(
          'Telegram asks in this order. Leave choices empty for a written answer.',
          'Telegram pose les questions dans cet ordre. Sans choix, la réponse est libre.',
        )}
      </small>
      {list.map((line, i) => {
        const [prompt, ...options] = line.split('|')
        const conditions = list.slice(0, i).flatMap((q, source) =>
          q
            .split('|')
            .slice(1)
            .map((text, choice) => ({
              label: 'Q' + (source + 1) + ' · ' + text,
              value: source + '-' + choice,
            })),
        )
        const condition = step.branches?.find((b) => b.question === i)
        const title = t('Question ', 'Question ') + (i + 1)
        function change(next: string[]) {
          const encoded = next.join('|')
          if (encoded.length <= 240)
            update({
              ...step,
              branches: step.branches?.filter(
                (b) => b.source !== i || next[b.choice + 1] === options[b.choice],
              ),
              questions: list.map((q, j) => (i === j ? encoded : q)),
            })
        }
        return (
          <fieldset key={i}>
            <div className="row">
              <label className="field grow">
                {title}
                <input
                  data-part="questions"
                  value={prompt}
                  maxLength={240}
                  placeholder={t('What do you need?', 'Quel est votre besoin ?')}
                  onChange={(e) => change([e.target.value.replaceAll('|', ''), ...options])}
                />
              </label>
              <IconButton
                label={t('Remove question', 'Retirer la question') + ' ' + (i + 1)}
                onClick={() => {
                  const remaining = list.filter((_, j) => i !== j)
                  update({
                    ...step,
                    branches: step.branches
                      ?.filter((b) => b.question !== i && b.source !== i)
                      .map((b) => ({
                        ...b,
                        source: b.source > i ? b.source - 1 : b.source,
                        question: b.question > i ? b.question - 1 : b.question,
                      })),
                    questions: remaining.length ? remaining : undefined,
                  })
                }}
              >
                <Trash2 size={16} />
              </IconButton>
            </div>
            {conditions.length > 0 && (
              <div className="stack">
                <small>{t('Ask this question', 'Poser cette question')}</small>
                <Picker
                  label={t('Ask this question', 'Poser cette question') + ' ' + (i + 1)}
                  value={condition ? condition.source + '-' + condition.choice : 'always'}
                  options={[{ value: 'always', label: t('Always', 'Toujours') }, ...conditions]}
                  onChange={(v) => {
                    const branches = (step.branches || []).filter((b) => b.question !== i)
                    if (v !== 'always') {
                      const [source, choice] = v.split('-').map(Number)
                      branches.push({ question: i, source, choice })
                    }
                    update({ ...step, branches: branches.length ? branches : undefined })
                  }}
                />
              </div>
            )}
            <div className="crOptions">
              {options.map((option, j) => {
                const name = title + ' · ' + t('Choice ', 'Choix ') + (j + 1)
                return (
                  <div key={j} className="row">
                    <input
                      aria-label={name}
                      placeholder={t('Choice ', 'Choix ') + (j + 1)}
                      maxLength={240}
                      value={option}
                      onChange={(e) =>
                        change([
                          prompt,
                          ...options.map((v, k) => (k === j ? e.target.value.replaceAll('|', '') : v)),
                        ])
                      }
                    />
                    <IconButton
                      label={t('Remove ', 'Retirer ') + name}
                      onClick={() => change([prompt, ...options.filter((_, k) => j !== k)])}
                    >
                      <X size={15} />
                    </IconButton>
                  </div>
                )
              })}
            </div>
            <div className="row spread">
              {options.length < 10 && (
                <button
                  type="button"
                  className="crOptionAdd"
                  aria-label={t('Add choice', 'Ajouter un choix') + ' · ' + title}
                  disabled={line.length > 237}
                  onClick={(e) => {
                    const wrap = e.currentTarget.closest('fieldset')
                    change([prompt, ...options, ''])
                    requestAnimationFrame(() =>
                      wrap
                        ?.querySelector<HTMLInputElement>('.crOptions > div:last-child input')
                        ?.focus(),
                    )
                  }}
                >
                  <Plus size={15} />
                  {t('Add choice', 'Ajouter un choix')}
                </button>
              )}
              {line.length > 190 && <small>{line.length}/240</small>}
            </div>
          </fieldset>
        )
      })}
    </div>
  )
}
