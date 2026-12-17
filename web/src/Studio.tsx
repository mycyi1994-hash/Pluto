import { Picker } from './Picker'
import { AmountTick, MotionNav } from './Motion'
import { DistributionFlow } from './DistributionFlow'
import { toRanges, rangesForBlock } from './projection'
import { Introduction } from './Release'
import { RangeScale } from './RangeScale'
import { Coin, Pair, num } from './Assets'
import { tokenShare } from './allocation'
import { Breakdown } from './Breakdown'
import { MobileTicket } from './MobileTicket'
import { Costs } from './Costs'
import { demoBuild } from './build'
import { Lab, Exposure } from './Lab'
import { Strategy } from './Strategy'
import { type StrategyData } from './strategyData'
import { Simulator } from './Scenario'
import { Depth } from './Depth'
import { cachedDepth } from './depthData'
import { Compare } from './Compare'
import { useState, useRef, useEffect, useMemo, ReactNode } from 'react'
import {
  ShieldCheck,
  Info,
  ChevronsLeftRight,
  Fuel,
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
import { Market, split, draw, shapes, preset, fmt, modelBands, price, units } from './math'
import {
  labels,
  networks,
  minRangeBudget,
  poolPrice,
  Settings,
  Network,
  Gno,
  readError,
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
  const [state, set] = useState<{ data?: T; error?: string; key: string }>({
    key: '',
  })
  useEffect(() => {
    if (!enabled) return
    const c = new AbortController()
    const t = setTimeout(() => {
      fn(c.signal)
        .then((data) => {
          if (!c.signal.aborted) set({ data, key })
        })
        .catch((e) => {
          if (!c.signal.aborted) set({ error: readError(e), key })
        })
    }, delay)
    return () => {
      clearTimeout(t)
      c.abort()
    }
  }, [key, enabled])
  return state.key === key && enabled ? state : { data: undefined, error: undefined }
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
type EditorProps = {
  insight: ReactNode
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
  selected: number | null
  select: (i: number | null) => void
  hoveredRange: number | null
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
  selected,
  select,
  hoveredRange,
  insight,
}: EditorProps) {
  const [directEdit, setDirectEdit] = useState(false)
  const [mirror, setMirror] = useState(false),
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
  const peak = Math.max(...weights)
  const hasPeak = weights.some((w) => w < peak)
  const mapped = weights.length === 16
  const ranges = toRanges(weights)
  const funded = ranges.filter(Boolean).length
  const linked = selected == null ? [] : rangesForBlock(selected, weights.length)
  const share = selected === null ? 0 : (100 * (weights[selected] || 0)) / total
  const slice = selected === null || !amount ? 0n : split(amount, weights.map(BigInt))[selected]
  const native = networks[network].version === 'v11'
  const set = (w: number[]) => {
    if (w.some(Boolean)) {
      setDirectEdit(true)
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
    setDirectEdit(false)
    setKind(name)
    if (name !== 'Custom') setWeights(preset(name, weights.length))
  }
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
          1 wugnot ={' '}
          <b>
            <AmountTick value={num(poolPrice(m), 5)} /> GNS
          </b>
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
              <Picker
                kind="blocks"
                label="Block count"
                value={weights.length}
                items={[3, 5, 9, 16].map((n) => ({
                  value: n,
                  name: n + ' blocks',
                  icon: (
                    <span className="picker-ticks" aria-hidden>
                      {Array.from({ length: n }, (_, i) => (
                        <i key={i} />
                      ))}
                    </span>
                  ),
                }))}
                change={(count) => {
                  setDirectEdit(false)
                  if (kind === 'Custom') setKind('Curve')
                  select(null)
                  setWeights(preset(kind === 'Custom' ? 'Curve' : kind, count))
                }}
              />
            </div>
            <div className="controls">
              <button
                className="link"
                aria-pressed={mirror}
                onClick={() => {
                  if (!mirror && !weights.every((w, i) => w === weights[weights.length - 1 - i]))
                    set(
                      weights.map((w, i) => Math.round((w + weights[weights.length - 1 - i]) / 2)),
                    )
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
              data-dense={mapped}
              data-count={weights.length}
              key={weights.length}
              data-direct={directEdit}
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
                  data-peak={hasPeak && w === peak}
                  data-highlight={
                    hoveredRange !== null &&
                    rangesForBlock(i, weights.length).includes(hoveredRange) &&
                    !!w
                  }
                  key={i}
                  role="slider"
                  aria-label={'Block ' + (i + 1)}
                  aria-orientation="vertical"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={w}
                  aria-valuetext={
                    num((w / total) * 100, 2) +
                    '% of budget' +
                    (hasPeak && w === peak ? ', highest weight' : '')
                  }
                  tabIndex={0}
                  onFocus={() => select(i)}
                  onBlur={() => select(null)}
                  onKeyDown={(e) => {
                    if (
                      ['ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(
                        e.key,
                      )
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
                  <div
                    className="bar"
                    style={{
                      height: Math.max(1, w) + '%',
                      transitionDelay: directEdit
                        ? '0ms'
                        : Math.abs(i - (weights.length - 1) / 2) * 13 + 'ms',
                    }}
                  >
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
              <span
                style={{
                  left: (100 * (m.tick - m.lower)) / (m.upper - m.lower) + '%',
                }}
              >
                {num(poolPrice(m))} • Spot
              </span>
              <span>{num(price(m.upper))}</span>
            </div>
          </div>
          <div className="row guidance">
            <small>
              {selected === null ? (
                <>
                  <MousePointer2 size={15} /> Drag to shape · ↑ ↓ to edit
                </>
              ) : (
                <>
                  <b>
                    #{selected + 1} · {num(share, 2)}%
                  </b>
                  {amount > 0n && (
                    <span>
                      {fmt(slice || 0n)} {labels[input]}
                    </span>
                  )}
                </>
              )}
            </small>
            <div className="block-route">
              <span>
                {selected !== null && mapped && share
                  ? 'Range ' + linked.map((i) => i + 1).join(' + ')
                  : (mapped ? '16 blocks → ' : '') + funded + (funded === 1 ? ' range' : ' ranges')}
              </span>
              <details className="terms">
                <summary aria-label="How ranges work">
                  <Info size={16} />
                </summary>
                <div>
                  <b>{native ? 'Funnel v11' : 'GnoSwap direct'}</b>
                  {mapped
                    ? 'The 16 drawing blocks are combined by overlap into 9 price ranges. Weights are rounded to integers. See Breakdown for the final amounts.'
                    : 'Each funded block maps to one price range.'}
                  <b>One NFT per funded range</b>
                  At least {fmt(minRangeBudget)} {labels[input]} per range. Unused tokens stay in
                  your wallet.
                  {!native && ' This version uses direct GnoSwap calls for Blocks.'}
                  <b>Price protection</b>Slippage limits price movement at execution, not later
                  losses.
                </div>
              </details>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="single">
            {live ? (
              <Depth market={m} network={network} />
            ) : (
              <RangeScale band={{ lo: m.lower, hi: m.upper }} tick={m.tick} spot={poolPrice(m)} />
            )}
          </div>
          <p className="note">
            <b>Funnel {networks[network].version} · ZapIn</b> swaps part of the deposit, mints one
            NFT to the owner and refunds unused tokens.
          </p>
        </>
      )}
      <div className="row bandline">
        <b>Price range</b>
        <Range single={single} value={range} onChange={setRange} />
      </div>
      {!single && insight}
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
        <Picker
          kind="token"
          label="Deposit asset"
          value={input}
          change={setInput}
          items={labels.map((name, i) => ({
            name,
            value: i,
            icon: <Coin i={i} />,
            note: i ? 'GnoSwap' : 'Wrapped GNOT',
          }))}
        />
      </div>
    </div>
  )
}
export function Slippage({ slip, setSlip }: { slip: number; setSlip: (n: number) => void }) {
  return (
    <div className="row slip">
      <span>Slippage limit</span>
      <div className="seg" role="group" aria-label="Slippage limit">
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
  const rows = useMemo(
    () => q?.rows ?? modelBands(m, weights, amount || 1000000n, input),
    [q, m, weights, amount, input],
  )
  const warmDepth = () => {
    if (live) cachedDepth(network, m)
  }
  return (
    <section className="card analysis">
      <div className="row">
        <MotionNav label="Analysis">
          {['Breakdown', 'Simulator', 'Pool depth', 'Compare'].map((s, i) => (
            <button
              key={s}
              onPointerEnter={i === 2 ? warmDepth : undefined}
              onFocus={i === 2 ? warmDepth : undefined}
              aria-pressed={tab === i}
              onClick={() => setTab(i)}
            >
              {s}
            </button>
          ))}
        </MotionNav>
        <small className="quote-state">
          {tab === 3
            ? 'Equal starting budgets'
            : tab === 2
              ? network
              : q
                ? 'Quoted amounts'
                : 'Preview only'}
        </small>
      </div>
      {!tab &&
        (amount ? (
          <Breakdown
            key={[network, input, range, weights.length].join('/')}
            {...{ m, rows, input, amount }}
            single={weights.length === 1}
          />
        ) : (
          <p>Enter a positive deposit to see its distribution.</p>
        ))}
      {tab === 1 &&
        (!amount ? (
          <p>Enter a valid budget to simulate.</p>
        ) : (
          <Simulator p={poolPrice(m)} {...{ rows, move, setMove }} />
        ))}
      {tab === 3 && (
        <>
          <Compare {...{ m, amount, input, weights, move, setMove, range }} />
          <Costs />
        </>
      )}
      {tab === 2 &&
        (live ? (
          <Depth market={m} network={network} />
        ) : (
          <p>Reconnect to view initialized ticks.</p>
        ))}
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
  props: Shared & {
    reviewing: boolean
    initial: StrategyData | null
    loadStrategy: (data: StrategyData) => void
    openID: (id: string) => void
    demo: () => void
    positions: () => void
    sample: boolean
    proof: () => void
  },
) {
  const { network, wallet, connect, review, epoch, refresh, slip, setSlip } = props
  const ticket = useRef<HTMLElement>(null)
  const [range, setRange] = useState(props.initial?.range ?? 1000),
    [weights, setWeights] = useState(
      props.initial && props.initial.weights.length > 1
        ? props.initial.weights
        : preset('Curve', 16),
    ),
    [single, one] = useState(
      props.initial ? props.initial.weights.length === 1 : networks[network].version !== 'v11',
    ),
    [value, setValue] = useState(
      props.initial ? fmt(props.initial.amount) : !single ? '0.1' : props.watch ? '2' : '100',
    ),
    [input, setInput] = useState(props.initial?.input ?? 0),
    [selected, select] = useState<number | null>(null),
    [hoveredRange, hover] = useState<number | null>(null),
    [settings, show] = useState(false),
    [exit, setExit] = useState(false),
    [id, setID] = useState(''),
    [error, fail] = useState('')
  const amount = units(value),
    key = [network, epoch, range, input, amount, slip, single, weights].join('/')
  const drawing = single ? [100] : weights
  const execution = useMemo(() => (single ? [100] : toRanges(weights)), [weights, single])
  const s: Settings = { amount, input, range, slip, weights: execution }
  const linked =
    selected !== null && weights[selected] ? rangesForBlock(selected, weights.length) : []
  useEffect(() => {
    select(null)
    hover(null)
  }, [single, weights.length, exit, network])
  const base = useRead(
    (sig) => new Gno(network, sig).market(0, 10000000n, range),
    [network, range, epoch].join('/'),
  )
  const quote = useRead((sig) => estimate(new Gno(network, sig), s), key, 420, !!amount && !exit)
  const q = quote.data
  const request = [network, range, input, amount, slip, single, weights].join('/')
  const [priorQuote, retain] = useState<{ request: string; quote: Quote }>()
  useEffect(() => {
    if (q) retain({ request, quote: q })
  }, [request, q])
  // Preserve the last price during background refresh only. A cached market
  // is never used for the review, simulations or transaction calls.
  const marketKey = [network, range].join('/')
  const [recent, remember] = useState<{ key: string; market: Market }>()
  const currentMarket = q?.m ?? base.data
  useEffect(() => {
    if (currentMarket) remember({ key: marketKey, market: currentMarket })
  }, [marketKey, currentMarket])
  const m = currentMarket ?? (recent?.key === marketKey ? recent.market : snapshot(network, range))
  const live = !!currentMarket
  useEffect(() => {
    // Keep the Blocks inspector warm as soon as a live plan is available.
    if (!single && base.data) cachedDepth(network, base.data)
  }, [network, single, base.data])
  const [now, time] = useState(Date.now())
  useEffect(() => {
    const i = setInterval(() => time(Date.now()), 1000)
    return () => clearInterval(i)
  }, [])
  useEffect(() => {
    if (props.reviewing) return
    const t = setInterval(refresh, 60000)
    return () => clearInterval(t)
  }, [network, epoch, props.reviewing])
  const expired = !!q && now - q.at >= ttl,
    other = labels[1 - input]
  const pending = !q && !quote.error && !!amount && !exit
  // An identical, unexpired quote can stay visible during a refresh.
  // Only q, never display, enables the review button.
  const display =
    q ??
    (pending && priorQuote?.request === request && now - priorQuote.quote.at < ttl
      ? priorQuote.quote
      : undefined)
  const modeled = useMemo(
    () => modelBands(m, execution, amount, input),
    [m, execution, amount, input],
  )
  const shown = display?.rows ?? modeled
  const share = shown.length
    ? tokenShare(
        shown.reduce((n, r) => n + r.x, 0n),
        shown.reduce((n, r) => n + r.y, 0n),
        poolPrice(display?.m ?? m),
      )
    : 0
  const historyOnly = demoBuild && !live && !!base.error && network === 'Mainnet'
  const demoPlan = network === 'Mainnet' && props.watch
  const preview = () => {
    if (historyOnly) return props.proof()
    if (!wallet && props.walletError) return refresh()
    if (!wallet) return connect()
    if (!q || expired) return refresh()
    try {
      review({
        title: props.watch || demoBuild ? 'Zap preview' : 'Review zap',
        calls: depositCalls(q, wallet),
        at: q.at,
        gas: q.gas,
        detail:
          fmt(amount) +
          ' ' +
          labels[input] +
          ' → ' +
          (single ? '1 LP position' : '1 LP strategy') +
          ' · ' +
          q.rows.length +
          (q.rows.length === 1 ? ' range · ' : ' ranges · ') +
          (q.direct ? 'GnoSwap direct' : 'Funnel ' + networks[network].version) +
          ' · ' +
          slip / 100 +
          '% tolerance',
        quote: q,
        drawing: [...drawing],
      })
    } catch (e) {
      fail(readError(e))
    }
  }
  useEffect(() => fail(''), [key, wallet])
  return (
    <>
      <div className="row heading">
        <Introduction
          proof={props.proof}
          network={network}
          lab={
            networks[network].version === 'v11' ? (
              <Lab market={m} live={live} network={network} apply={props.loadStrategy} />
            ) : null
          }
        />
        <div className="studio-tools">
          <Strategy
            data={{ network, amount, input, range, weights: drawing }}
            onApply={props.loadStrategy}
          />
          <div className="seg modes">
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
          </div>
        </div>
      </div>
      {!live && base.error && (
        <div role="alert" className="warning row offline-note">
          <span>
            {network} offline · Reference prices from {snapshot(network, range).when.slice(0, 10)} ·
            Simulation paused
          </span>
          <button onClick={refresh}>Retry</button>
        </div>
      )}
      <div className="workspace">
        {!exit && (
          <MobileTicket
            single={single}
            target={ticket}
            count={s.weights.filter(Boolean).length}
            amount={amount ? fmt(amount) + ' ' + labels[input] : 'Set amount'}
          />
        )}
        <Editor
          insight={
            <Exposure
              rows={shown}
              p={poolPrice(display?.m ?? m)}
              weights={execution}
              modeled={!display}
            />
          }
          key={network + String(props.watch)}
          {...{
            network,
            m,
            weights,
            setWeights,
            range,
            setRange,
            amount,
            input,
            single,
            live,
            selected,
            select,
            hoveredRange,
          }}
        />
        <section ref={ticket} tabIndex={-1} aria-label="Deposit and exit" className="card ticket">
          <div className="row">
            <MotionNav label="Liquidity action">
              {['Zap In', 'Zap Out'].map((s, i) => (
                <button key={s} aria-pressed={exit === !!i} onClick={() => setExit(!!i)}>
                  {s}
                </button>
              ))}
            </MotionNav>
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
              <div className="withdraw-entry">
                <Layers3 size={30} />
                <h2>Withdraw liquidity</h2>
                <p>Choose a strategy in Positions to withdraw all its active ranges together.</p>
                <button className="primary" onClick={props.positions}>
                  View positions <ArrowRight size={18} />
                </button>
              </div>
              {!props.sample && (
                <details className="withdraw-manual">
                  <summary>Find by NFT ID</summary>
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
                  <p>
                    Inspect your position, select an output token and review the swap before
                    exiting.
                  </p>
                  <button
                    className="primary"
                    disabled={!validID(id)}
                    onClick={() => props.openID(id)}
                  >
                    Review position <ArrowRight size={18} />
                  </button>
                </details>
              )}
            </>
          ) : (
            <>
              <Amount
                {...{
                  wallet,
                  input,
                  setInput,
                  amount: value,
                  setAmount: setValue,
                }}
              />
              <div className="distribution-shell">
                <DistributionFlow
                  single={single}
                  weights={execution}
                  amount={amount}
                  input={input}
                  active={hoveredRange}
                  onActive={hover}
                  linked={linked}
                />
              </div>
              <div className="estimate-view" aria-busy={pending}>
                <div className="mix">
                  <div className="row">
                    <span>
                      wugnot{' '}
                      <b>
                        <AmountTick value={shown.length ? num(share, 1) + '%' : '—'} />
                      </b>
                    </span>
                    <span>
                      GNS{' '}
                      <b>
                        <AmountTick value={shown.length ? num(100 - share, 1) + '%' : '—'} />
                      </b>
                    </span>
                  </div>
                  <div data-empty={!shown.length}>
                    <i style={{ width: shown.length ? share + '%' : '0%' }} />
                  </div>
                </div>
                <div className="swap-estimate">
                  <span>Est. swap</span>
                  <b>
                    {display ? (
                      <>
                        <AmountTick value={fmt(display.swap)} /> <span>{labels[input]}</span>{' '}
                        <ArrowRight size={15} /> <AmountTick value={fmt(display.received)} />{' '}
                        <span>{other}</span>
                      </>
                    ) : (
                      '—'
                    )}
                  </b>
                </div>
                <div className="quote-stats">
                  <div>
                    <span>Impact</span>
                    <b>
                      {display
                        ? display.impact < 0.001 && display.swap > 0n
                          ? '<0.001%'
                          : num(display.impact, 3) + '%'
                        : '—'}
                    </b>
                  </div>
                  <button onClick={() => show(!settings)} aria-expanded={settings}>
                    <span>Slippage</span>
                    <b>
                      {slip / 100}% <ChevronDown size={14} />
                    </b>
                  </button>
                  <div>
                    <span>
                      <Fuel size={14} /> Est. gas
                    </span>
                    <b>{display ? num(display.gas, 2) + ' GNOT' : '—'}</b>
                  </div>
                </div>
                {networks[network].version === 'v11' && (
                  <details className="storage-note">
                    <summary>
                      Storage deposit{' '}
                      <b>
                        Variable <ChevronDown size={15} />
                      </b>
                    </summary>
                    <p>
                      Separate from gas. Mainnet strategy #1 locked 4.564 GNOT for 3 ranges on
                      entry. Actual amounts depend on chain state.
                    </p>
                  </details>
                )}
              </div>
              {(!amount || error || (quote.error && (live || !base.error))) && (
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
                disabled={
                  !amount ||
                  (!historyOnly && (props.loadingWallet || (!!wallet && !q && !quote.error)))
                }
                onClick={preview}
              >
                {!amount ? (
                  'Enter an amount'
                ) : historyOnly ? (
                  <>
                    View mainnet receipts <ArrowRight size={17} />
                  </>
                ) : props.loadingWallet ? (
                  demoPlan ? (
                    'Review mainnet quote'
                  ) : (
                    'Reading balances…'
                  )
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
                    demoPlan ? (
                      'Review mainnet quote'
                    ) : (
                      'Simulate only'
                    )
                  ) : (
                    'Review transaction'
                  )
                ) : demoPlan ? (
                  'Review mainnet quote'
                ) : (
                  'Fetching quote…'
                )}
              </button>
              {!wallet && !props.watch && !demoBuild && (
                <button className="link demo" onClick={props.demo}>
                  Preview in demo mode <ArrowRight size={14} />
                </button>
              )}
              <div className="row footnote">
                <small>
                  {(demoBuild || props.watch) && (
                    <>
                      <ShieldCheck size={15} aria-label="Read only" /> <span>Read only · </span>
                    </>
                  )}
                  {single
                    ? 'Funnel ' + networks[network].version
                    : networks[network].version === 'v11'
                      ? 'Funnel v11 · ZapInBlocks'
                      : 'GnoSwap direct'}
                </small>
                {historyOnly ? (
                  <small>Reference only</small>
                ) : (
                  <button className="link" onClick={refresh}>
                    <RefreshCw size={12} />
                    {pending
                      ? 'Updating'
                      : q
                        ? expired
                          ? 'Expired'
                          : Math.max(0, Math.floor((now - q.at) / 1000)) + 's ago'
                        : quote.error
                          ? 'Retry'
                          : 'Refresh'}
                  </button>
                )}
              </div>
            </>
          )}
        </section>
      </div>
      <Analysis {...{ network, m, live, amount, input, q, range, weights: s.weights }} />
    </>
  )
}
