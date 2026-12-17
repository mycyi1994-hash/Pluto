import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  Clock3,
  Layers3,
  LoaderCircle,
} from 'lucide-react'
import { Coin, num, short } from './Assets'
import { Metric } from './Studio'
import { labels, networks, tokens, type Network } from './sdk'
import { fmt } from './math'
import { resultIDs, type simulate } from './simulate'
import type { Review } from './main'
import type { preflight } from './preflight'
import type { reconcile } from './review'
import './review-plan.css'

type Simulation = Awaited<ReturnType<typeof simulate>>
type PlanProps = {
  r: Review
  n: Network
  native?: bigint
  costs: ReturnType<typeof preflight>
  simulation?: Simulation
  simulationError?: string
  refund?: ReturnType<typeof reconcile>
  verified: boolean
  enough: boolean
  required: bigint | null
  remaining: number
}

function DepositFlow({ quote: q }: { quote: NonNullable<Review['quote']> }) {
  const weights = q.s.weights
  const amount = fmt(q.s.amount)
  return (
    <div className="review-flow">
      <div>
        <span>
          <Coin i={q.s.input} />
          {labels[q.s.input]}
        </span>
        <strong className={amount.length > 7 ? 'long-amount' : ''}>{amount}</strong>
      </div>
      <ArrowRight aria-hidden />
      <div>
        <span className="review-bars" aria-hidden>
          {weights.map((weight, i) => (
            <i
              key={i}
              style={{
                height: (weight / Math.max(...weights)) * 100 + '%',
                animationDelay: i * 30 + 'ms',
              }}
            />
          ))}
        </span>
        <strong>
          {q.rows.length} <span>{q.rows.length === 1 ? 'new NFT' : 'new NFTs'}</span>
        </strong>
      </div>
    </div>
  )
}

function PositionFlow({ r, simulation }: { r: Review; simulation?: Simulation }) {
  const exits = r.calls.filter(({ value }) => ['ZapOut', 'ZapOutMany'].includes(value.func))
  if (!exits.length) return <p className="review-position">{r.detail}</p>
  const ids = exits.flatMap(({ value }) => value.args[0].split(','))
  const token = tokens.indexOf(exits[0].value.args[1])
  // execution() already validates each exit's (payout, remainder) pair.
  // Only add payouts of like denomination, including a single group exit.
  const pairs = [...(simulation?.output ?? '').matchAll(/\((\d+) int64\)\s+\((\d+) int64\)/g)]
  const known =
    token >= 0 &&
    pairs.length === exits.length &&
    exits.every(({ value }) => value.args[1] === tokens[token])
  const payout = known ? fmt(pairs.reduce((sum, pair) => sum + BigInt(pair[1]), 0n)) : '—'
  const remainder = known ? pairs.reduce((sum, pair) => sum + BigInt(pair[2]), 0n) : 0n
  return (
    <>
      <div className="review-flow">
        <div>
          <span>
            <Layers3 size={19} aria-hidden />
            Exit
          </span>
          <strong>
            {ids.length} <span>{ids.length === 1 ? 'NFT' : 'NFTs'}</span>
          </strong>
        </div>
        <ArrowRight aria-hidden />
        <div>
          <span>
            <Coin i={token} />
            {labels[token]}
          </span>
          <strong className={payout.length > 7 ? 'long-amount' : ''}>{payout}</strong>
        </div>
      </div>
      {remainder > 0n && (
        <p>
          Also returned · {fmt(remainder)} {labels[1 - token]}
        </p>
      )}
      <p className="review-position">{r.detail}</p>
    </>
  )
}

