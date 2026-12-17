import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ChevronDown, Copy, MoveUpRight, ShieldCheck } from 'lucide-react'
import { Coin, num, Pair, short } from './Assets'
import { Slippage, type Shared, useRead } from './Studio'
import { VisitChanges } from './TrackedStrategy'
import { containsSpot } from './allocation'
import { demoBuild } from './build'
import { fmt } from './math'
import { strategyReceipts } from './receipts'
import {
  fields,
  Gno,
  exitManyCalls,
  manageCalls,
  labels,
  networks,
  onyxWallet,
  readError,
  type Account,
  type Network,
} from './sdk'
import { simulationGas } from './simulate'
import type { StrategyData } from './strategyData'
import { readStrategy, signedAmount } from './tracking'
import './strategy-card.css'

type Strategy = Awaited<ReturnType<typeof readStrategy>>
type CardProps = {
  id: string
  props: Shared
  proof: () => void
  copy: (data: StrategyData) => void
  onInspect: (id: string) => void
  exitID?: string
}

// The strategy registry stores a mint, not an exit. Only attribute the recorded
// payout when the chain, original allocation and exact closed IDs all match.
function recordedPayout(network: Network, { mint: m, rows, closed }: Strategy) {
  const [entry, exit] = strategyReceipts
  const ids = rows.map((r) => r.id).join(',')
  if (
    network !== 'Mainnet' ||
    m.id !== '1' ||
    String(entry.height) !== m.height ||
    entry.caller !== m.owner ||
    exit.caller !== m.owner ||
    m.input !== 0 ||
    m.amount !== 100000n ||
    m.band !== 1000 ||
    m.tick !== 14076 ||
    m.weights.join(',') !== '1,4,1' ||
    rows[0].lo !== 13020 ||
    rows.at(-1)?.hi !== 15060 ||
    closed !== rows.length ||
    ids !== entry.ids.join(',') ||
    ids !== exit.ids.join(',')
  )
    return
  const [paid, remainder] = fields(exit.output)
  if (remainder === '0') return BigInt(paid)
}

function allowed(data: Strategy, account: Account) {
  return (
    !!data.totals &&
    data.open > 0 &&
    !data.unknown &&
    account.version === 'v11' &&
    data.mint.owner === account.owner &&
    data.rows.every(
      ({ p, status }) =>
        status === 'closed' ||
        (p &&
          p.owner === account.owner &&
          p.network === account.network &&
          p.version === account.version),
    )
  )
}

// Never shrink a withdrawal to a subset if ownership, price, or open ranges
// changed while the card was on screen. Simulation is performed by the review.
async function prepareWithdrawal(
  api: Gno,
  shown: Strategy,
  wallet: Account,
  input: number,
  slip: number,
) {
  const at = Date.now()
  const [fresh, account] = await Promise.all([
    readStrategy(api, shown.mint.id),
    api.wallet(wallet.owner),
  ])
  const { mint, rows } = fresh
  const old = shown.mint
  if (
    !allowed(fresh, account) ||
    account.owner !== wallet.owner ||
    mint.height !== old.height ||
    mint.amount !== old.amount ||
    mint.input !== old.input ||
    mint.band !== old.band ||
    mint.tick !== old.tick ||
    mint.weights.join() !== old.weights.join() ||
    rows.length !== shown.rows.length ||
    rows.some(({ id, status, p, lo, hi }, i) => {
      const prev = shown.rows[i]
      return (
        id !== prev.id ||
        status !== prev.status ||
        lo !== prev.lo ||
        hi !== prev.hi ||
        p?.price !== prev.p?.price ||
        p?.tick !== prev.p?.tick ||
        p?.liquidity !== prev.p?.liquidity
      )
    })
  )
    throw Error('The strategy or pool price changed. Refresh and review again.')
  const live = rows.flatMap(({ p }) => (p ? [p] : []))
  const calls =
    live.length > 1
      ? exitManyCalls(live, account, input, slip, at)
      : manageCalls(
          live[0],
          account,
          'ZapOut',
          { input, slip, amount: 0n, range: 0, weights: [100] },
          at,
        )
  return {
    title: 'Withdraw strategy',
    group: fresh,
    account,
    strategyId: mint.id,
    detail: 'Strategy #' + mint.id + ' · All remaining liquidity to ' + labels[input],
    calls,
    at,
    gas: simulationGas(calls) / 1e9,
  }
}

