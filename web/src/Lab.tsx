import { useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, FlaskConical, RotateCcw } from 'lucide-react'
import { Dialog } from './Dialog'
import { Composition, percent, valueText } from './Scenario'
import { type Band, type Market, modelBands, preset, scenario } from './math'
import { toRanges } from './projection'
import { poolPrice, snapshot, type Network } from './sdk'
import { type StrategyData } from './strategyData'
import { RangeFlow } from './Motion'

export function Exposure({
  rows,
  p,
  weights,
  modeled,
}: {
  rows: Band[]
  p: number
  weights: number[]
  modeled: boolean
}) {
  const now = scenario(rows, p, 0)
  const up = scenario(rows, p, 10)
  const total = weights.reduce((a, b) => a + b, 0)
  return (
    <div className="exposure" aria-label="Range exposure">
      <div>
        <span>{modeled ? 'Est. split' : 'Range split'}</span>
        <div className="split-mini" aria-label="Execution weights">
          {weights.map((w, i) => (
            <i
              key={i}
              data-active={now.activeIndices.includes(i)}
              style={{ height: Math.max(6, (w * 100) / Math.max(1, ...weights)) + '%' }}
              title={'Range ' + (i + 1) + ' · ' + percent(total ? (100 * w) / total : 0)}
            />
          ))}
        </div>
      </div>
      <div>
        <span>In range</span>
        <b>{now.value ? percent((now.active * 100) / now.value) : '—'}</b>
      </div>
      <div>
        <span>Largest</span>
        <b>{total ? percent((100 * Math.max(...weights)) / total) : '—'}</b>
      </div>
      <div title="Impermanent loss versus holding if the price rises 10%, before fees">
        <span>IL at +10%</span>
        <b>{now.value ? percent(up.il, 2) : '—'}</b>
      </div>
    </div>
  )
}

// Freeze a sample once per run, independent of wallet data and RPC refreshes.
export function Lab({
  network,
  market,
  live,
  apply,
}: {
  network: Network
  market?: Market
  live?: boolean
  apply: (data: StrategyData) => void
}) {
  const [run, start] = useState<{ m: Market; live: boolean }>()
  const [step, go] = useState(0)
  const [move, change] = useState(0)
  const [shape, choose] = useState('Curve')
  function reset() {
    go(0)
    change(0)
    choose('Curve')
  }
  const weights = preset(shape, 16)
  const data = { network, input: 0, amount: 100000n, range: 1000, weights }
  const rows = run ? modelBands(run.m, toRanges(weights), data.amount, 0) : []
  const p = run ? poolPrice(run.m) : 1
  const sim = scenario(rows, p, move)
  return (
    <>
      <button
        className="try-lab"
        aria-haspopup="dialog"
        onClick={() => {
          reset()
          const m = snapshot(network, 1000)
          if (market && live) {
            const round = (tick: number) => Math.ceil(tick / market.spacing) * market.spacing
            const log = (v: number) => Math.log(v) / Math.log(1.0001)
            start({
              live: true,
              m: {
                ...market,
                lower: -round(-market.tick - Math.floor(log(0.9))),
                upper: round(market.tick + Math.ceil(log(1.1))),
              },
            })
          } else start({ m, live: false })
        }}
      >
        <FlaskConical size={16} />
        30s practice
      </button>
      {run &&
        createPortal(
          <Dialog
            title={['Build a strategy', 'Move the price', 'Exit preview'][step]}
            onClose={() => start(undefined)}
          >
            <div className="quick-lab">
              <div className="lab-steps">
                {['Create', 'Test', 'Exit'].map((label, i) => (
                  <span key={label} data-on={i <= step}>
                    {i + 1} · {label}
                  </span>
                ))}
              </div>
              <div className="row wrap">
                <b>0.1 wugnot</b>
                <span>±10% · {run.live ? 'Frozen spot' : 'Sample price'}</span>
              </div>
              {step === 0 && (
                <div className="seg">
                  {['Spot', 'Curve', 'Bid-Ask'].map((k) => (
                    <button key={k} aria-pressed={shape === k} onClick={() => choose(k)}>
                      {k}
                    </button>
                  ))}
                </div>
              )}
              {step === 0 ? (
                <div className="lab-bars" role="img" aria-label={shape + ' allocation'}>
                  {weights.map((w, i) => (
                    <i key={i} style={{ height: w + '%' }} />
                  ))}
                </div>
              ) : step === 1 ? (
                <div className="lab-price">
                  <div className="row">
                    <b>
                      {move > 0 ? '+' : ''}
                      {move}%
                    </b>
                    <span>{valueText(sim.next)} GNS / wugnot</span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={move}
                    aria-label="Demo price change"
                    onChange={(e) => change(+e.target.value)}
                  />
                </div>
              ) : (
                <div className="lab-exit">
                  <RangeFlow count={rows.length} exit />
                  <span>{rows.length} ranges · 1 exit</span>
                  <strong>{valueText(sim.value)} GNS</strong>
                  <span>
                    Combined value at {move > 0 ? '+' : ''}
                    {move}%
                  </span>
                </div>
              )}
              {step === 0 ? (
                <div className="row">
                  <span>16 blocks → 9 ranges</span>
                  <b>1 strategy</b>
                </div>
              ) : (
                <div className="row wrap">
                  <b>LP {valueText(sim.value)} GNS</b>
                  <span>vs. holding {percent(sim.il, 2)}</span>
                </div>
              )}
              {step !== 2 && <Composition sim={sim} rows={rows} />}
              <p>Practice only · No wallet needed. Excludes exit costs, fees earned and rewards.</p>
              <button
                className="primary"
                onClick={() => {
                  if (step === 2) {
                    start(undefined)
                    apply(data)
                  } else go(step + 1)
                }}
              >
                {['Simulate entry', 'Simulate exit', 'Edit in Studio'][step]}{' '}
                <ArrowRight size={17} />
              </button>
              {step > 0 && (
                <button className="link" onClick={reset}>
                  <RotateCcw size={15} />
                  Start over
                </button>
              )}
            </div>
          </Dialog>,
          document.body,
        )}
    </>
  )
}
