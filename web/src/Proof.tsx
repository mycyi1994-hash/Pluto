import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, CircleCheck, ShieldCheck } from 'lucide-react'
import { networks } from './sdk'
import { hashHex } from './simulate'
import './proof.css'

import { source, records, verify, type Status } from './receipts'
export { records, verify }
const maxGas = Math.max(...records.map((tx) => tx.gas))
const amount = (raw: number) => (raw / 1e6).toFixed(6)
export function Proof() {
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
    <div className="proof">
      <div className="heading row wrap">
        <div>
          <h1>
            Mainnet receipts<span>.</span>
          </h1>
          <p>Funnel v9 · wugnot / GNS · 0.30% · gnoland-1</p>
        </div>
        <button className="primary" disabled={checking} onClick={run}>
          <ShieldCheck size={19} aria-hidden />
          {checking ? 'Verifying…' : 'Verify receipts'}
        </button>
      </div>
      <div className="proofExits">
        {records.map(
          ({ position, paid, quote }, index) =>
            paid !== undefined &&
            quote !== undefined && (
              <section className="card" key={position}>
                <div className="row">
                  <h2>Exit {position}</h2>
                  <small data-check={checks[index]}>{checks[index]} · wugnot</small>
                </div>
                <dl>
                  <div>
                    <dt>Quote</dt>
                    <dd>{amount(quote)}</dd>
                  </div>
                  <div>
                    <dt>Payout</dt>
                    <dd>{amount(paid)}</dd>
                  </div>
                  <div>
                    <dt>Difference</dt>
                    <dd>
                      {paid >= quote ? '+' : ''}
                      {amount(paid - quote)}
                    </dd>
                  </div>
                </dl>
              </section>
            ),
        )}
      </div>
      <section className="card proofHistory">
        <div className="row wrap">
          <h2>Transactions</h2>
          <span role="status" data-check={matched === records.length ? 'Matched' : undefined}>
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
                      ? ' · Retry unavailable receipts'
                      : '')}
          </span>
        </div>
        <ol>
          {records.map((tx, i) => (
            <li key={tx.hash}>
              <strong>{tx.action}</strong>
              <span>{tx.position}</span>
              <div className="proofGas">
                <div aria-hidden>
                  <i style={{ width: (tx.gas / maxGas) * 100 + '%' }} />
                </div>
                {tx.gas.toLocaleString('en-US')} gas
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
                <ArrowUpRight size={15} aria-hidden />
              </a>
            </li>
          ))}
        </ol>
        <div className="row wrap">
          <small>RPC checks the hash, block, output and gas. Quotes are historical estimates.</small>
          <a href={source} target="_blank" rel="noreferrer">
            Quote source <ArrowUpRight size={14} aria-hidden />
          </a>
        </div>
      </section>
    </div>
  )
}
