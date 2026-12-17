import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  ArrowRightLeft,
  Check,
  CircleCheck,
  Code2,
  RotateCcw,
} from 'lucide-react'
import { Coin } from './Assets'
import { compareStrategy, tokenAmount } from './accuracy'
import { networks } from './sdk'
import { strategyReceipts, type Status } from './receipts'

function Branch({ exit = false }: { exit?: boolean }) {
  return (
    <svg
      aria-hidden
      className={exit ? 'fork exit' : 'fork'}
      viewBox="0 0 100 150"
      preserveAspectRatio="none"
    >
      {[25, 75, 125].map((y) => {
        const path = exit
          ? 'M0 ' + y + ' C50 ' + y + ' 50 75 100 75'
          : 'M0 75 C50 75 50 ' + y + ' 100 ' + y
        return (
          <g key={y}>
            <path d={path} vectorEffect="non-scaling-stroke" />
            <path d={path} vectorEffect="non-scaling-stroke" pathLength="1" className="signal" />
          </g>
        )
      })}
    </svg>
  )
}

const comparison = compareStrategy()
type Amount = NonNullable<typeof comparison>[number]

// Matching amounts are shown once. A discrepancy always exposes both values,
// even for refunds or remainders that are normally zero.
function Result({ item }: { item: Amount }) {
  const { label, token, quote, executed, difference } = item
  return (
    <div className="fill-amount" data-same={difference === 0n}>
      <dt>{label}</dt>
      <dd>
        <Coin i={token === 'GNS' ? 1 : 0} />
        <strong>{executed === 0n ? '0' : tokenAmount(executed)}</strong>
        <span>{token}</span>
      </dd>
      {difference !== 0n && (
        <dd className="fill-variance">
          <span>
            Quoted {tokenAmount(quote)} {token}
          </span>
          <b>
            Difference {executed > quote ? '+' : '−'}
            {tokenAmount(difference)} {token}
          </b>
        </dd>
      )}
    </div>
  )
}

export function QuoteComparison({
  mismatch,
  rows = comparison,
}: {
  mismatch: boolean
  rows?: typeof comparison
}) {
  const exact = rows?.filter(({ difference }) => difference === 0n).length ?? 0
  const valid = !mismatch && rows?.length === 6
  return (
    <section className="strategy-accuracy" aria-labelledby="strategy-accuracy-title">
      <div className="row wrap">
        <h3 id="strategy-accuracy-title">Quote vs. execution</h3>
        {valid && (
          <span className="accuracy-score" data-exact={exact === rows.length}>
            {exact === rows.length && <CircleCheck size={18} aria-hidden />}
            {exact} of {rows.length} amounts matched
          </span>
        )}
      </div>
      {!valid ? (
        <p className="bad">
          {mismatch
            ? 'The mainnet check found a receipt mismatch. Comparison unavailable.'
            : 'The recorded quotes could not be paired with these receipts.'}
        </p>
      ) : (
        <>
          <dl className="fill-values">
            <Result item={rows[0]} />
            <Result item={rows[1]} />
            <Result item={rows[4]} />
          </dl>
          <dl className="fill-balances">
            <Result item={rows[2]} />
            <Result item={rows[3]} />
            <Result item={rows[5]} />
          </dl>
          <p className="fill-source">
            Recorded receipts compared with pre-sign quotes. Network costs excluded.
          </p>
        </>
      )}
    </section>
  )
}

