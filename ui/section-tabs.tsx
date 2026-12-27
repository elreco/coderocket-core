'use client'
import { useEffect, useRef } from 'react'
import type { LucideIcon } from 'lucide-react'

export function SectionTabs({
  name,
  icons,
  items,
  selected,
  onSelect,
}: {
  name: string
  icons: Record<string, LucideIcon>
  items: string[][]
  selected: string
  onSelect: (id: string) => void
}) {
  const group = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const rail = group.current,
      button = rail?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (!rail || !button || rail.clientWidth >= rail.scrollWidth) return
    rail.scrollLeft = button.offsetLeft - (rail.clientWidth - button.offsetWidth) / 2
  }, [selected])
  return (
    <div
      ref={group}
      className="studioTabs"
      role="group"
      aria-label={name}
      onKeyDown={(e) => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'End', 'Home'].includes(e.key)) return
        const buttons = [...e.currentTarget.querySelectorAll('button')]
        const i = buttons.indexOf(e.target as HTMLButtonElement)
        if (i < 0) return
        e.preventDefault()
        const to =
          e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? buttons.length - 1
              : (i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + buttons.length) %
                buttons.length
        buttons[to]?.focus()
      }}
    >
      {items.map(([id, text]) => {
        const Icon = icons[id]
        return (
          <button
            type="button"
            key={id}
            aria-pressed={selected === id}
            aria-current={selected === id ? 'page' : undefined}
            onClick={() => onSelect(id)}
          >
            <Icon size={17} strokeWidth={1.9} aria-hidden="true" />
            <span>{text}</span>
          </button>
        )
      })}
    </div>
  )
}