function Withdrawal({ data, props }: { data: Strategy; props: Shared }) {
  const { network, wallet, watch, slip, setSlip, refresh } = props
  const [input, choose] = useState(data.mint.input)
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => {
    setBusy(false)
    fail('')
    return () => {
      request.current?.abort()
      request.current = null
    }
  }, [data, network, wallet, input, slip, watch])
  const ready = wallet && wallet.network === network && allowed(data, wallet)
  const preview = demoBuild || watch || (onyxWallet && network === 'Mainnet')
  const withdraw = async () => {
    if (!ready || !wallet || request.current) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    fail('')
    try {
      const plan = await prepareWithdrawal(
        new Gno(network, controller.signal),
        data,
        wallet,
        input,
        slip,
      )
      if (!controller.signal.aborted) props.review({ ...plan, readOnly: !!preview })
    } catch (e) {
      if (!controller.signal.aborted) fail(readError(e))
    } finally {
      if (request.current === controller) {
        request.current = null
        setBusy(false)
      }
    }
  }
  return (
    <div className="sc-exit">
      <div className="sc-exit-actions">
        <div className="sc-receive">
          <span>Receive</span>
          <div className="seg" role="group" aria-label="Receive token">
            {labels.map((asset, i) => (
              <button
                key={asset}
                disabled={busy}
                aria-pressed={i === input}
                onClick={() => choose(i)}
              >
                <Coin i={i} />
                {asset}
              </button>
            ))}
          </div>
        </div>
        <Slippage {...{ slip, setSlip }} />
        <button
          className="primary sc-withdraw"
          disabled={!ready || busy || props.loadingWallet}
          onClick={withdraw}
        >
          {busy ? 'Checking strategy…' : preview ? 'Simulate withdrawal' : 'Withdraw all'}
          <MoveUpRight size={17} aria-hidden />
        </button>
      </div>
      {error ? (
        <p className="sc-notice" role="alert">
          {error} <button onClick={refresh}>Refresh</button>
        </p>
      ) : !ready && !props.loadingWallet && data.totals ? (
        <p className="sc-notice">
          {props.walletError
            ? 'Wallet unavailable.'
            : !wallet
              ? 'View the owner’s wallet to continue.'
              : data.rows.some(({ p }) => p && p.owner !== data.mint.owner)
                ? 'Ownership changed. Inspect individual ranges in Details.'
                : 'Only the strategy owner can withdraw.'}
          {!wallet && (
            <button onClick={props.walletError ? refresh : props.connect}>
              {props.walletError ? 'Refresh' : 'View wallet'}
            </button>
          )}
        </p>
      ) : null}
    </div>
  )
}

