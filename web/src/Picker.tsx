import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'
import './picker.css'

type Choice<T> = {
  value: T
  name: string
  icon?: ReactNode
  note?: string
}

type Props<T> = {
  kind: 'token' | 'blocks' | 'network'
  label: string
  value: T
  items: Choice<T>[]
  change: (value: T) => void
}

// Keep keyboard focus on the trigger. Highlighting a choice never changes
// the selected asset, quote, or account until it is explicitly accepted.
export function Picker<T extends string | number>({ kind, label, value, items, change }: Props<T>) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [cursor, point] = useState<number | null>(null)
  const current = items.findIndex((i) => i.value === value)
  const item = items[current]
  const open = cursor !== null
  const accept = (i: number) => {
    point(null)
    trigger.current?.focus({ preventScroll: true })
    if (i !== current) change(items[i].value)
  }
  useLayoutEffect(() => {
    if (!open) return
    const button = trigger.current!,
      box = panel.current!
    const align = () => {
      const rect = button.getBoundingClientRect()
      const edge = 10,
        gap = 8
      const top = rect.top - edge - gap,
        bottom = innerHeight - rect.bottom - edge - gap
      const above = bottom < box.scrollHeight + 2 && top > bottom
      box.style.maxHeight = Math.max(0, above ? top : bottom) + 'px'
      box.style.top = (above ? rect.top - gap - box.offsetHeight : rect.bottom + gap) + 'px'
      const left = kind === 'blocks' ? rect.left : rect.right - box.offsetWidth
      box.style.left = Math.max(edge, Math.min(left, innerWidth - edge - box.offsetWidth)) + 'px'
      box.dataset.side = above ? 'above' : 'below'
      if (rect.bottom < 0 || rect.top > innerHeight) point(null)
    }
    const dismiss = (e: Event) => {
      if (!box.contains(e.target as Node) && !button.contains(e.target as Node)) point(null)
    }
    align()
    document.addEventListener('pointerdown', dismiss, true)
    document.addEventListener('focusin', dismiss)
    window.addEventListener('scroll', align, true)
    window.addEventListener('resize', align)
    return () => {
      document.removeEventListener('pointerdown', dismiss, true)
      document.removeEventListener('focusin', dismiss)
      window.removeEventListener('scroll', align, true)
      window.removeEventListener('resize', align)
    }
  }, [open, kind])
  useLayoutEffect(() => {
    if (cursor !== null && panel.current) {
      const el = panel.current.children[cursor] as HTMLElement
      if (el.offsetTop < panel.current.scrollTop) panel.current.scrollTop = el.offsetTop
      if (el.offsetTop + el.offsetHeight > panel.current.scrollTop + panel.current.clientHeight)
        panel.current.scrollTop = el.offsetTop + el.offsetHeight - panel.current.clientHeight
    }
  }, [cursor])
  const keyDown = (e: KeyboardEvent) => {
    const { key } = e
    if (key === 'Tab') {
      point(null)
      return
    }
    if (key === 'Escape' && open) {
      point(null)
      e.stopPropagation()
    } else if (key === 'Enter' || key === ' ') {
      if (open) accept(cursor)
      else point(current)
    } else if (key === 'ArrowDown' || key === 'ArrowUp')
      point(
        open ? (cursor + (key === 'ArrowDown' ? 1 : -1) + items.length) % items.length : current,
      )
    else if (key === 'Home') point(0)
    else if (key === 'End') point(items.length - 1)
    else if (key.length === 1 && !e.metaKey && !e.altKey && !e.ctrlKey) {
      const match = items.findIndex((i) => i.name.toLowerCase().startsWith(key.toLowerCase()))
      if (match < 0) return
      point(match)
    } else return
    e.preventDefault()
  }
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={'picker ' + kind}
        role="combobox"
        value={value}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open ? id + '-' + cursor : undefined}
        onKeyDown={keyDown}
        onClick={() => point(open ? null : current)}
      >
        {kind !== 'blocks' && item.icon}
        {item.name}
        <ChevronDown size={15} aria-hidden />
      </button>
      {open &&
        createPortal(
          <div
            ref={panel}
            id={id}
            className={'picker-menu picker-' + kind}
            role="listbox"
            aria-label={label + ' options'}
          >
            {items.map((option, i) => (
              <div
                key={option.value}
                role="option"
                id={id + '-' + i}
                aria-selected={i === current}
                aria-label={option.name}
                data-active={cursor === i}
                onPointerMove={(e) => {
                  if (e.pointerType === 'mouse') point(i)
                }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => accept(i)}
              >
                {option.icon}
                <span>
                  <b>{option.name}</b>
                  {option.note && <small>{option.note}</small>}
                </span>
                {i === current && <Check size={17} strokeWidth={2.6} aria-hidden />}
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}
