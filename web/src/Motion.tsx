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

// Never interpolate a financial value. Only reveal the new formatted number.
export function AmountTick({ value }: { value: string }) {
  return (
    <bdi key={value} className="amount-tick">
      {value}
    </bdi>
  )
}

// The same fan reads left to right on entry and on withdrawal. A single
// funded range stays a straight line, even in a multi-range plan.
export function RangeFlow({ count, exit = false }: { count: number; exit?: boolean }) {
  return (
    <svg className="range-flow" aria-hidden viewBox="0 0 80 48" fill="none">
      {Array.from({ length: count }, (_, i) => {
        const y = count === 1 ? 24 : 4 + (i * 40) / (count - 1)
        const d = exit
          ? 'M5 ' + y + ' C40 ' + y + ' 40 24 75 24'
          : 'M5 24 C40 24 40 ' + y + ' 75 ' + y
        return (
          <g key={i}>
            <path d={d} stroke="currentColor" strokeOpacity=".52" strokeWidth="1.4" />
            <path
              d={d}
              stroke="#f1ffae"
              strokeWidth="2.2"
              strokeLinecap="round"
              pathLength={1}
              className="ray"
            />
            <circle cx={exit ? 5 : 75} cy={y} r="1.9" fill="currentColor" />
          </g>
        )
      })}
      <circle cx={exit ? 75 : 5} cy="24" r="4" fill="currentColor" />
    </svg>
  )
}
