import type { ButtonHTMLAttributes, ReactNode } from 'react'
export function Button({
  tone = 'quiet',
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'primary' | 'ink' | 'quiet' | 'danger' }) {
  return <button className={['btn', 'small', tone, className].join(' ')} {...rest} />
}
export function IconButton({
  label,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" className="icon" title={label} aria-label={label} {...rest} />
}
export function Tabs({
  items,
  selected,
  onSelect,
  name,
}: {
  items: string[][]
  selected: string
  onSelect: (v: string) => void
  name: string
}) {
  return (
    <div className="switch" role="group" aria-label={name}>
      {items.map(([id, text]) => (
        <button type="button" key={id} onClick={() => onSelect(id)} aria-pressed={selected === id}>
          {text}
        </button>
      ))}
    </div>
  )
}
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="surface stack">
      <h3>{title}</h3>
      {children}
    </section>
  )
}
export function Field({ title, children }: { title: string; children: ReactNode }) {
  return (
    <label className="field">
      {title}
      {children}
    </label>
  )
}
export function Telegram({ size = 24 }: { size?: number }) {
  return <img width={size} height={size} src="/telegram.svg" alt="" aria-hidden="true" />
}
