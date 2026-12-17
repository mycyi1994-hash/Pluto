import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  ArrowRightLeft,
  ChevronDown,
  Code2,
  Download,
  RotateCcw,
} from 'lucide-react'
import { Coin } from './Assets'
import { compareStrategy, quoteSource, tokenAmount } from './accuracy'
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
const payout = comparison?.find(({ label }) => label === 'Exit payout')
const exactCount = comparison?.filter(({ difference }) => difference === 0n).length

function QuoteComparison({ mismatch }: { mismatch: boolean }) {
  return (
    <section className="strategy-accuracy" aria-labelledby="strategy-accuracy-title">
      <div className="row wrap">
        <h3 id="strategy-accuracy-title">Quote vs. execution</h3>
        <a href={quoteSource} download="mainnet-v11-previews.json">
          Quote data (JSON) <Download size={15} aria-hidden />
        </a>
      </div>
      {mismatch || !comparison || !payout ? (
        <p className="bad">
          {mismatch
            ? 'The mainnet check found a receipt mismatch. Comparison unavailable.'
            : 'The recorded quotes could not be paired with these receipts.'}
        </p>
      ) : (
        <>
          <div className="accuracy-result">
            <div className="accuracy-score" data-exact={exactCount === comparison.length}>
              <strong>
                {exactCount} of {comparison.length}
              </strong>
              <span>amounts matched exactly</span>
            </div>
            <div>
              <span>Exit quote</span>
              <strong>
                {tokenAmount(payout.quote)} <small>{payout.token}</small>
              </strong>
            </div>
            <span className="accuracy-sign" aria-hidden>
              {payout.difference === 0n ? '=' : '≠'}
            </span>
            <div>
              <span>Exit payout</span>
              <strong>
                {tokenAmount(payout.executed)} <small>{payout.token}</small>
              </strong>
            </div>
          </div>
          <details>
            <summary>
              Amount breakdown <ChevronDown size={16} aria-hidden />
            </summary>
            <p>We compared off-chain quotes from just before signing with the recorded receipts.</p>
            <table aria-labelledby="strategy-accuracy-title">
              <thead>
                <tr>
                  <th scope="col">Amount</th>
                  <th scope="col">Quote</th>
                  <th scope="col">Executed</th>
                  <th scope="col">Absolute difference</th>
                </tr>
              </thead>
              <tbody>
                {comparison.map(({ label, token, quote, executed, difference }) => (
                  <tr key={label + token}>
                    <th scope="row">
                      {label} <span>{token}</span>
                    </th>
                    <td>{tokenAmount(quote)}</td>
                    <td>{tokenAmount(executed)}</td>
                    <td data-different={difference !== 0n}>{tokenAmount(difference)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              Differences exclude network costs. They don’t measure profit or predict future fills.
            </p>
          </details>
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
              <span data-check={checks[i]}>{checks[i]}</span>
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
      <QuoteComparison mismatch={checks.includes('Mismatch')} />
      <div className="row wrap route-notes">
        <span>
          Team wallet · No tokens refunded on entry · All three NFTs had zero liquidity after exit.
        </span>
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
