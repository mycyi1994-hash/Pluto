import { Coin } from './Assets'
import { motionOK } from './Motion'
import { useId, useMemo, useRef } from 'react'
import { scenario, type Band } from './math'

export const valueText = (value: number) =>
  value.toLocaleString('en-US', {
    notation:
      Math.abs(value) >= 1e9 || (value !== 0 && Math.abs(value) < 0.000001)
        ? 'scientific'
        : 'standard',
    maximumFractionDigits: Math.abs(value) < 1 ? 6 : 4,
  })
export const percent = (x: number, digits = 1) => Number(x.toFixed(digits)) + '%'
export type MoveProps = { move: number; setMove: (v: number) => void }
export function PriceMove({
  p,
  move,
  setMove,
  compare = false,
  onPreset = setMove,
}: MoveProps & { p: number; compare?: boolean; onPreset?: (v: number) => void }) {
  return (
    <div className="price-move">
      <div className="move-caption">
        <span>Price change</span>
        <b>
          {move > 0 ? '+' : ''}
          {move}%
        </b>
        <span>{valueText(p * (1 + move / 100))} GNS per wugnot</span>
      </div>
      <div className="move-presets" role="group" aria-label="Price change presets">
        {[-20, -10, 0, 10, 20].map((x) => (
          <button key={x} aria-pressed={move === x} onClick={() => onPreset(x)}>
            {x === 0 ? 'Spot' : (x > 0 ? '+' : '') + x + '%'}
          </button>
        ))}
      </div>
      {compare && (
        <div className="compare-slider">
          <input
            id="compare-move"
            aria-label="Comparison price change"
            type="range"
            min="-50"
            max="50"
            value={move}
            aria-valuetext={move + ' percent'}
            onChange={(e) => setMove(+e.target.value)}
            style={{
              background: `linear-gradient(to right, #454842 ${Math.min(50, 50 + move)}%,var(--lime) ${Math.min(50, 50 + move)}% ${Math.max(50, 50 + move)}%, #454842 ${Math.max(50, 50 + move)}%) center/100% 4px no-repeat`,
            }}
          />
          <Axis />
        </div>
      )}
    </div>
  )
}
function Axis() {
  return (
    <div className="move-axis" aria-hidden>
      <span>−50%</span>
      <span>−25%</span>
      <span>Spot</span>
      <span>+25%</span>
      <span>+50%</span>
    </div>
  )
}
export function Simulator({ rows, p, move, setMove }: MoveProps & { rows: Band[]; p: number }) {
  const id = useId()
  const samples = useMemo(
    () => Array.from({ length: 101 }, (_, i) => scenario(rows, p, i - 50)),
    [rows, p],
  )
  const sim = samples[move + 50]
  const full = scenario(
    [
      {
        lo: -887220,
        hi: 887220,
        x: rows.reduce((s, r) => s + r.x, 0n),
        y: rows.reduce((s, r) => s + r.y, 0n),
        amount: 0n,
        index: 0,
      },
    ],
    p,
    move,
  )
  const values = samples.flatMap((x) => [x.value, x.hold])
  const low = Math.min(...values),
    high = Math.max(...values)
  const y = (v: number) => (high === low ? 100 : 184 - (168 * (v - low)) / (high - low))
  const points = (key: 'value' | 'hold') => samples.map((s, i) => i * 6 + ',' + y(s[key])).join(' ')
  const guide = useRef<HTMLDivElement>(null)
  const cancel = () => {
    guide.current?.getAnimations({ subtree: true }).forEach((a) => a.cancel())
  }
  const follow = (next: number) => {
    const el = guide.current
    if (el && motionOK() && next !== move) {
      const from = Math.round(
        (parseFloat(getComputedStyle(el).left) * 100) / el.parentElement!.clientWidth,
      )
      const to = next + 50
      const at = Math.max(0, Math.min(100, from))
      const steps = Array.from(
        { length: Math.abs(to - at) + 1 },
        (_, i) => at + Math.sign(to - at) * i,
      )
      cancel()
      const options = { duration: 280, easing: 'cubic-bezier(.25,.64,.3,1)' }
      el.animate(
        steps.map((i) => ({ left: i + '%' })),
        options,
      )
      ;(['hold', 'value'] as const).forEach((name, j) => {
        el.children[j].animate(
          steps.map((i) => ({ top: y(samples[i][name]) / 2 + '%' })),
          options,
        )
      })
    }
    setMove(next)
  }
  const gap = sim.value - sim.hold
  const active = samples[50].value ? Math.min(100, (100 * sim.active) / samples[50].value) : 0
  return (
    <div className="sim">
      <PriceMove {...{ p, move, setMove }} onPreset={follow} />
      <div className="scenario-body">
        <div className="scenario-graph">
          <div className="plot-key">
            <div>
              <span>LP value</span>
              <strong>
                {valueText(sim.value)} <small>GNS</small>
              </strong>
            </div>
            <div>
              <span>Hold tokens</span>
              <strong>
                {valueText(sim.hold)} <small>GNS</small>
              </strong>
            </div>
          </div>
          <div className="scenario-plot">
            <svg
              aria-hidden
              width="100%"
              height="100%"
              viewBox="0 0 600 200"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
                  <stop stopColor="#caff1a" stopOpacity=".2" />
                  <stop offset="1" stopColor="#caff1a" stopOpacity=".01" />
                </linearGradient>
              </defs>
              {[0, 50, 100, 150, 200].map((line) => (
                <path key={line} d={'M0 ' + line + 'h600'} stroke="#ffffff14" />
              ))}
              <path d="M300 0v200" stroke="#ffffff47" strokeDasharray="3 5" />
              <polygon fill={'url(#' + id + ')'} points={'0,200 ' + points('value') + ' 600,200'} />
              <polyline
                points={points('hold')}
                fill="none"
                stroke="#b5a5ff"
                strokeDasharray="6 5"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
              <polyline
                points={points('value')}
                fill="none"
                stroke="var(--lime)"
                strokeWidth="2.5"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <div ref={guide} className="move-guide" style={{ left: move + 50 + '%' }}>
              <i style={{ top: y(sim.hold) / 2 + '%' }} />
              <i style={{ top: y(sim.value) / 2 + '%' }} />
            </div>
            <input
              type="range"
              min="-50"
              max="50"
              value={move}
              onPointerDown={cancel}
              onKeyDown={cancel}
              aria-label="Scenario price change"
              aria-valuetext={
                move +
                ' percent, LP ' +
                valueText(sim.value) +
                ' GNS, holding ' +
                valueText(sim.hold) +
                ' GNS'
              }
              onChange={(e) => setMove(+e.target.value)}
            />
          </div>
          <Axis />
        </div>
        <div className="scenario-summary">
          <span>Impermanent loss</span>
          <strong className={sim.il < -0.0005 ? 'loss' : ''}>{percent(sim.il, 3)}</strong>
          <p>
            {Math.abs(gap) <= sim.hold * 1e-12
              ? 'Equal to holding'
              : valueText(Math.abs(gap)) + ' GNS ' + (gap < 0 ? 'below' : 'above') + ' holding'}
          </p>
          <div className="row">
            <span>Full-range loss</span>
            <b>{percent(full.il, 3)}</b>
          </div>
          <div className="row">
            <span>Capital in range</span>
            <b>{percent(active)}</b>
          </div>
          <small>{valueText(sim.active)} GNS of starting capital</small>
        </div>
      </div>
      <Composition sim={sim} rows={rows} />
      <p className="analysis-note">
        Drag the chart to test a price move. Each block starts at the pool ratio. Fees, gas and
        rewards are excluded.
      </p>
    </div>
  )
}

export function Composition({ sim, rows }: { sim: ReturnType<typeof scenario>; rows: Band[] }) {
  const share = sim.value ? Math.min(100, (100 * sim.token0 * sim.next) / sim.value) : 0
  return (
    <div className="model-assets">
      <div className="asset-split">
        <span>
          <Coin i={0} />
          {valueText(sim.token0)} wugnot
        </span>
        <span>
          <Coin i={1} />
          {valueText(sim.token1)} GNS
        </span>
      </div>
      <div
        className="asset-meter"
        role="img"
        aria-label={'Value mix ' + percent(share) + ' wugnot, ' + percent(100 - share) + ' GNS'}
      >
        <i style={{ width: share + '%' }} />
      </div>
      <div className="range-lights">
        <div aria-hidden>
          {rows.map((r) => (
            <i key={r.index} data-lit={sim.activeIndices.includes(r.index)} />
          ))}
        </div>
        <b>
          {sim.activeIndices.length} / {rows.length} in range
        </b>
      </div>
    </div>
  )
}
