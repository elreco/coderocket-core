import { memo, useId, useRef, useState } from 'react'
import { CheckCheck, Smile, X } from 'lucide-react'
import { inlineRows, type Effect } from '../engine'
import { tFor } from './common'

// Original line drawings. Their colour follows the local chat theme. No remote wallpaper requests.
const drawings = [
  'M6 17Q9 10 17 10T28 18Q29 28 17 28T6 17ZM4 18L4 5L12 11M22 11L29 5L29 18M12 17v2M21 17v2M14 22q2 3 3 0q1 3 3 0M3 21H0M30 21h3',
  'M3 21Q9 8 21 9Q29 9 29 18Q29 26 18 26Q8 26 3 21ZM3 21L1 14L7 16M24 15v1M27 21q-5 2-6-2M16 23q-4 0-5-3M20 6q0-5 6-4M18 7q-2-5-6-3',
  'M10 19Q9 6 22 1Q29 14 19 24L10 19ZM11 12L4 16L4 22L10 19M23 18L24 25L19 30V23M10 23Q5 26 5 31Q12 30 14 25M15 11a3 3 0 1 1 6 1a3 3 0 1 1-6-1',
  'M4 23L15 5Q17 2 20 6L30 20Q31 24 28 25L7 28Q2 28 4 23ZM6 20Q12 17 17 21Q19 22 27 17M15 11h1m6 4h1m-13 1h2M7 25l2-2m4 2 2-2m5 1 2-2',
  'M4 16a12 12 0 1 0 24 0a12 12 0 1 0-24 0M7 11Q12 18 25 10M5 18Q18 22 27 16M0 24Q1 19 5 17M0 24Q22 25 32 9Q33 6 26 8M23 21l-4 2',
  'M3 15L30 3L24 29L15 21L10 26L9 18ZM9 18L24 9L12 20L10 26M12 20L15 21',
  'M5 11H25V22Q23 29 16 29Q7 29 5 22ZM25 14Q33 12 30 18Q29 22 25 22M10 7Q14 5 10 2M17 7Q20 5 17 2M11 17Q13 14 15 17Q17 14 19 17Q20 19 15 22Q10 19 11 17',
  'M3 15C3 6 15 5 16 12C20 1 32 7 28 17Q26 22 16 28Q5 23 3 15ZM7 14Q8 11 10 11M21 23l4-4',
  'M3 17Q4 7 16 7Q29 7 29 18Q29 25 22 25L10 25Q2 24 3 17ZM8 12H24Q27 12 26 18Q26 21 22 21H10Q5 21 8 12ZM12 15v3m8-3v3M16 7V4M14 2a2 2 0 1 0 4 0a2 2 0 1 0-4 0M9 29H23M3 14Q0 15 1 19m28-5q3 0 2 5',
  'M3 19Q4 12 10 13Q12 3 20 7Q25 8 24 14Q31 12 30 20Q29 25 22 25H10Q2 25 3 19ZM9 18v1m10-1v1m-6 2q1 1 2 0',
  'M3 13Q3 6 11 6H21Q29 6 29 13V18Q29 25 21 25H15L8 30L9 24Q3 23 3 17ZM9 16h1m5 0h1m5 0h1',
  'M8 16C-2 12 5 4 11 10C10 0 21 2 20 10C29 5 33 16 24 17C31 24 22 30 19 23C17 33 7 30 10 22C1 25 0 16 8 16ZM12 16a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
  'M6 7Q3 8 4 18Q4 29 16 29Q28 29 28 17Q29 6 23 6H9ZM9 6V3H21V6M12 17a5 5 0 1 0 10 0a5 5 0 1 0-10 0M7 11h3M20 24l3-2',
  'M30 20Q24 31 12 27Q2 23 4 12Q6 3 17 3Q10 9 16 17Q21 23 30 20ZM12 24l4 1M9 21l1 1M25 5v8M21 9h8',
  'M7 19L10 11H24L27 19Q27 24 23 26H11Q7 25 7 19ZM9 11L3 7L3 25L8 22M25 12L30 9L30 23L26 21M15 11L11 26M22 11L18 26',
  'M8 28Q4 23 6 19L10 8L12 2Q17 1 15 9L14 12L22 4Q26 1 26 6L21 14Q29 13 27 19Q26 29 15 30ZM9 16Q17 13 19 18Q20 21 14 21M21 14Q16 19 23 20L26 17M13 21L16 25',
]
// Stagger the motifs and scatter tiny details between them, leaving room for the text bubbles.
export const ChatPaper = memo(function ChatPaper() {
  const pattern = useId()
  return (
    <svg className="tgPaper" width="100%" height="100%" aria-hidden="true" focusable="false">
      <defs>
        <pattern id={pattern} patternUnits="userSpaceOnUse" width="356" height="316">
          <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
            {Array.from({ length: 42 }, (_, i) => {
              const row = Math.floor(i / 7),
                x = 26 + 50 * (i % 7) + (row % 2 ? 7 : -3),
                y = 26 + 53 * row + ((i % 3) - 1) * 3
              const d = drawings[(i * 7 + row * 5 + Math.floor(i / 11)) % drawings.length]
              const scale = 0.78 + ((i * 3) % 7) * 0.064
              return (
                <g key={i}>
                  <path
                    transform={`translate(${x} ${y}) rotate(${((i * 53) % 83) - 41}) scale(${scale}) translate(-16 -16)`}
                    d={d}
                    strokeWidth={1 / scale}
                  />
                  <path
                    transform={`translate(${x + 20} ${y + 19}) rotate(${i * 23})`}
                    d={
                      [
                        'M-4-1Q1-5 3-1T-2 3M5-5h1',
                        'M-4 0Q0 0 0-5Q0 0 4 0Q0 0 0 5Q0 0-4 0Z',
                        'M-4-1h1m5 3h1M1-4a2 2 0 1 1 0 .1',
                        'M-3-3L3 0L-3 3ZM4 4h1',
                      ][i % 4]
                    }
                  />
                </g>
              )
            })}
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${pattern})`} />
    </svg>
  )
})

export function avatarLetters(name: string) {
  const words = name.match(/[\p{L}\p{N}]+/gu) || []
  const letters = words.length > 1 ? [words[0]!, words.at(-1)!] : [...words]
  return (
    letters
      .map((w) => Array.from(w)[0])
      .join('')
      .toUpperCase() || 'B'
  )
}
export function localTime() {
  const date = new Date()
  return [date.getHours(), date.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':')
}
export function ChatBubble({
  text,
  mine,
  time,
  keys,
  onTap,
}: {
  text: string
  mine: boolean
  time: string
  keys?: Effect['buttons']
  onTap: (text: string, callback: string) => void
}) {
  return (
    <div className={'tgMessage' + (mine ? ' tgOutgoing' : '') + (keys?.length ? ' tgAttached' : '')}>
      <div className={'bubble' + (mine ? ' mine' : '')}>
        <span dir="auto">{text}</span>
        <span className="tgStamp" aria-hidden="true" data-time={time}>
          {mine && <CheckCheck size={16} strokeWidth={2.25} />}
        </span>
      </div>
      {!!keys?.length && <ChatKeys keys={keys} onTap={onTap} />}
    </div>
  )
}
export function ChatKeys({
  keys,
  onTap,
}: {
  keys: NonNullable<Effect['buttons']>
  onTap: (text: string, callback: string) => void
}) {
  return (
    <div className="crChatButtons">
      {inlineRows(keys).map((row) => (
        <div className="tgKeyRow" key={row[0].callback_data}>
          {row.map((b) => (
            <button type="button" key={b.callback_data} onClick={() => onTap(b.text, b.callback_data)}>
              {b.text}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

export function ChatComposer({
  fr,
  text,
  write,
  send,
}: {
  fr: boolean
  text: string
  write: (v: string) => void
  send: (v: string) => void
}) {
  const t = tFor(fr),
    input = useRef<HTMLInputElement>(null)
  const [emoji, pick] = useState(false)
  const close = () => pick(false)
  function insert(value: string) {
    const field = input.current
    if (!field) return
    const a = field.selectionStart ?? text.length,
      b = field.selectionEnd ?? a
    const updated = text.slice(0, a) + value + text.slice(b)
    if (updated.length > 4096) return
    write(updated)
    close()
    field.focus()
    requestAnimationFrame(() => field.setSelectionRange(a + value.length, a + value.length))
  }
  return (
    <form
      className="simForm tgComposer"
      onSubmit={(e) => {
        e.preventDefault()
        close()
        send(text)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          close()
          input.current?.focus()
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close()
      }}
    >
      {emoji && (
        <div className="tgEmoji" role="group" aria-label="Emoji">
          {['👍', '❤️', '😃', '😂', '🥰', '👏', '😊', '🤝', '🎁', '🔥', '✅', '🚀'].map((c) => (
            <button
              key={c}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insert(c)}
            >
              {c}
            </button>
          ))}
        </div>
      )}
      <div className="tgInput">
        <button
          type="button"
          className="tgEmojiButton"
          aria-label={t('Insert an emoji', 'Insérer un emoji')}
          aria-expanded={emoji}
          onClick={() => pick(!emoji)}
        >
          {emoji ? <X size={23} /> : <Smile size={23} strokeWidth={1.85} />}
        </button>
        <input
          ref={input}
          placeholder="Message"
          aria-label="Message Telegram"
          maxLength={4096}
          value={text}
          onChange={(e) => write(e.target.value)}
        />
      </div>
      <button className="tgSend" type="submit" disabled={!text.trim()} aria-label={t('Send', 'Envoyer')}>
        <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
          <path d="M3.3 2.8c-1.1-.48-1.99.48-1.7 1.53l1.97 6.05 10.77 1.6-10.77 1.63L1.6 19.7c-.29 1.03.63 1.99 1.7 1.5l18.13-8.1a1.18 1.18 0 0 0 0-2.2Z" />
        </svg>
      </button>
    </form>
  )
}
