'use client'

import { useSyncExternalStore } from 'react'
import * as Select from '@radix-ui/react-select'
import { Check, Monitor, Moon, Sun } from 'lucide-react'

const event = 'cr:appearance'
const modes = ['system', 'light', 'dark'] as const
type Mode = (typeof modes)[number]
const valid = (s?: string | null): Mode => (s === 'dark' || s === 'light' ? s : 'system')
const current = () => valid(document.documentElement.dataset.appearance)
const initial = (): Mode | null => null

function apply(mode: Mode) {
  const root = document.documentElement
  const dark =
    mode === 'system' ? window.matchMedia('(prefers-color-scheme: dark)').matches : mode === 'dark'
  root.dataset.appearance = mode
  root.dataset.theme = dark ? 'dark' : 'light'
}

function subscribe(render: () => void) {
  const system = window.matchMedia('(prefers-color-scheme: dark)')
  function refresh() {
    let saved = current()
    try {
      saved = valid(localStorage.getItem('theme'))
    } catch {
      // Storage can be disabled. Keep the current document usable.
    }
    apply(saved)
    render()
  }
  function storage(e: StorageEvent) {
    if (e.key === 'theme' || e.key === null) refresh()
  }
  function onSystemChange() {
    if (current() === 'system') apply('system')
  }
  refresh()
  system.addEventListener('change', onSystemChange)
  window.addEventListener('pageshow', refresh)
  window.addEventListener('storage', storage)
  window.addEventListener(event, render)
  return () => {
    system.removeEventListener('change', onSystemChange)
    window.removeEventListener('pageshow', refresh)
    window.removeEventListener('storage', storage)
    window.removeEventListener(event, render)
  }
}

function choose(value: string) {
  const mode = valid(value)
  apply(mode)
  try {
    if (mode === 'system') localStorage.removeItem('theme')
    else localStorage.setItem('theme', mode)
  } catch {}
  window.dispatchEvent(new Event(event))
}

export function ThemePicker({ fr }: { fr: boolean }) {
  const mode = useSyncExternalStore<Mode | null>(subscribe, current, initial)
  const selected = mode ?? 'system'
  const name = fr ? 'Changer de thème' : 'Switch theme'
  const choices = {
    system: { Icon: Monitor, label: fr ? 'Système' : 'System' },
    light: { Icon: Sun, label: fr ? 'Clair' : 'Light' },
    dark: { Icon: Moon, label: fr ? 'Sombre' : 'Dark' },
  }
  return (
    <Select.Root value={selected} onValueChange={choose}>
      <Select.Trigger
        type="button"
        className="icon crAppearance"
        aria-disabled={mode === null || undefined}
        aria-label={name}
        aria-description={choices[selected].label}
        title={name + ' · ' + choices[selected].label}
      >
        <Monitor className="appearanceSystem" size={18} aria-hidden />
        <Sun className="appearanceLight" size={18} aria-hidden />
        <Moon className="appearanceDark" size={18} aria-hidden />
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          className="crList crAppearanceList"
          position="popper"
          sideOffset={7}
          align="end"
          collisionPadding={12}
        >
          <Select.Viewport className="crSelectViewport">
            {modes.map((mode) => {
              const { label, Icon } = choices[mode]
              return (
                <Select.Item key={mode} value={mode} className="crChoice" textValue={label}>
                  <Icon size={18} aria-hidden />
                  <Select.ItemText>{label}</Select.ItemText>
                  <Select.ItemIndicator className="crSelected">
                    <Check size={17} aria-hidden />
                  </Select.ItemIndicator>
                </Select.Item>
              )
            })}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  )
}