function Allocation({ data }: { data: Strategy }) {
  const { weights, band } = data.mint
  const peak = Math.max(...weights)
  const unit = 300 / weights.length
  let funded = 0
  return (
    <div className="sc-chart">
      <div>
        <span>Initial allocation</span>
        <b>{band ? '±' + band / 100 + '%' : 'Full range'}</b>
      </div>
      <svg
        viewBox="0 0 300 62"
        preserveAspectRatio="none"
        role="img"
        aria-label={'Original weights ' + weights.join(' to ')}
      >
        {[1, 21, 41, 61].map((y) => (
          <path key={y} d={'M0 ' + y + 'H300'} stroke="#31362d" strokeDasharray="3 4" />
        ))}
        {weights.map((weight, i) => {
          if (!weight) return null
          const { p } = data.rows[funded++]
          const active = data.totals && p && containsSpot(p, p.tick)
          const height = Math.max(2, (56 * weight) / peak)
          const x = i * unit + 2
          return (
            <g key={i}>
              <rect
                style={{ animationDelay: i * 28 + 'ms' }}
                x={x}
                y={61 - height}
                width={unit - 4}
                height={height}
                rx={3}
                fill={active ? 'var(--lime)' : data.open ? '#555f45' : '#a6c64b'}
              />
              {active && (
                <path
                  d={'M' + (x + ((unit - 4) * (p.tick - p.lo)) / (p.hi - p.lo)) + ' 0V62'}
                  stroke="#fff"
                  strokeWidth={2}
                />
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function StrategyDetails({
  data,
  props,
  onInspect,
  exitID,
}: Pick<CardProps, 'props' | 'onInspect' | 'exitID'> & { data: Strategy }) {
  const { mint, rows } = data
  const selected = exitID && rows.some((row) => row.id === exitID)
  return (
    <details className="sc-details" open={selected || undefined}>
      <summary>
        Details <ChevronDown size={15} aria-hidden />
      </summary>
      <div className="sc-origin">
        <span>
          {rows.length} {rows.length === 1 ? 'NFT' : 'NFTs'} · Minted by{' '}
          <b title={mint.owner}>{short(mint.owner)}</b>
        </span>
        <a
          target="_blank"
          rel="noreferrer"
          href={networks[props.network].home + ':strategy?id=' + mint.id}
        >
          Block {mint.height} <ArrowUpRight size={14} />
        </a>
      </div>
      <ul className="sc-nfts">
        {rows.map(({ id, p, lo, hi, status, budget }) => (
          <li key={id}>
            <div className="sc-row">
              <b>NFT #{id}</b>
              <span>
                Ticks {lo} → {hi}
              </span>
              <span>
                Initial {fmt(budget)} {labels[mint.input]}
              </span>
              {p ? (
                <>
                  <span>{containsSpot(p, p.tick) ? 'In range' : 'Out of range'}</span>
                  <button
                    className="outline"
                    aria-label={'Manage NFT #' + id}
                    onClick={() => onInspect(id)}
                  >
                    Manage
                  </button>
                </>
              ) : (
                <span>{status === 'closed' ? 'Closed' : 'Unavailable'}</span>
              )}
            </div>
            {p && (
              <>
                <div className="sc-position">
                  <span title={p.owner}>
                    {mint.owner === p.owner ? 'Owner ' : 'Transferred to '}
                    {short(p.owner)}
                  </span>
                  <span>
                    Principal {fmt(p.x)} wugnot · {fmt(p.y)} GNS
                  </span>
                  <span>
                    Fees {fmt(p.f0)} wugnot · {fmt(p.f1)} GNS
                  </span>
                </div>
                {!props.loadingWallet && !props.walletError && (
                  <VisitChanges viewer={props.wallet?.owner || ''} p={p} />
                )}
              </>
            )}
          </li>
        ))}
      </ul>
    </details>
  )
}

export function StrategyCard({ id, props, proof, copy, onInspect, exitID }: CardProps) {
  const { network, epoch, refresh } = props
  const { data, error } = useRead(
    (signal) => readStrategy(new Gno(network, signal), id),
    [network, epoch, id].join('/'),
  )
  if (!data)
    return (
      <article className="strategy-card sc-loading" role="status">
        {error ? (
          <>
            Strategy #{id} unavailable <button onClick={refresh}>Retry</button>
          </>
        ) : (
          <>Loading strategy #{id}…</>
        )}
      </article>
    )
  const { mint, totals, rows, open, unknown } = data
  const transferred = rows.some(({ p }) => p && p.owner !== mint.owner)
  const closed = !!totals && !open
  const state = !totals
    ? 'unavailable'
    : transferred
      ? 'transferred'
      : closed
        ? 'closed'
        : totals.active
          ? 'active'
          : 'outside'
  const payout = recordedPayout(network, data)
  // Studio draws weights on a 0–100 scale. Integer scaling keeps the original
  // proportions and exact apportionment while making tiny weights editable.
  const scale = Math.max(1, Math.floor(80 / Math.max(...mint.weights)))
  const spot = rows.find(({ p }) => p)?.p?.price
  const fees = totals && spot ? (Number(totals.f0) * spot + Number(totals.f1)) / 1e6 : 0
  const value = totals && spot ? (Number(totals.x) * spot + Number(totals.y)) / 1e6 + fees : 0
  const activeRanges = rows.filter(({ p }) => p && containsSpot(p, p.tick))
  const activeValue = activeRanges.reduce(
    (n, { p }) => (p ? n + (Number(p.x + p.f0) * p.price + Number(p.y + p.f1)) / 1e6 : n),
    0,
  )
  const deposit = (
    <>
      {fmt(mint.amount)} <small>{labels[mint.input]}</small>
    </>
  )
  return (
    <article className="strategy-card" aria-label={'Strategy #' + id}>
      <div className="sc-top">
        <Pair />
        <h2>Strategy #{id}</h2>
        <span className="sc-status" data-state={state}>
          {
            {
              unavailable: 'Unavailable',
              transferred: 'Ownership changed',
              closed: 'Closed',
              active: 'In range',
              outside: 'Out of range',
            }[state]
          }
        </span>
      </div>
      <div className="sc-summary">
        <div className="sc-metrics">
          <div className="sc-value">
            <span>
              {payout !== undefined
                ? 'Received'
                : closed
                  ? 'Initial deposit'
                  : transferred
                    ? 'All ranges incl. transfers'
                    : 'Value incl. fees'}
            </span>
            <strong>
              {payout !== undefined ? (
                <>
                  {fmt(payout)} <small>wugnot</small>
                </>
              ) : closed ? (
                deposit
              ) : totals ? (
                <>
                  ≈ {num(value, 6)} <small>GNS</small>
                </>
              ) : (
                '—'
              )}
            </strong>
          </div>
          {(!closed || payout !== undefined) && (
            <div>
              <span>Deposited</span>
              <strong>{deposit}</strong>
            </div>
          )}
          {payout !== undefined ? (
            <div>
              <span>Before network costs</span>
              <strong>
                {signedAmount(payout - mint.amount)} <small>wugnot</small>
              </strong>
            </div>
          ) : (
            !closed && (
              <div>
                <span>Unclaimed fees</span>
                <strong>
                  {totals ? (
                    <>
                      ≈ {num(fees, 6)} <small>GNS</small>
                    </>
                  ) : (
                    '—'
                  )}
                </strong>
              </div>
            )
          )}
        </div>
        <Allocation data={data} />
      </div>
      {totals && !closed && !transferred && (
        <div className="ownership-strip">
          <span>
            {!props.watch && props.wallet?.owner === mint.owner ? 'Your wallet' : 'Held by'}{' '}
            <b>{short(mint.owner)}</b>
          </span>
          <span>
            <b>
              {activeRanges.length} / {open}
            </b>{' '}
            in range {value > 0 ? '· ' + num((100 * activeValue) / value, 1) + '% of value' : ''}
          </span>
          <span>
            {fmt(totals.x + totals.f0)} wugnot · {fmt(totals.y + totals.f1)} GNS
          </span>
        </div>
      )}
      {!totals && (
        <p className="sc-notice" role="status">
          {unknown ? 'Some ranges could not be verified.' : 'Pool price changed during this check.'}
          <button onClick={refresh}>Refresh</button>
        </p>
      )}
      {!closed && <Withdrawal data={data} props={props} />}
      <div className="sc-footer">
        <div className="sc-links">
          {payout !== undefined && (
            <button onClick={proof}>
              <ShieldCheck size={16} />
              View proof
            </button>
          )}
          <button
            className="sc-reuse"
            onClick={() =>
              copy({
                network,
                amount: mint.amount,
                input: mint.input,
                weights: mint.weights.map((w) => w * scale),
                range: mint.band,
              })
            }
          >
            <Copy size={15} />
            Reuse strategy
          </button>
        </div>
        <StrategyDetails {...{ data, props, onInspect, exitID }} />
      </div>
    </article>
  )
}
