import { MobileTicket } from './MobileTicket'
import { Costs } from './Costs'
import { demoBuild } from './build'
import { Strategy } from './Strategy'
import { type StrategyData } from './strategyData'
import { Compare } from './Compare'
import { useState, useRef, useEffect, ReactNode } from 'react'
import {
  ArrowDown,
  ChevronsLeftRight,
  Check,
  ChevronDown,
  RotateCcw,
  SlidersHorizontal,
  MousePointer2,
  RefreshCw,
  Wallet,
  Layers3,
  ChartNoAxesColumn,
  MoveHorizontal,
  PencilLine,
  ArrowRight,
} from 'lucide-react'
import { Market, draw, shapes, preset, fmt, allocate, price, scenario, ratio, units } from './math'
import {
  labels,
  poolPrice,
  Settings,
  Network,
  Gno,
  Account,
  Quote,
  snapshot,
  estimate,
  depositCalls,
  validID,
  ttl,
} from './sdk'
import type { Review } from './main'
export function useRead<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  key: string,
  delay = 0,
  enabled = true,
) {
  const [state, set] = useState<{ data?: T; error?: string; key: string }>({ key: '' })
  useEffect(() => {
    if (!enabled) return
    const c = new AbortController()
    const t = setTimeout(() => {
      fn(c.signal)
        .then((data) => {
          if (!c.signal.aborted) set({ data, key })
        })
        .catch((e) => {
          if (!c.signal.aborted) set({ error: e.message || 'Read failed', key })
        })
    }, delay)
    return () => {
      clearTimeout(t)
      c.abort()
    }
  }, [key, enabled])
  return state.key === key && enabled ? state : { data: undefined, error: undefined }
}
export const short = (s: string) => s.slice(0, 6) + '…' + s.slice(-4)
export const num = (x: number, d = 4) => x.toLocaleString('en-US', { maximumFractionDigits: d })
export function Coin({ i }: { i: number }) {
  return (
    <span className={'coin c' + i}>
      {i ? (
        <svg viewBox="0 0 32 32">
          <path
            d="M5 19C10 5 15 28 22 12M11 20C16 14 20 26 27 12"
            stroke="white"
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 32 32">
          <path
            d="M7 12Q-1 8 6 6L11 9Q16 6 21 9L26 6Q33 8 25 12L20 23Q16 30 12 23Z"
            fill="none"
            stroke="#111"
            strokeWidth="2.2"
          />
          <circle cx="12" cy="14" r="2" />
          <circle cx="20" cy="14" r="2" />
          <path d="M14 20H18L16 23Z" />
        </svg>
      )}
    </span>
  )
}
export function Pair() {
  return (
    <div className="pair">
      <span className="coins">
        <Coin i={0} />
        <Coin i={1} />
      </span>
      wugnot / GNS <em>0.30%</em>
    </div>
  )
}
export function Metric({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="row metric">
      <span>{name}</span>
      <strong>{children}</strong>
    </div>
  )
}
export function Range({
  value,
  onChange,
  single = false,
}: {
  value: number
  onChange: (n: number) => void
  single?: boolean
}) {
  return (
    <div className="seg ranges">
      {(single ? [200, 500, 1000, 2000, 0] : [500, 1000, 2000, 5000]).map((n) => (
        <button key={n} aria-pressed={value === n} onClick={() => onChange(n)}>
          {n ? '±' + n / 100 + '%' : 'Full'}
        </button>
      ))}
    </div>
  )
}
export function Shape({ name }: { name: string }) {
  if (name === 'Custom') return <PencilLine size={15} />
  return (
    <svg viewBox="0 0 23 16" width="21" height="16">
      {preset(name, 7).map((h, i) => (
        <rect
          key={i}
          x={i * 3.35}
          y={15 - h * 0.14}
          width="2.4"
          height={h * 0.14}
          rx=".7"
          fill="currentColor"
        />
      ))}
    </svg>
  )
}
function Depth({ market, network }: { market: Market; network: Network }) {
  const { data, error } = useRead(
    (sig) => new Gno(network, sig).depth(market),
    [market.tick, market.lower, market.upper, network, market.sqrt].join('/'),
    350,
  )
  const max = Math.max(...(data || []).map((x) => Number(x.liquidity)), 1)
  return (
    <div className="depth">
      {data ? (
        <>
          <div className="row">
            <b>Pool liquidity</b>
            <small>
              Active L · {num(Number(data.findLast((x) => x.tick <= market.tick)?.liquidity ?? 0))}
            </small>
          </div>
          <div className="depthChart">
            {data.map((x) => (
              <i
                key={x.tick}
                title={num(price(x.tick)) + ' GNS · ' + x.liquidity + ' L'}
                style={{ height: (100 * Number(x.liquidity)) / max + '%' }}
              />
            ))}
          </div>
          <div className="row">
            <small>{num(price(data[0].tick))}</small>GNS per wugnot
            <small>{num(price(data.at(-1)!.tick))}</small>
          </div>
        </>
      ) : (
        <p>
          {error ? 'Depth unavailable. Check the RPC connection.' : 'Reading initialized pool ticks…'}
        </p>
      )}
    </div>
  )
}
type EditorProps = {
  network: Network
  m: Market
  weights: number[]
  setWeights: (w: number[]) => void
  range: number
  setRange: (r: number) => void
  amount: bigint
  input: number
  single: boolean
  live: boolean
}
function Editor({
  m,
  weights,
  setWeights,
  range,
  setRange,
  amount,
  input,
  single,
  network,
  live,
}: EditorProps) {
  const [mirror, setMirror] = useState(false),
    [selected, select] = useState<number | null>(null),
    [kind, setKind] = useState(
      () =>
        (shapes
          .slice(0, 3)
          .find((n) => preset(n, weights.length).join() === weights.join()) as string) || 'Custom',
    )
  useEffect(() => {
    if (
      kind !== 'Custom' &&
      weights.length > 1 &&
      preset(kind, weights.length).join() !== weights.join()
    )
      setKind('Custom')
  }, [weights, kind])
  const last = useRef<number | null>(null)
  const total = weights.reduce((a, b) => a + b, 0)
  const rows = single ? [] : allocate(m, weights, amount || 1000000n, !!input)
  const set = (w: number[]) => {
    if (w.some(Boolean)) {
      setKind('Custom')
      setWeights(w)
    }
  }
  const paint = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect(),
      i = Math.min(
        weights.length - 1,
        Math.max(0, Math.floor(((e.clientX - r.left) * weights.length) / r.width)),
      )
    select(i)
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const h = 100 * (1 - (e.clientY - r.top) / r.height)
    set(draw(weights, last.current ?? i, i, h, mirror))
    last.current = i
  }
  const reset = (name: string) => {
    setKind(name)
    if (name !== 'Custom') setWeights(preset(name, weights.length))
  }
  const focus = rows.find((r) => r.index === selected)
  return (
    <section className="card editor">
      <div className="row poolHead">
        <Pair />
        <span className="dex">
          <Layers3 size={15} /> GnoSwap
        </span>
      </div>
      <div className="row spot">
        <span>
          1 wugnot = <b>{num(poolPrice(m), 5)} GNS</b>
        </span>
        <small className={live ? 'good' : ''}>{live ? '● Live price' : 'Reference price'}</small>
      </div>
      {!single ? (
        <>
          <div className="seg shapes">
            {shapes.map((s) => (
              <button key={s} aria-pressed={kind === s} onClick={() => reset(s)}>
                <Shape name={s} />
                {s}
              </button>
            ))}
          </div>
          <div className="row chartTools">
            <div>
              <b>Allocation</b>{' '}
              <select
                className="blocks"
                aria-label="Block count"
                value={weights.length}
                onChange={(e) => {
                  if (kind === 'Custom') setKind('Curve')
                  setWeights(preset(kind, +e.target.value))
                }}
              >
                {[3, 5, 9].map((n) => (
                  <option key={n} value={n}>
                    {n} blocks
                  </option>
                ))}
              </select>
            </div>
            <div className="controls">
              <button
                className="link"
                aria-pressed={mirror}
                onClick={() => {
                  if (!mirror && !weights.every((w, i) => w === weights[weights.length - 1 - i]))
                    set(weights.map((w, i) => Math.round((w + weights[weights.length - 1 - i]) / 2)))
                  setMirror(!mirror)
                }}
              >
                <ChevronsLeftRight size={16} /> Mirror
              </button>
              <button
                className="icon"
                aria-label="Reset curve"
                title="Reset curve"
                onClick={() => reset('Curve')}
              >
                <RotateCcw size={15} />
              </button>
            </div>
          </div>
          <div className="graph">
            <div
              className="plot"
              onPointerDown={(e) => {
                last.current = null
                e.currentTarget.setPointerCapture(e.pointerId)
                paint(e)
              }}
              onPointerMove={paint}
              onPointerLeave={() => select(null)}
              onLostPointerCapture={() => (last.current = null)}
            >
              {weights.map((w, i) => (
                <div
                  className={'column ' + (selected === i ? 'focus' : '')}
                  key={i}
                  role="slider"
                  aria-label={'Block ' + (i + 1)}
                  aria-orientation="vertical"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={w}
                  aria-valuetext={num((w / total) * 100, 2) + '% of budget'}
                  tabIndex={0}
                  onFocus={() => select(i)}
                  onBlur={() => select(null)}
                  onKeyDown={(e) => {
                    if (
                      ['ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)
                    ) {
                      e.preventDefault()
                      set(
                        draw(
                          weights,
                          i,
                          i,
                          e.key === 'Home'
                            ? 0
                            : e.key === 'End'
                              ? 100
                              : w + (['ArrowUp', 'ArrowRight'].includes(e.key) ? 5 : -5),
                          mirror,
                        ),
                      )
                    }
                  }}
                >
                  <div className="bar" style={{ height: Math.max(1, w) + '%' }}>
                    <span
                      data-compact={
                        w && (100 * w) / total < 1 ? '<1%' : Math.round((100 * w) / total) + '%'
                      }
                    >
                      {num((100 * w) / total, 1)}%
                    </span>
                    <i />
                  </div>
                </div>
              ))}
            </div>
            <div className="axis">
              <span>{num(price(m.lower))}</span>
              <span style={{ left: (100 * (m.tick - m.lower)) / (m.upper - m.lower) + '%' }}>
                {num(poolPrice(m))} • Spot
              </span>
              <span>{num(price(m.upper))}</span>
            </div>
          </div>
          <div className="row guidance">
            <small>
              <MousePointer2 size={14} />
              {selected === null
                ? kind === 'Custom'
                  ? 'Drag a bar or use ↑ ↓ to adjust its weight'
                  : 'Drag blocks to set weights'
                : focus
                  ? num(price(focus.lo)) +
                    ' – ' +
                    num(price(focus.hi)) +
                    '  ·  ' +
                    (amount ? fmt(focus.amount) + ' ' + labels[input] : 'Enter amount')
                  : 'Empty block'}
            </small>
            <span className="good">
              <Check size={14} /> 100%
            </span>
          </div>
        </>
      ) : (
        <>
          <div className="single">
            {live ? (
              <Depth market={m} network={network} />
            ) : (
              <p>Pool depth requires a live connection.</p>
            )}
          </div>
          <p className="note">
            One v9 position across the full selected range. Switch to Blocks to distribute your capital
            across several NFTs.
          </p>
        </>
      )}
      <div className="row bandline">
        <b>Price range</b>
        <Range single={single} value={range} onChange={setRange} />
      </div>
    </section>
  )
}
export function Amount({
  inputId = 'amount',
  amount,
  setAmount,
  input,
  setInput,
  wallet,
}: {
  inputId?: string
  amount: string
  setAmount: (a: string) => void
  input: number
  setInput: (n: number) => void
  wallet?: Account
}) {
  const max = wallet?.balance[input]
  return (
    <div className="amount">
      <div className="row">
        <label htmlFor={inputId}>You deposit</label>
        {max != null && (
          <button className="link" onClick={() => setAmount(fmt(max))}>
            Max · {fmt(max)}
          </button>
        )}
      </div>
      <div className="row">
        <input
          id={inputId}
          placeholder="0"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <div className="token">
          <Coin i={input} />
          {labels[input]}
          <ChevronDown size={14} />
          <select aria-label="Deposit asset" value={input} onChange={(e) => setInput(+e.target.value)}>
            {labels.map((l, i) => (
              <option key={l} value={i}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  )
}
export function Slippage({ slip, setSlip }: { slip: number; setSlip: (n: number) => void }) {
  return (
    <div className="row slip">
      <span>Slippage limit</span>
      <div className="seg">
        {[30, 50, 100, 200].map((n) => (
          <button key={n} aria-pressed={slip === n} onClick={() => setSlip(n)}>
            {n / 100}%
          </button>
        ))}
      </div>
    </div>
  )
}
function Analysis({
  m,
  network,
  live,
  weights,
  range,
  amount,
  input,
  q,
}: {
  m: Market
  network: Network
  live: boolean
  weights: number[]
  range: number
  amount: bigint
  input: number
  q?: Quote
}) {
  const [tab, setTab] = useState(0),
    [move, setMove] = useState(5)
  const rows =
    q?.rows ??
    allocate(m, weights, amount || 1000000n, !!input).map((r) => ({
      ...r,
      x: input ? r.out : r.x,
      y: input ? r.y : r.out,
    }))
  const p = poolPrice(m),
    sim = scenario(rows, p, move)
  const full = scenario(
    [
      {
        lo: -887220,
        hi: 887220,
        x: rows.reduce((s, r) => s + r.x, 0n),
        y: rows.reduce((s, r) => s + r.y, 0n),
        amount,
        index: 0,
      },
    ],
    p,
    move,
  )
  return (
    <section className="card analysis">
      <div className="row">
        <nav aria-label="Analysis">
          {['Breakdown', 'Simulator', 'Pool depth', 'Compare'].map((s, i) => (
            <button key={s} aria-pressed={tab === i} onClick={() => setTab(i)}>
              {s}
            </button>
          ))}
        </nav>
        <small className="wide">{q ? 'Quoted amounts' : 'Preview only'}</small>
      </div>
      {!tab && (
        <>
          {amount ? (
            <div className="table">
              <table>
                <thead>
                  <tr>
                    {[
                      'Block',
                      'Price · GNS',
                      'Weight',
                      'Budget · ' + labels[input],
                      'wugnot',
                      'GNS',
                    ].map((s) => (
                      <th key={s}>{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.index}>
                      <td>
                        <i style={{ opacity: 0.3 + 0.7 * ratio(r.amount, amount) }} />#{r.index + 1}
                      </td>
                      <td>
                        {num(price(r.lo))} – {num(price(r.hi))}
                      </td>
                      <td>{num(ratio(r.amount, amount) * 100, 2)}%</td>
                      <td data-label={'Budget · ' + labels[input]}>{fmt(r.amount)}</td>
                      <td>{fmt(r.x)}</td>
                      <td>{fmt(r.y)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>Enter a valid amount to see your budget.</p>
          )}
          <p className="note">
            Weights are shares of your deposit. Mint amounts may be lower after price movement and
            rounding. Unused tokens stay in your wallet.
          </p>
        </>
      )}
      {tab === 1 &&
        (!amount ? (
          <p>Enter a valid budget to simulate.</p>
        ) : (
          <div className="sim">
            <div className="row">
              <b>Price change</b>
              <strong>
                {move}% → {num(p * (1 + move / 100))} GNS
              </strong>
            </div>
            <input
              type="range"
              min="-50"
              max="50"
              value={move}
              aria-label="Scenario price change"
              onChange={(e) => setMove(+e.target.value)}
            />
            <div className="compare">
              <div style={{ width: (100 * sim.value) / Math.max(sim.value, sim.hold, 1e-12) + '%' }} />
              <div style={{ width: (100 * sim.hold) / Math.max(sim.value, sim.hold, 1e-12) + '%' }} />
            </div>
            <Metric name="LP value">{num(sim.value)} GNS</Metric>
            <Metric name="Hold the same tokens">{num(sim.hold)} GNS</Metric>
            <Metric name="Impermanent loss">{num(sim.il, 3)}%</Metric>
            <Metric name="Full range comparison">{num(full.il, 3)}%</Metric>
            <Metric name="Initial capital still in range">{num(sim.active)} GNS</Metric>
            <p className="note">
              Model at the selected price, before fees, gas and rewards. Assumes each block starts at the
              pool ratio. No yield forecast.
            </p>
          </div>
        ))}
      {tab === 3 && (
        <>
          <Compare {...{ m, amount, input, weights, move, setMove, range }} />
          <Costs />
        </>
      )}
      {tab === 2 &&
        (live ? <Depth market={m} network={network} /> : <p>Reconnect to view initialized ticks.</p>)}
    </section>
  )
}
export interface Shared {
  watch?: boolean
  loadingWallet?: boolean
  walletError?: string
  network: Network
  wallet?: Account
  connect: () => void
  review: (r: Review) => void
  epoch: number
  refresh: () => void
  slip: number
  setSlip: (v: number) => void
}
export function Studio(
  props: Shared & { initial: StrategyData | null; openID: (id: string) => void; demo: () => void },
) {
  const { network, wallet, connect, review, epoch, refresh, slip, setSlip } = props
  const ticket = useRef<HTMLElement>(null)
  const [version, remount] = useState(0)
  const [range, setRange] = useState(props.initial?.range ?? 1000),
    [weights, setWeights] = useState(
      props.initial && props.initial.weights.length > 1 ? props.initial.weights : preset('Curve'),
    ),
    [single, one] = useState(props.initial?.weights.length === 1),
    [value, setValue] = useState(props.watch ? '2' : '100'),
    [input, setInput] = useState(props.initial?.input ?? 0),
    [settings, show] = useState(false),
    [exit, setExit] = useState(false),
    [id, setID] = useState(''),
    [error, fail] = useState('')
  const amount = units(value),
    key = [network, epoch, range, input, amount, slip, single, weights].join('/')
  const s: Settings = { amount, input, range, slip, weights: single ? [100] : weights }
  const base = useRead(
    (sig) => new Gno(network, sig).market(0, 10000000n, range),
    [network, range, epoch].join('/'),
  )
  const quote = useRead((sig) => estimate(new Gno(network, sig), s), key, 420, !!amount && !exit)
  const q = quote.data,
    m = q?.m ?? base.data ?? snapshot(network, range),
    live = !!(base.data || q)
  const [now, time] = useState(Date.now())
  useEffect(() => {
    const i = setInterval(() => time(Date.now()), 1000)
    return () => clearInterval(i)
  }, [])
  useEffect(() => {
    const t = setInterval(refresh, 60000)
    return () => clearInterval(t)
  }, [network, epoch])
  const expired = !!q && now - q.at >= ttl,
    other = labels[1 - input]
  const reserve = q ? Number(q.rows.reduce((n, r) => n + r.x, 0n)) * poolPrice(m) : 0
  const share = q ? (100 * reserve) / (reserve + Number(q.rows.reduce((n, r) => n + r.y, 0n))) : 0
  const preview = () => {
    if (!wallet && props.walletError) return refresh()
    if (!wallet) return connect()
    if (!q || expired) return refresh()
    try {
      review({
        title: single ? 'Zap in' : 'Deploy blocks',
        calls: depositCalls(q, wallet),
        at: q.at,
        gas: q.gas,
        detail:
          fmt(amount) +
          ' ' +
          labels[input] +
          ' → ' +
          q.rows.length +
          ' NFT(s) · ' +
          (q.direct ? 'GnoSwap direct' : 'Funnel v9') +
          ' · ' +
          slip / 100 +
          '% tolerance',
        quote: q,
      })
    } catch (e) {
      fail((e as Error).message)
    }
  }
  useEffect(() => fail(''), [key, wallet])
  return (
    <>
      <div className="row heading">
        <h1>
          Liquidity Studio<span>.</span>
        </h1>
        <div className="studio-tools">
          <Strategy
            data={{ input, range, weights: s.weights }}
            onApply={(next) => {
              setRange(next.range)
              setInput(next.input)
              one(next.weights.length === 1)
              setWeights(next.weights.length > 1 ? next.weights : preset('Curve'))
              remount((v) => v + 1)
              setExit(false)
              refresh()
            }}
          />
          <div className="seg modes">
            <button
              aria-pressed={!single}
              onClick={() => {
                one(false)
                if (!range || range === 200) setRange(1000)
              }}
            >
              <ChartNoAxesColumn size={16} />
              Blocks
            </button>
            <button
              aria-pressed={single}
              onClick={() => {
                one(true)
                if (range === 5000) setRange(1000)
              }}
            >
              <MoveHorizontal size={16} />
              Single range
            </button>
          </div>
        </div>
      </div>
      {!live && base.error && (
        <div role="alert" className="warning row">
          RPC offline · {snapshot(network, range).when.slice(0, 10)} reference only. Simulation
          unavailable.
          <button onClick={refresh}>Retry</button>
        </div>
      )}
      <div className="workspace">
        {!exit && (
          <MobileTicket
            target={ticket}
            count={s.weights.filter(Boolean).length}
            amount={amount ? fmt(amount) + ' ' + labels[input] : 'Set amount'}
          />
        )}
        <Editor
          key={network + String(props.watch) + version}
          {...{ network, m, weights, setWeights, range, setRange, amount, input, single, live }}
        />
        <section ref={ticket} tabIndex={-1} aria-label="Deposit and exit" className="card ticket">
          <div className="row">
            <nav aria-label="Liquidity action">
              {['Zap In', 'Zap Out'].map((s, i) => (
                <button key={s} aria-pressed={exit === !!i} onClick={() => setExit(!!i)}>
                  {s}
                </button>
              ))}
            </nav>
            <button
              className="icon"
              title="Transaction settings"
              aria-label="Transaction settings"
              aria-pressed={settings}
              onClick={() => show(!settings)}
            >
              <SlidersHorizontal size={18} />
            </button>
          </div>
          {settings && <Slippage {...{ slip, setSlip }} />}
          {exit ? (
            <>
              <div className="amount">
                <label htmlFor="id">Position ID</label>
                <input
                  id="id"
                  inputMode="numeric"
                  value={id}
                  placeholder="NFT #"
                  onChange={(e) => setID(e.target.value)}
                />
              </div>
              <p>Inspect your position, select an output token and review the swap before exiting.</p>
              <button className="primary" disabled={!validID(id)} onClick={() => props.openID(id)}>
                Review position <ArrowRight size={18} />
              </button>
            </>
          ) : (
            <>
              <Amount {...{ wallet, input, setInput, amount: value, setAmount: setValue }} />
              <div className="flow">
                <span>
                  <ArrowDown size={16} />
                </span>
              </div>
              <div className="receive">
                <small>You receive</small>
                <div className="row">
                  <Pair />
                  <small>
                    {q?.rows.length ?? s.weights.filter(Boolean).length} NFT
                    {(q?.rows.length ?? s.weights.filter(Boolean).length) > 1 ? 's' : ''}
                  </small>
                </div>
              </div>
              {q && (
                <div className="mix">
                  <div className="row">
                    <small>wugnot {num(share, 1)}%</small>
                    <small>GNS {num(100 - share, 1)}%</small>
                  </div>
                  <div>
                    <i style={{ width: share + '%' }} />
                  </div>
                </div>
              )}
              <div className="metrics">
                <Metric name="Est. swap">
                  {q ? fmt(q.swap) + ' → ' + fmt(q.received) + ' ' + other : '—'}
                </Metric>
                <Metric name="Price impact">
                  {q ? (q.impact < 0.001 && q.swap > 0n ? '<0.001%' : num(q.impact, 3) + '%') : '—'}
                </Metric>
                <Metric name="Slippage limit">
                  <button className="link" onClick={() => show(!settings)}>
                    {slip / 100}% <ChevronDown size={14} />
                  </button>
                </Metric>
                <Metric name="Est. network fee">{q ? '≈ ' + num(q.gas, 2) + ' GNOT' : '—'}</Metric>
              </div>
              {(!amount || error || quote.error) && (
                <div role="alert" className="warning">
                  {!amount ? 'Enter a positive amount, up to six decimals.' : error || quote.error}
                </div>
              )}
              {q && q.impact > 1 && (
                <div role="alert" className="warning">
                  High price impact. Check the swap amount.
                </div>
              )}
              <button
                className="primary"
                disabled={!amount || props.loadingWallet || (!!wallet && !q && !quote.error)}
                onClick={preview}
              >
                {!amount ? (
                  'Enter an amount'
                ) : props.loadingWallet ? (
                  'Reading balances…'
                ) : props.walletError ? (
                  'Retry balances'
                ) : !wallet ? (
                  <>
                    <Wallet size={19} />
                    {demoBuild ? 'View address' : 'Connect wallet'}
                  </>
                ) : expired || quote.error ? (
                  'Refresh quote'
                ) : q ? (
                  props.watch ? (
                    'Simulate only'
                  ) : (
                    'Review transaction'
                  )
                ) : (
                  'Fetching quote…'
                )}
              </button>
              {!wallet && !props.watch && !demoBuild && (
                <button
                  className="link demo"
                  onClick={() => {
                    setValue('2')
                    setInput(0)
                    setRange(1000)
                    setWeights(preset('Curve'))
                    one(false)
                    props.demo()
                  }}
                >
                  Try a read-only Onyx demo <ArrowRight size={14} />
                </button>
              )}
              <div className="row footnote">
                <small>{single ? 'Funnel v9' : 'GnoSwap direct · Multi-range'}</small>
                <button className="link" onClick={refresh}>
                  <RefreshCw size={12} />
                  {q
                    ? expired
                      ? 'Expired'
                      : Math.max(0, Math.floor((now - q.at) / 1000)) + 's ago'
                    : quote.error
                      ? 'Retry'
                      : 'Refresh'}
                </button>
              </div>
            </>
          )}
        </section>
      </div>
      <Analysis {...{ network, m, live, amount, input, q, range, weights: s.weights }} />
    </>
  )
}
