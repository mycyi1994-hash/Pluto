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

export function AllocationFlow({ count }: { count: number }) {
  return (
    <svg className="allocation-flow" viewBox="0 0 300 43" width="100%" height="43" aria-hidden>
      <circle cx="150" cy="4" r="3" fill="currentColor" />
      {Array.from({ length: count }, (_, i) => {
        const step = 282 / Math.max(3, count)
        const end = 150 + step * (i - (count - 1) / 2)
        const w = step - 5
        const d = 'M150,5 C150,18 ' + end + ',13 ' + end + ',34'
        return (
          <g key={count + '-' + i}>
            <path d={d} stroke="#57623b" fill="none" />
            <path d={d} pathLength="1" fill="none" className="signal" />
            <rect x={end - w / 2} y="34" width={w} height="6" rx="2.5" fill="currentColor" />
          </g>
        )
      })}
    </svg>
  )
}
