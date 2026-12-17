import { useEffect, useRef, useState } from 'react'
import {
  ExternalLink,
  CircleCheck,
  ShieldCheck,
  Plus,
  MoveDownLeft,
  MoveUpRight,
  RefreshCw,
} from 'lucide-react'
import { networks } from './sdk'
import { hashHex } from './simulate'
import './proof.css'

import { StrategyJourney } from './StrategyJourney'
import {
  source,
  allReceipts as records,
  records as legacy,
  strategyReceipts,
  verify,
  type Status,
} from './receipts'
export { records, verify }
const journeys = [
  { title: 'Deposit & exit', first: 0, last: 1 },
  { title: 'Add funds & rebalance', first: 2, last: 5 },
]
const icons = [MoveDownLeft, MoveUpRight, MoveDownLeft, Plus, RefreshCw, MoveUpRight]
function Trace({ cross }: { cross: boolean }) {
  return (
    <svg className="receipt-trace" viewBox="0 0 220 150" fill="none" aria-hidden>
      {Array.from({ length: 23 }, (_, i) => (
        <path
          key={i}
          d={
            cross
              ? `M${i * 4} 155 C 104 ${135 - i * 6}, 131 ${i * 6}, 228 ${10 + i * 4}`
              : `M${i * 4} 155 C 158 139, 116 ${31 + i * 4}, 228 ${10 + i * 3}`
          }
          stroke="currentColor"
          strokeWidth=".85"
        />
      ))}
    </svg>
  )
}
const amount = (raw: number) => (raw / 1e6).toFixed(6)
export function Proof({ copy = () => {} }: { copy?: () => void } = {}) {
  const [checks, setChecks] = useState<Status[]>(() => records.map(() => 'Recorded'))
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  const checking = checks.includes('Checking')
  const matched = checks.filter((result) => result === 'Matched').length
  async function run() {
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    setChecks(records.map(() => 'Checking'))
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(16000)])
    await Promise.all(
      records.map(async (tx, index) => {
        const result = await verify(tx, signal)
        if (!controller.signal.aborted)
          setChecks((previous) => previous.map((item, i) => (i === index ? result : item)))
      }),
    )
  }
  return (
    <div className="proof proofHistory">
      <div className="heading row wrap">
        <div>
          <h1>
            Mainnet receipts<span>.</span>
          </h1>
          <p>{records.length} transactions · gnoland-1 · wugnot / GNS</p>
          <p className="proof-method">Verify the hash, block, outputs and gas using mainnet RPC.</p>
        </div>
        <button className="primary" disabled={checking} onClick={run}>
          <ShieldCheck size={19} aria-hidden />
          {checking ? 'Verifying…' : 'Verify receipts'}
        </button>
      </div>
      <div className="row wrap receipt-meta">
        <span>2 on v11 · 6 on v9</span>
        <span role="status" className={matched === records.length ? 'good' : ''}>
          {checks.includes('Recorded')
            ? 'Recorded values'
            : matched +
              ' of ' +
              records.length +
              ' matched' +
              (checking
                ? ' · Checking…'
                : checks.includes('Mismatch')
                  ? ' · Mismatch detected'
                  : checks.includes('Unavailable')
                    ? ' · RPC unavailable'
                    : '')}
        </span>
      </div>
      <StrategyJourney checks={checks.slice(0, strategyReceipts.length)} copy={copy} />
      <h2 className="legacy-title">
        Funnel v9 <span>Historical transactions</span>
      </h2>
      {journeys.map(({ title, first: start, last: end }) => {
        const first = start + strategyReceipts.length,
          last = end + strategyReceipts.length
        const exit = legacy[end]
        const quote = exit.quote!,
          paid = exit.paid!
        return (
          <section key={title} className="card journey">
            <div className="journey-outcome">
              <Trace cross={start !== 0} />
              <h2>{title}</h2>
              <div className="payout-label">Exit payout · {exit.position}</div>
              <strong>
                {amount(paid)} <small>wugnot</small>
              </strong>
              <div className="quote-detail">
                <span>Recorded quote {amount(quote)}</span>
                <b>
                  {paid >= quote ? '+' : ''}
                  {amount(paid - quote)}
                </b>
              </div>
              <small className="quote-caption">Difference from quote · before gas</small>
            </div>
            <ol aria-label={title}>
              {records.slice(first, last + 1).map((tx, j) => {
                const i = first + j
                const Icon = icons[start + j]
                return (
                  <li key={tx.hash}>
                    <span className="proof-icon">
                      <Icon size={16} />
                    </span>
                    <div>
                      <strong>
                        {tx.action === 'Add to' ? 'Add funds' : tx.action} <span>{tx.position}</span>
                      </strong>
                      <small>{tx.gas.toLocaleString('en-US')} gas</small>
                    </div>
                    <span data-check={checks[i]}>
                      {checks[i] === 'Matched' && <CircleCheck size={15} aria-hidden />}
                      {checks[i]}
                    </span>
                    <a
                      href={networks.Mainnet.rpc + '/tx?hash=0x' + hashHex(tx.hash)}
                      target="_blank"
                      rel="noreferrer"
                      title={tx.hash}
                      aria-label={'Raw mainnet receipt at block ' + tx.height}
                    >
                      #{tx.height}
                      <ExternalLink size={14} aria-hidden />
                    </a>
                  </li>
                )
              })}
            </ol>
          </section>
        )
      })}
      <div className="row wrap proof-source">
        <small>
          Exit payouts are on-chain. The original estimates were recorded off-chain. Differences do not
          measure profit.
        </small>
        <a href={source} target="_blank" rel="noreferrer">
          Quote source <ExternalLink size={14} aria-hidden />
        </a>
      </div>
    </div>
  )
}
