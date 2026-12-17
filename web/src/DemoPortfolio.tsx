import { AmountTick, RangeFlow } from './Motion'
import { useState } from 'react'
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  FlaskConical,
  Layers,
  RotateCcw,
} from 'lucide-react'
import { Coin, Pair } from './Assets'
import { Dialog } from './Dialog'
import './demo-portfolio.css'

// Hypothetical balances in hundredths of a GNS. The example price is fixed
// so that opening details and switching payout units never need a chain read.
const spot = 4
const samples = [
  {
    name: 'Curve',
    low: 3.6,
    high: 4.4,
    weights: [2, 5, 11, 19, 26, 19, 11, 5, 2],
    value: 128420,
    fees: 1263,
  },
  { name: 'Bid-Ask', low: 3.2, high: 4.8, weights: [32, 14, 8, 14, 32], value: 75680, fees: 548 },
  { name: 'Spot', low: 4.2, high: 4.8, weights: [15, 70, 15], value: 36250, fees: 119 },
] as const
type Sample = (typeof samples)[number]
type Token = 'GNS' | 'wugnot'
type Withdrawals = Partial<Record<Sample['name'], Token>>

// Preserve this sandbox across route changes only for the lifetime of this tab.
let saved: Withdrawals = {}

function amount(cents: number, token: Token = 'GNS') {
  const value = cents / (token === 'GNS' ? 100 : 100 * spot)
  return value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
}

function Allocation({ sample }: { sample: Sample }) {
  const { name, weights, low, high } = sample
  const left = Math.min(low, spot)
  const span = Math.max(high, spot) - left
  const peak = Math.max(...weights)
  return (
    <div
      className="demo-allocation"
      role="img"
      aria-label={`${name} allocation from ${low} to ${high} GNS per wugnot. Weights ${weights.join('%, ')}%. Sample price ${spot} GNS.`}
    >
      <div className="demo-bars">
        <div
          style={{
            left: (100 * (low - left)) / span + '%',
            width: (100 * (high - low)) / span + '%',
          }}
        >
          {weights.map((weight, i) => (
            <i
              key={i}
              style={{ height: (100 * weight) / peak + '%', animationDelay: i * 35 + 'ms' }}
            />
          ))}
        </div>
        <span style={{ left: (100 * (spot - left)) / span + '%' }} />
      </div>
      <div className="demo-band">
        {low.toFixed(2)} – {high.toFixed(2)} GNS
      </div>
    </div>
  )
}

