import { useLayoutEffect, useRef, type ReactNode } from 'react'

export const motionOK = () =>
  !document.documentElement.hasAttribute('data-still') &&
  window.matchMedia('(prefers-reduced-motion: no-preference)').matches

// Keep the original button and focus order. Measure again after a font or layout change.
export function MotionNav({ label, children }: { label: string; children: ReactNode }) {
  const nav = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const el = nav.current!
    const place = () => {
      const current = el.querySelector<HTMLElement>('[aria-pressed=true]')
      if (!current?.offsetWidth) return
      el.style.setProperty('--tab-x', current.offsetLeft + 'px')
      el.style.setProperty('--tab-width', current.offsetWidth + 'px')
      el.dataset.ready = 'true'
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(el)
    for (const tab of el.children) observer.observe(tab)
    const changes = new MutationObserver(place)
    changes.observe(el, { subtree: true, attributeFilter: ['aria-pressed'] })
    return () => {
      observer.disconnect()
      changes.disconnect()
    }
  }, [])
  return (
    <nav className="motion-nav" aria-label={label} ref={nav}>
      {children}
    </nav>
  )
}

export function useRankMotion() {
  const tbody = useRef<HTMLTableSectionElement>(null)
  const old = useRef(new Map<Element, number>())
  function capture() {
    if (!tbody.current || !motionOK()) return
    for (const row of tbody.current.rows) {
      old.current.set(row, row.getBoundingClientRect().top)
    }
  }
  useLayoutEffect(() => {
    if (!tbody.current || !old.current.size) return
    for (const row of tbody.current.rows) {
      const before = old.current.get(row)
      row.getAnimations().forEach((a) => a.cancel())
      if (before === undefined) continue
      const delta = before - row.getBoundingClientRect().top
      if (delta)
        row.animate([{ transform: 'translateY(' + delta + 'px)' }, { transform: 'none' }], {
          duration: 260,
          easing: 'cubic-bezier(.2,.72,.2,1)',
        })
    }
    old.current.clear()
  })
  return { tbody, capture }
}
