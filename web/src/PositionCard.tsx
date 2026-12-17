import { motionOK } from './Motion'
import { VisitChanges } from './TrackedStrategy'
import { useCallback, useEffect, useState, useRef, useLayoutEffect } from 'react'
import {
  ChevronDown,
  EyeOff,
  History,
  Activity,
  ArrowRight,
  Plus,
  RefreshCw,
  Coins,
  LogOut,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react'
import { Gno, readError, type Action, type Holding, labels, manageCalls } from './sdk'
import { num, Pair, Coin, short } from './Assets'
import { Amount, Range, type Shared, Slippage, useRead } from './Studio'
import { fmt, units } from './math'
import { demoBuild } from './build'
import { RangeScale } from './RangeScale'
import { containsSpot, tokenShare } from './allocation'

const actions: Record<Action, string> = {
  Rebalance: 'Rebalance',
  Compound: 'Compound',
  AddTo: 'Add funds',
  ZapOut: 'Zap out',
}
const icons = { Rebalance: RefreshCw, Compound: Coins, AddTo: Plus, ZapOut: LogOut }

function Holdings({ p }: { p: Holding }) {
  const principal = (Number(p.x) * p.price + Number(p.y)) / 1e6
  const fees = (Number(p.f0) * p.price + Number(p.f1)) / 1e6
  const share = tokenShare(p.x, p.y, p.price)
  return (
    <div className="position-overview">
      <div className="position-funds">
        <div className="value-pair">
          <div>
            <span>Principal value</span>
            <strong>
              {num(principal, 5)} <small>GNS</small>
            </strong>
          </div>
          <div>
            <span>Unclaimed fees</span>
            <strong>
              {num(fees, 6)} <small>GNS</small>
            </strong>
          </div>
        </div>
        {[0, 1].map((i) => (
          <div key={i} className="asset-position">
            <span>
              <Coin i={i} />
              {fmt(i ? p.y : p.x)} {labels[i]}
            </span>
            <span>
              {fmt(i ? p.f1 : p.f0)} {labels[i]}
            </span>
          </div>
        ))}
      </div>
      <div className="position-range">
        <RangeScale band={p} spot={p.price} tick={p.tick} />
        <div className="asset-share">
          <span>{num(share, 1)}% wugnot</span>
          <div aria-hidden>
            <i style={{ width: share + '%' }} />
          </div>
          <span>{num(100 - share, 1)}% GNS</span>
        </div>
      </div>
    </div>
  )
}

function FeeCheck({ fees, gas }: { fees: number; gas: number }) {
  const cost = gas - fees
  return (
    <div className="fee-check">
      <div className="fee-values">
        <div>
          <span>Fees to reinvest</span>
          <strong>
            {num(fees, 6)} <small>GNOT</small>
          </strong>
        </div>
        <div>
          <span>Estimated gas</span>
          <strong>
            {num(gas, 6)} <small>GNOT</small>
          </strong>
        </div>
      </div>
      <div className={'fee-signal' + (cost > 0 ? ' costly' : '')}>
        {cost > 0 ? <AlertTriangle size={19} /> : <ShieldCheck size={19} />}
        <div>
          <b>
            {!fees
              ? 'No fees to compound'
              : cost > 0
                ? 'Gas exceeds fees by ' + num(cost, 6) + ' GNOT'
                : cost === 0
                  ? 'Gas equals fee value'
                  : 'Fees exceed gas by ' + num(-cost, 6) + ' GNOT'}
          </b>
          <p>
            {cost > 0
              ? 'Waiting for more fees may cost less.'
              : 'Fees are reinvested in this position.'}
          </p>
        </div>
      </div>
    </div>
  )
}

type PositionState = 'other' | 'open' | 'closed' | 'checking' | 'unavailable'
type ListProps = {
  ids: string[]
  viewer: string
  props: Shared
  exitID: string
  report: (p: Holding) => void
  remove: (id: string) => void
}

export function PositionList({ ids, viewer, props, exitID, report, remove }: ListProps) {
  const [states, update] = useState<Record<string, PositionState>>({})
  const status = useCallback((id: string, state: PositionState) => {
    update((previous) => (previous[id] === state ? previous : { ...previous, [id]: state }))
  }, [])
  const open = ids.filter((id) => states[id] === 'open')
  const other = ids.filter((id) => states[id] === 'other')
  const history = ids.filter((id) => states[id] === 'closed')
  const rest = ids.filter(
    (id) => states[id] !== 'open' && states[id] !== 'closed' && states[id] !== 'other',
  )
  const card = (id: string) => (
    <PositionCard
      key={id + '/' + (id === exitID)}
      {...{ id, viewer, props, report, status }}
      start={exitID === id}
      remove={() => remove(id)}
    />
  )
  if (!ids.length) return null
  // Keep the same keyed cards mounted as reads finish and move them into their
  // groups in DOM order so tab navigation matches the visual order.
  return (
    <div className="positionGrid">
      {[
        open.length > 0 && (
          <h2 className="portfolio-section" key="open">
            <Activity size={18} />
            Open positions <span>{open.length}</span>
          </h2>
        ),
        ...open.map(card),
        ...rest.map(card),
        other.length > 0 && (
          <h2 className="portfolio-section" key="other">
            Other owners
          </h2>
        ),
        ...other.map(card),
        history.length > 0 && (
          <h2 className="portfolio-section history-caption" key="history">
            <History size={18} />
            History <span>{history.length}</span>
          </h2>
        ),
        ...history.map(card),
      ]}
    </div>
  )
}

function PositionCard({
  id,
  viewer,
  props,
  start,
  report,
  status,
  remove,
}: {
  id: string
  viewer: string
  props: Shared
  start: boolean
  status: (id: string, state: PositionState) => void
  report: (p: Holding) => void
  remove: () => void
}) {
  const { network, epoch, wallet, connect, review, slip, setSlip } = props
  const [expanded, expand] = useState(start)
  const [action, setAction] = useState<Action>(start ? 'ZapOut' : 'Rebalance'),
    [range, setRange] = useState(500),
    [input, setInput] = useState(0),
    [value, setValue] = useState('1'),
    [err, setErr] = useState('')
  const key = [id, network, viewer, epoch].join('/')
  const { data: p, error } = useRead((sig) => new Gno(network, sig).position(id), key)
  useEffect(() => {
    status(
      id,
      p
        ? viewer && p.owner !== viewer
          ? 'other'
          : 'open'
        : error === 'Closed position'
          ? 'closed'
          : error
            ? 'unavailable'
            : 'checking',
    )
  }, [status, id, viewer, p, error])
  useEffect(() => {
    if (p) report(p)
  }, [p, report])
  const [busy, setBusy] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const [closing, setClosing] = useState(false)
  const toggle = () => {
    setClosing(expanded && motionOK())
    expand(!expanded)
  }
  useLayoutEffect(() => {
    const el = panel.current
    if (!el || (!expanded && !closing)) return
    const reveal = () => el.scrollIntoView({ block: 'nearest' })
    if (!motionOK()) {
      if (expanded) reveal()
      if (closing) setClosing(false)
      return
    }
    const collapsed = { height: '0px', paddingBlock: '0px', opacity: 0.1 }
    const open = { height: el.scrollHeight + 1 + 'px', opacity: 1 }
    const anim = el.animate(expanded ? [collapsed, open] : [open, collapsed], {
      duration: expanded ? 230 : 165,
      easing: 'cubic-bezier(.23,.72,.24,1)',
    })
    anim.onfinish = () => {
      if (expanded) reveal()
      setClosing(false)
    }
    return () => anim.cancel()
  }, [expanded, closing, !!p])
  const last = useRef<{ owner: string; price: number } | undefined>(undefined)
  const [change, showChange] = useState<number>()
  useEffect(() => {
    if (!p) return
    const old = last.current
    showChange(
      old && old.owner === p.owner && old.price > 0 ? (p.price / old.price - 1) * 100 : undefined,
    )
    last.current = { owner: p.owner, price: p.price }
  }, [p])
  const param = action === 'ZapOut' ? input : range
  const t = useRead(
    (sig) => new Gno(network, sig).transition(id, action as 'ZapOut' | 'Rebalance', param),
    [key, action, param].join('/'),
    200,
    expanded && !!p && (action === 'ZapOut' || action === 'Rebalance'),
  )
  const actionScope = [key, action, range, input, value, slip, expanded].join('/')
  const activeScope = useRef(actionScope)
  activeScope.current = actionScope
  useEffect(() => {
    activeScope.current = actionScope
    return () => {
      activeScope.current = ''
    }
  }, [actionScope])
  const hideButton = (
    <button className="position-hide" onClick={remove} aria-label={'Hide position #' + id}>
      <EyeOff size={15} /> Hide
    </button>
  )
  if (error === 'Closed position') {
    const event =
      network === 'Mainnet' && ['1613', '1614', '1615'].includes(id)
        ? 'Strategy #1 · Group exit'
        : network === 'Mainnet' && id === '1605'
          ? 'Rebalanced into #1606'
          : network === 'Mainnet' && (id === '1604' || id === '1606')
            ? 'Exited to wugnot'
            : 'No remaining liquidity'
    return (
      <article className="closed-nft">
        <strong>
          <span className="history-pair" aria-hidden>
            <Coin i={0} />
            <Coin i={1} />
          </span>
          Position #{id}
        </strong>
        <span>{event}</span>
        <b>Closed</b>
        {hideButton}
      </article>
    )
  }
  if (!p)
    return (
      <div className="position-pending">
        <strong>Position #{id}</strong>
        <span>{error || 'Checking…'}</span>
        {error && (
          <button className="link" onClick={props.refresh}>
            Retry
          </button>
        )}
        {hideButton}
      </div>
    )
  const active = containsSpot(p, p.tick),
    fees = (Number(p.f0) + Number(p.f1) / p.price) / 1e6
  const gas = { ZapOut: 0.26, Compound: 0.25, AddTo: 0.3, Rebalance: 0.35 }[action]
  const ready = async () => {
    if (!wallet) return props.walletError ? props.refresh() : connect()
    if (busy) return
    setBusy(true)
    setErr('')
    try {
      const at = Date.now(),
        api = new Gno(network),
        s = { input, amount: units(value), slip, range, weights: [100] }
      const [fresh, w, tx] = await Promise.all([
        api.position(id),
        api.wallet(wallet.owner),
        action === 'ZapOut' || action === 'Rebalance'
          ? api.transition(id, action, param)
          : undefined,
      ])
      if (activeScope.current !== actionScope) return
      if (fresh.tick !== p.tick || (tx && tx.tick !== fresh.tick))
        throw Error('Price moved. Refresh positions and review again.')
      const summary = tx
        ? (action === 'ZapOut'
            ? 'Est. principal payout ' + fmt(tx.total) + ' ' + labels[input]
            : 'New ticks ' + tx.lo + ' → ' + tx.hi) +
          ' · Swap ' +
          fmt(tx.sold) +
          ' ' +
          labels[tx.input] +
          ' for ≈ ' +
          fmt(tx.received) +
          ' ' +
          labels[1 - tx.input]
        : action === 'AddTo'
          ? value + ' ' + labels[input]
          : 'Fees ' + fmt(fresh.f0) + ' wugnot + ' + fmt(fresh.f1) + ' GNS'
      review({
        title: actions[action] + ' #' + id,
        previous: fresh,
        account: w,
        at,
        gas,
        detail: summary + ' · ' + slip / 100 + '% slippage',
        calls: manageCalls(fresh, w, action, s, at),
      })
    } catch (e) {
      if (activeScope.current === actionScope) setErr(readError(e))
    } finally {
      setBusy(false)
    }
  }

  const checking = action === 'Rebalance' || action === 'ZapOut'
  const invalid = action === 'AddTo' && !units(value)
  const wrongOwner = !!wallet && wallet.owner !== p.owner
  const preview = t.data?.tick === p.tick ? t.data : undefined
  const problem = t.error || (t.data && !preview ? 'The price changed. Refresh the position.' : '')
  return (
    <section className="card position" aria-label={'Position #' + id}>
      <div className="position-title">
        <div className="position-id">
          <Pair />
          <h3>
            Position #{id} <span>· Owner {short(p.owner)}</span>
          </h3>
        </div>
        <span className={'range-status' + (active ? '' : ' outside')}>
          {active ? 'In range' : 'Out of range'}
        </span>
        <div className="position-controls">
          <button
            className="outline"
            aria-expanded={expanded}
            aria-controls={'manage-' + id}
            onClick={toggle}
          >
            Manage <ChevronDown size={16} />
          </button>
          {hideButton}
        </div>
      </div>
      <Holdings p={p} />
      <VisitChanges p={p} viewer={viewer} />
      {change !== undefined && Math.abs(change) >= 0.001 && (
        <div className="spot-change" role="status">
          Spot price since last refresh{' '}
          <b>
            {change > 0 ? '+' : ''}
            {num(change, 3)}%
          </b>
        </div>
      )}
      <div
        ref={panel}
        id={'manage-' + id}
        hidden={!expanded && !closing}
        inert={!expanded}
        className="manage-panel"
      >
        {(expanded || closing) && (
          <>
            <div className="action-picker" role="group" aria-label="Position action">
              {(Object.keys(actions) as Action[]).map((a) => {
                const Icon = icons[a]
                return (
                  <button
                    key={a}
                    aria-pressed={action === a}
                    onClick={() => {
                      setErr('')
                      setAction(a)
                    }}
                  >
                    <Icon size={17} aria-hidden />
                    {actions[a]}
                  </button>
                )
              })}
            </div>
            <div className="manage-grid">
              <div className="action-result" key={action}>
                {action === 'Rebalance' && (
                  <>
                    <div className="row wrap">
                      <h3>New range</h3>
                      <Range value={range} onChange={setRange} />
                    </div>
                    {preview && <RangeScale band={p} next={preview} spot={p.price} tick={p.tick} />}
                  </>
                )}
                {action === 'ZapOut' && (
                  <>
                    <div className="row wrap">
                      <h3>Receive</h3>
                      <div className="seg" role="group" aria-label="Payout token">
                        {labels.map((l, i) => (
                          <button key={l} aria-pressed={input === i} onClick={() => setInput(i)}>
                            <Coin i={i} />
                            {l}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="exit-total" aria-live="polite">
                      <span>Estimated principal payout</span>
                      <strong>
                        {preview ? fmt(preview.total) : '—'} <small>{labels[input]}</small>
                      </strong>
                    </div>
                  </>
                )}
                {action === 'AddTo' && (
                  <>
                    <Amount
                      inputId={'amount-' + id}
                      {...{ wallet, input, setInput, amount: value, setAmount: setValue }}
                    />
                    {invalid ? (
                      <p className="bad">Enter a positive amount with up to six decimals.</p>
                    ) : (
                      <p>
                        This deposit increases the liquidity of position #{id} within the current
                        price range.
                      </p>
                    )}
                  </>
                )}
                {action === 'Compound' && <FeeCheck fees={fees} gas={gas} />}
                {checking &&
                  (problem ? (
                    <div className="warning row wrap" role="alert">
                      {problem}
                      <button className="outline" onClick={props.refresh}>
                        Refresh
                      </button>
                    </div>
                  ) : !preview ? (
                    <p role="status">Reading the swap estimate…</p>
                  ) : (
                    <>
                      <div className="position-swap">
                        <span>Estimated swap</span>
                        {preview.sold > 0n ? (
                          <strong>
                            {fmt(preview.sold)} {labels[preview.input]}
                            <ArrowRight size={15} aria-label="to" />
                            {fmt(preview.received)} {labels[1 - preview.input]}
                          </strong>
                        ) : (
                          <strong>No swap needed</strong>
                        )}
                      </div>
                      <p>
                        {action === 'Rebalance'
                          ? 'A new NFT replaces this position and reinvests its fees.'
                          : 'Payout excludes fee collection and withdrawal costs.'}
                      </p>
                    </>
                  ))}
              </div>
              <div className="action-review">
                <Slippage {...{ slip, setSlip }} />
                <div className="summary-line">
                  <span>Est. network fee</span>
                  <b>≈ {gas} GNOT</b>
                </div>
                <div className="summary-line">
                  <span>NFT approval</span>
                  <b>{p.approved ? 'Approved' : 'Required'}</b>
                </div>
                {wrongOwner && (
                  <p className="owner-hint">
                    View the owner address {short(p.owner)} to simulate this position.
                  </p>
                )}
                {err && (
                  <p role="alert" className="warning">
                    {err}
                  </p>
                )}
                <button
                  className="primary"
                  disabled={
                    busy ||
                    props.loadingWallet ||
                    wrongOwner ||
                    invalid ||
                    (action === 'Compound' && !fees) ||
                    (checking && !preview && !!wallet)
                  }
                  onClick={ready}
                >
                  {busy
                    ? 'Checking position…'
                    : props.loadingWallet
                      ? 'Reading balances…'
                      : props.walletError
                        ? 'Retry balances'
                        : !wallet
                          ? demoBuild
                            ? 'View address'
                            : 'Connect wallet'
                          : wrongOwner
                            ? 'Owner only'
                            : (props.watch ? 'Simulate ' : 'Review ') +
                              actions[action].toLowerCase()}
                </button>
                {props.watch && (
                  <div className="safe-action">
                    <ShieldCheck size={15} />
                    Read only · No transfers
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  )
}