function RangeAllocation({ sample, withdrawn }: { sample: Sample; withdrawn: boolean }) {
  const { name, weights, low, high } = sample
  const step = (high - low) / weights.length
  const maximum = Math.max(...weights)
  const status = withdrawn
    ? 'Withdrawn'
    : spot < low
      ? 'Below range'
      : spot >= high
        ? 'Above range'
        : 'In range'
  return (
    <div className="demo-breakdown">
      <div className="demo-breakdown-title">
        <h4>Allocation</h4>
        <span>
          <Layers size={16} aria-hidden />
          {weights.length} NFTs
        </span>
      </div>
      <div className="demo-sample-price">
        <b>{status}</b>
        <span>
          Sample price <strong>{spot.toFixed(2)} GNS</strong>
        </span>
      </div>
      <table aria-label={name + ' price range allocation'}>
        <thead>
          <tr>
            <th scope="col">Price (GNS)</th>
            <th scope="col">Weight</th>
          </tr>
        </thead>
        <tbody>
          {weights.map((weight, i) => {
            const lower = low + step * i
            const upper = low + step * (i + 1)
            const active = !withdrawn && lower <= spot && spot < upper
            const peak = weight === maximum
            return (
              <tr key={i} data-active={active} data-peak={peak}>
                <th scope="row" aria-current={active || undefined}>
                  {lower.toFixed(2)} – {upper.toFixed(2)}
                </th>
                <td>
                  <div className="demo-weight">
                    <span>
                      <i
                        style={{
                          width: (100 * weight) / maximum + '%',
                          animationDelay: i * 25 + 'ms',
                        }}
                      >
                        {peak && 'Peak'}
                      </i>
                    </span>
                    <strong>{weight}%</strong>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function WithdrawalPreview({
  sample,
  paid,
  confirm,
  close,
}: {
  sample: Sample
  paid?: Token
  confirm: (token: Token) => void
  close: () => void
}) {
  const [token, choose] = useState<Token>('GNS')
  const total = sample.value + sample.fees
  return (
    <Dialog title={paid ? 'Simulation complete' : 'Withdrawal preview'} onClose={close}>
      <div className="demo-preview">
        <p>
          {sample.name} · All {sample.weights.length} price ranges
        </p>
        {paid ? (
          <div role="status">
            <CheckCircle2 size={36} aria-hidden />
            <strong>
              {amount(total, paid)} {paid}
            </strong>
            <p>This withdrawal only changed the demo account. No funds moved.</p>
          </div>
        ) : (
          <>
            <dl>
              <div>
                <dt>Position value</dt>
                <dd>{amount(sample.value)} GNS</dd>
              </div>
              <div>
                <dt>Unclaimed fees</dt>
                <dd>{amount(sample.fees)} GNS</dd>
              </div>
            </dl>
            <div className="demo-payout">
              Receive
              <div className="seg" role="group" aria-label="Payout token">
                {(['wugnot', 'GNS'] as const).map((unit, i) => (
                  <button
                    key={unit}
                    type="button"
                    aria-pressed={token === unit}
                    onClick={() => choose(unit)}
                  >
                    <Coin i={i} /> {unit}
                  </button>
                ))}
              </div>
            </div>
            <div className="demo-merge" aria-hidden>
              <RangeFlow count={sample.weights.length} exit />
              <Coin i={token === 'wugnot' ? 0 : 1} />
            </div>
            <div className="demo-estimate" aria-live="polite">
              Simulated payout
              <strong>
                <AmountTick value={amount(total, token)}/> {token}
              </strong>
            </div>
            <p>
              Sample price of {spot} GNS per wugnot, before swap costs and gas. This simulation only
              changes your demo account.
            </p>
          </>
        )}
        <button type="button" className="primary" onClick={paid ? close : () => confirm(token)}>
          {paid ? 'Done' : 'Confirm simulation'}
        </button>
        {!paid && (
          <button type="button" className="demo-cancel" onClick={close}>
            Cancel
          </button>
        )}
      </div>
    </Dialog>
  )
}

export function DemoPortfolio() {
  const [withdrawn, update] = useState(() => saved)
  const [preview, show] = useState<Sample>()
  const open = samples.filter((s) => !withdrawn[s.name])
  const value = open.reduce((sum, s) => sum + s.value, 0)
  const fees = open.reduce((sum, s) => sum + s.fees, 0)
  const paid = samples.reduce((sum, s) => sum + (withdrawn[s.name] ? s.value + s.fees : 0), 0)
  const save = (next: Withdrawals) => {
    saved = next
    update(next)
  }
  return (
    <section className="demo-portfolio" aria-label="Demo account">
      <div className="demo-overview">
        <div className="demo-identity">
          <FlaskConical aria-hidden size={20} />
          <h2>Demo account</h2>
          <span>Sample data</span>
          {paid > 0 && (
            <button type="button" onClick={() => save({})}>
              <RotateCcw aria-hidden size={15} />
              Reset demo
            </button>
          )}
        </div>
        <dl className="demo-totals">
          <div>
            <dt>Open value</dt>
            <dd>
              {amount(value)} <span>GNS</span>
            </dd>
          </div>
          <div>
            <dt>Unclaimed fees</dt>
            <dd>
              {amount(fees)} <span>GNS</span>
            </dd>
          </div>
          <div>
            <dt>Withdrawn value</dt>
            <dd>
              {amount(paid)} <span>GNS</span>
            </dd>
          </div>
        </dl>
      </div>
      <div className="demo-pool">
        <Pair />
        <span>Sample price · {spot.toFixed(2)} GNS per wugnot</span>
      </div>
      <div className="demo-strategies">
        {samples.map((s) => {
          const payout = withdrawn[s.name]
          const outside = spot < s.low || spot >= s.high
          return (
            <article
              key={s.name}
              className="demo-strategy"
              data-withdrawn={!!payout}
              data-outside={outside}
              aria-label={s.name + ' strategy'}
            >
              <div className="demo-name">
                <h3>{s.name}</h3>
                <span className="demo-status">
                  {payout ? 'Withdrawn' : outside ? 'Out of range' : 'Active'}
                </span>
              </div>
              <div className="demo-count">{s.weights.length} price ranges</div>
              <Allocation sample={s} />
              <dl className="demo-values">
                {payout ? (
                  <div>
                    <dt>Simulated payout</dt>
                    <dd>
                      {amount(s.value + s.fees, payout)} {payout}
                    </dd>
                  </div>
                ) : (
                  <>
                    <div>
                      <dt>Value</dt>
                      <dd>
                        {amount(s.value)} <span>GNS</span>
                      </dd>
                    </div>
                    <div>
                      <dt>Fees</dt>
                      <dd>
                        {amount(s.fees)} <span>GNS</span>
                      </dd>
                    </div>
                  </>
                )}
              </dl>
              <button
                type="button"
                className="demo-withdraw"
                aria-haspopup="dialog"
                onClick={() => show(s)}
              >
                {payout ? 'View simulation' : 'Simulate withdrawal'}{' '}
                <ArrowUpRight size={17} aria-hidden />
              </button>
              <details>
                <summary aria-label="Strategy details">
                  <span>
                    <span>Strategy </span>details
                  </span>
                  <ChevronDown size={16} aria-hidden />
                </summary>
                <RangeAllocation sample={s} withdrawn={!!payout} />
              </details>
            </article>
          )
        })}
      </div>
      {preview && (
        <WithdrawalPreview
          sample={preview}
          paid={withdrawn[preview.name]}
          confirm={(token) => save({ ...withdrawn, [preview.name]: token })}
          close={() => show(undefined)}
        />
      )}
    </section>
  )
}