export function StrategyJourney({ checks, copy }: { checks: Status[]; copy: () => void }) {
  const [play, replay] = useState(0)
  const [entry, exit] = strategyReceipts
  const realm = networks.Mainnet.home
  return (
    <section className="card strategy-journey" aria-label="Mainnet strategy 1">
      <div className="row wrap route-title">
        <div>
          <div className="route-eyebrow">
            Funnel v11 <span>·</span> Mainnet <span>·</span> Closed
          </div>
          <h2>
            Strategy #1 <span>One deposit, three ranges, one exit.</span>
          </h2>
        </div>
        <div className="row route-tools">
          <button
            className="icon"
            title="Replay flow"
            aria-label="Replay flow"
            onClick={() => replay((n) => n + 1)}
          >
            <RotateCcw size={16} />
          </button>
          <button className="copy-plan" onClick={copy}>
            Copy to Studio <ArrowRight size={16} />
          </button>
        </div>
      </div>
      <div className="flow-canvas" key={play}>
        <div className="route-end start">
          <small>Deposit</small>
          <strong>0.1</strong>
          <span>
            <Coin i={0} />
            wugnot
          </span>
        </div>
        <div className="flow-middle">
          <div className="flow-stem" />
          <div className="flow-swap">
            <ArrowRightLeft size={20} />
            <span>1 swap</span>
          </div>
          <Branch />
          <div className="flow-nfts">
            {entry.ids.map((id, i) => (
              <div key={id}>
                <span>#{id}</span>
                <i>
                  <b style={{ width: i === 1 ? '100%' : '25%' }} />
                </i>
                <span>{i === 1 ? 4 : 1}×</span>
              </div>
            ))}
          </div>
          <Branch exit />
          <div className="flow-point" />
          <div className="flow-stem" />
        </div>
        <div className="route-end finish">
          <small>Exit payout</small>
          <strong>0.099517</strong>
          <span>
            <Coin i={0} />
            wugnot
          </span>
        </div>
      </div>
      <div className="route-caption">
        <span>Relative weights 1 ∶ 4 ∶ 1 · ±10% range</span>
        <span>−0.000483 wugnot before network costs</span>
      </div>
      <div className="strategy-txs">
        {[entry, exit].map((tx, i) => (
          <div key={tx.hash}>
            <div className="row wrap">
              <strong>{tx.action}</strong>
              <span data-check={checks[i]}>
                {checks[i] === 'Matched' && <Check size={17} strokeWidth={2.7} aria-hidden />}
                {checks[i]}
              </span>
            </div>
            <p>
              {i ? '3 NFT approvals + group exit' : 'Token approval + entry'} · 1 signed transaction
            </p>
            <div className="row wrap">
              <a
                href={networks.Mainnet.rpc + '/tx?hash=0x' + tx.hash}
                aria-label={'Raw mainnet receipt at block ' + tx.height}
                target="_blank"
                rel="noreferrer"
              >
                #{tx.height} <ArrowUpRight size={15} />
              </a>
              <small>
                {tx.gas.toLocaleString('en-US')} gas · {tx.fee_ugnot / 1e6} GNOT fee
              </small>
            </div>
          </div>
        ))}
      </div>
      <div className="record-costs">
        <div>
          <span>Fees paid</span>
          <b>{(entry.fee_ugnot + exit.fee_ugnot) / 1e6} GNOT</b>
        </div>
        <div>
          <span>Storage locked</span>
          <b>{(entry.locked_ugnot + exit.locked_ugnot) / 1e6} GNOT</b>
        </div>
        <div>
          <span>Released</span>
          <b>{exit.refunded_ugnot / 1e6} GNOT</b>
        </div>
        <div>
          <span>Net storage deposit</span>
          <b>{(entry.locked_ugnot + exit.locked_ugnot - exit.refunded_ugnot) / 1e6} GNOT</b>
        </div>
      </div>
      <QuoteComparison mismatch={checks.includes('Mismatch')} />
      <div className="row wrap route-notes">
        <span>Team wallet · All three positions closed</span>
        <div className="row">
          <a href={realm + ':strategy?id=1'} target="_blank" rel="noreferrer">
            Strategy #1 <ArrowUpRight size={15} />
          </a>
          <a href={realm + '$source'} target="_blank" rel="noreferrer">
            <Code2 size={16} /> Source
          </a>
        </div>
      </div>
    </section>
  )
}
