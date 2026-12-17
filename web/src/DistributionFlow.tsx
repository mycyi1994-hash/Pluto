import { useId, useMemo } from 'react'
import { MousePointer2 } from 'lucide-react'
import { Pair, num } from './Assets'
import { fmt, split } from './math'
import { labels } from './sdk'
import './distribution-flow.css'

type Props = {
  weights: number[]
  amount: bigint
  input: number
  active: number | null
  linked?: number[]
  single?: boolean
  onActive: (i: number | null) => void
}

// The inlet divides in proportion to the deposit. Each ribbon then fans out
// into its own price range, with enough separation to inspect tiny allocations.
function ribbons(weights: number[], amount: bigint, input: number) {
  const total = weights.reduce((a, b) => a + b, 0)
  if (!total) return []
  const amounts = split(amount, weights.map(BigInt))
  const funded = weights.flatMap((weight, i) => (weight ? [i] : []))
  const step = 360 / funded.length
  let start = 150
  return funded.map((index, order) => {
    const share = weights[index] / total
    const from = start
    start += 60 * share
    const end = step * (order + 0.5)
    const width = Math.min(116, step - 10) * (0.28 + 0.72 * Math.sqrt(share))
    const curve = (t: number, back = false) => {
      const x = from + 60 * share * t
      const target = end + width * (t - 0.5)
      const bend = end + width * (t - 0.5) * 0.48
      return back
        ? `L${target} 70 C${bend} 34 ${x} 41 ${x} 1`
        : `M${x} 1 C${x} 41 ${bend} 34 ${target} 70`
    }
    const percent = num(100 * share, 1) + '%'
    const compact = share < 0.01 ? '<1%' : Math.round(100 * share) + '%'
    const strands = Math.min(22, Math.ceil(width / 4))
    return {
      index,
      percent,
      compact,
      value: fmt(amounts[index]) + ' ' + labels[input],
      shape: curve(0) + curve(1, true) + 'Z',
      lines: Array.from({ length: strands + 1 }, (_, i) => curve(i / strands)).join(' '),
      trail: curve(0.35),
      axis: curve(0.5),
      edge: curve(0.9),
      end,
      width,
    }
  })
}

export function DistributionFlow({
  weights,
  amount,
  input,
  active,
  linked = [],
  single = false,
  onActive,
}: Props) {
  const id = useId()
  const branches = useMemo(() => ribbons(weights, amount, input), [weights, amount, input])
  const selected = branches.find((r) => r.index === active)
  const count = branches.length
  const highlighted = selected ? [selected.index] : linked.filter((index) => weights[index] > 0)
  return (
    <div className="distribution-flow">
      <div className="distribution-head">
        <strong>{single ? '1 LP position' : '1 LP strategy'}</strong>
        <span>
          {count} price range{count === 1 ? '' : 's'} · 1 transaction
        </span>
      </div>
      <div
        className="distribution-map"
        role="group"
        aria-label="Inspect price range allocations"
        data-density={count > 5 ? 'high' : count > 3 ? 'medium' : 'low'}
        onPointerLeave={(event) => {
          if (event.pointerType === 'touch') return
          const focused = event.currentTarget.querySelector<HTMLButtonElement>('button:focus')
          onActive(focused ? Number(focused.dataset.range) - 1 : null)
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) onActive(null)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onActive(null)
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
          event.preventDefault()
          const buttons = Array.from(event.currentTarget.querySelectorAll('button'))
          const i = buttons.indexOf(event.target as HTMLButtonElement)
          buttons[(i + (event.key === 'ArrowRight' ? 1 : -1) + count) % count]?.focus()
        }}
      >
        <svg viewBox="0 -8 360 80" preserveAspectRatio="none" aria-hidden>
          <defs>
            <linearGradient id={id + '-silk'} x2="0" y2="1">
              <stop stopColor="#ddff6a" stopOpacity="0.85" />
              <stop offset=".28" stopColor="#c3fa1b" stopOpacity=".51" />
              <stop offset=".68" stopColor="#99ca11" stopOpacity=".17" />
              <stop offset="1" stopColor="#ccff39" stopOpacity=".48" />
            </linearGradient>
            <linearGradient id={id + '-fiber'} x2="0" y2="1">
              <stop stopColor="#ffffdd" stopOpacity=".84" />
              <stop offset=".75" stopColor="#b5eb18" stopOpacity=".52" />
              <stop offset="1" stopColor="#eaffaf" stopOpacity=".87" />
            </linearGradient>
          </defs>
          {branches.map((r, i) => (
            <g
              key={r.index}
              className={
                !highlighted.length ? '' : highlighted.includes(r.index) ? 'selected' : 'muted'
              }
              onPointerEnter={() => onActive(r.index)}
              onClick={() => onActive(r.index)}
            >
              <path d={r.shape} fill={`url(#${id}-silk)`} />
              <path d={r.lines} stroke={`url(#${id}-fiber)`} strokeWidth=".65" fill="none" />
              <path d={r.edge} stroke="#dbff68" strokeOpacity=".5" fill="none" />
              <path
                d={r.edge}
                className="distribution-glint thread"
                pathLength="100"
                style={{ animationDelay: -(i + 2) * 0.59 + 's' }}
              />
              <path
                d={r.trail}
                className="distribution-glint"
                pathLength="100"
                style={{ animationDelay: -i * 0.42 + 's' }}
              />
              <path d={r.axis} className="fiber-pulse" pathLength="1" />
              <rect
                className="fiber-tip"
                x={r.end - r.width / 2}
                y="69"
                width={r.width}
                height="3"
                rx="1.5"
                fill="currentColor"
              />
            </g>
          ))}
          {count > 0 && (
            <rect
              x="148"
              y="-1.5"
              width="64"
              height="3.5"
              rx="1.75"
              className="distribution-inlet"
            />
          )}
        </svg>
        <div className="distribution-ranges">
          {branches.map((r) => (
            <button
              type="button"
              key={r.index}
              aria-label={`Range ${r.index + 1}, ${r.percent}, ${r.value}`}
              aria-pressed={selected === r}
              data-linked={highlighted.includes(r.index)}
              data-range={r.index + 1}
              onPointerEnter={() => onActive(r.index)}
              onFocus={() => onActive(r.index)}
              onClick={() => onActive(r.index)}
            >
              <span>{r.percent}</span>
              <span>{r.compact}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="distribution-details">
        {selected ? (
          <>
            <span>
              Range {selected.index + 1} · {selected.percent}
            </span>
            <strong>{selected.value}</strong>
          </>
        ) : (
          <>
            <Pair />
            <button
              type="button"
              className="distribution-hint"
              onClick={(event) =>
                event.currentTarget
                  .closest('.distribution-flow')
                  ?.querySelector<HTMLButtonElement>('.distribution-ranges button')
                  ?.focus()
              }
            >
              <MousePointer2 size={14} /> Inspect
            </button>
          </>
        )}
      </div>
    </div>
  )
}