export function ReviewPlan({
  r,
  n,
  native,
  costs,
  simulation,
  simulationError,
  refund,
  verified,
  enough,
  required,
  remaining,
}: PlanProps) {
  const q = r.quote
  const ids = simulation && verified ? resultIDs(simulation.output) : []
  const actor = r.calls[0].value.caller
  const slip = q?.s.slip ?? Number(r.calls.at(-1)?.value.args.at(-2))
  const impact = q && (q.impact < 0.001 && q.swap > 0n ? '<0.001%' : num(q.impact, 3) + '%')
  const message =
    simulation && !verified
      ? 'Mint count or token totals do not match this plan. Close and refresh.'
      : simulation && !enough
        ? required === null || native === undefined
          ? 'Native balance or fee unavailable. Refresh before signing.'
          : fmt(required) +
            ' GNOT needed for the wrap and reference fee. Balance ' +
            fmt(native) +
            ' GNOT.'
        : simulationError
  const shortfall =
    costs.feeShort && native !== undefined && costs.budget !== null ? costs.budget - native : 0n
  return (
    <>
      <div className="review-context row wrap">
        <span>
          {n} · {q?.direct ? 'GnoSwap direct' : 'Funnel ' + networks[n].version}
        </span>
        <span className={remaining <= 15 ? 'bad' : ''}>
          <Clock3 size={14} aria-hidden />
          {remaining > 0 ? remaining + 's left' : 'Expired'}
        </span>
      </div>
      {q ? <DepositFlow quote={q} /> : <PositionFlow r={r} simulation={simulation} />}
      <dl className="review-stats">
        {q && (
          <div>
            <dt>Price impact</dt>
            <dd className={q.impact > 1 ? 'bad' : ''}>{impact}</dd>
          </div>
        )}
        <div>
          <dt>Slippage</dt>
          <dd>{slip / 100}%</dd>
        </div>
        <div>
          <dt>Fee budget</dt>
          <dd>{fmt(costs.fee)} GNOT</dd>
        </div>
      </dl>
      {message ? (
        <div role="alert" className="review-state blocked">
          <AlertCircle size={18} aria-hidden />
          {shortfall > 0n ? (
            <div>
              <strong>{fmt(shortfall)} GNOT short for simulation</strong>
              <span>
                {fmt(native!)} of {fmt(costs.budget!)} GNOT available
              </span>
            </div>
          ) : (
            <span>{message}</span>
          )}
        </div>
      ) : (
        <div role="status" className={'review-state' + (verified ? ' passed' : '')}>
          {verified ? <Check size={18} aria-hidden /> : <LoaderCircle size={18} aria-hidden />}
          {verified ? 'Simulation passed' : 'Simulating on ' + n + '…'}
        </div>
      )}
      {costs.storageRisk && !message && (
        <p className="bad">
          Storage may exceed this balance. Strategy #1 locked {fmt(costs.reference!)} GNOT.
        </p>
      )}
      {q && q.impact > 1 && (
        <p className="bad" role="alert">
          High price impact. Review the swap before continuing.
        </p>
      )}
      <div className="review-folds">
        <details>
          <summary>
            Transaction details <ChevronDown size={16} aria-hidden />
          </summary>
          <Metric name="From">{short(actor)}</Metric>
          <Metric name="Network">{n}</Metric>
          <Metric name="Batch">
            {r.calls.length} {r.calls.length === 1 ? 'message' : 'messages'} · 1 transaction
          </Metric>
          <Metric name="GNOT balance">
            {native === undefined ? 'Unavailable' : fmt(native) + ' GNOT'}
          </Metric>
          <Metric name="Simulation fee budget">{fmt(costs.fee)} GNOT</Metric>
          {simulation && (
            <>
              <Metric name="Gas used">{num(simulation.gas)} gas</Metric>
              <Metric name="At reference rate">≈ {num(simulation.gas / 1e9, 4)} GNOT</Metric>
            </>
          )}
          <p>
            The simulation checks a fee budget without charging it.{' '}
            {costs.reference !== undefined
              ? 'Strategy #1 also locked ' +
                fmt(costs.reference) +
                ' GNOT for storage. Actual deposits vary.'
              : 'Storage deposits depend on chain state.'}
          </p>
          {q && (
            <>
              <Metric name="Swap input">
                {fmt(q.swap)} {labels[q.s.input]}
              </Metric>
              <Metric name="Estimated output">
                {fmt(q.received)} {labels[1 - q.s.input]}
              </Metric>
              <Metric name={q.direct ? 'Minimum swap output' : 'Est. minimum at quoted tick'}>
                {fmt(q.minimum)} {labels[1 - q.s.input]}
              </Metric>
              {refund && (
                <Metric name="Simulated unused · wugnot / GNS">
                  {fmt(refund.refundX)} / {fmt(refund.refundY)}
                </Metric>
              )}
              <details>
                <summary>
                  Mint budgets &amp; estimated liquidity <ChevronDown size={16} aria-hidden />
                </summary>
                {q.rows.map((b, i) => (
                  <p key={i}>
                    {b.lo} → {b.hi} · {fmt(b.x)} wugnot + {fmt(b.y)} GNS · L ≈{' '}
                    {num(q.report[i].liq)}
                  </p>
                ))}
              </details>
            </>
          )}
          {simulation?.single?.strategy && (
            <Metric name="Simulated strategy">#{simulation.single.strategy}</Metric>
          )}
          {ids.length > 0 && (
            <Metric name="Projected NFT IDs">{ids.map((id) => '#' + id).join(' · ')}</Metric>
          )}
          {simulation && (
            <details>
              <summary>
                Simulated execution <ChevronDown size={16} aria-hidden />
              </summary>
              <pre>{simulation.output.trim().replace(/\n{2,}/g, '\n')}</pre>
            </details>
          )}
        </details>
        <details>
          <summary>
            {r.calls.length === 1 ? 'Review call' : 'Review all ' + r.calls.length + ' calls'}{' '}
            <ChevronDown size={16} aria-hidden />
          </summary>
          <Metric name="From">{actor}</Metric>
          {r.calls.map(({ value: v }, i) => (
            <div key={i} className="call">
              <b>
                {i + 1}. {v.func} {v.send}
              </b>
              <p>{v.pkg_path}</p>
              <code>{v.args.join(' · ')}</code>
            </div>
          ))}
        </details>
      </div>
    </>
  )
}
