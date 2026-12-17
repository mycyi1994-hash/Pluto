import { useRankMotion } from './Motion'
import { useState } from 'react'
import { compareStrategies, rankStrategies, type Criterion, type Comparison } from './compareData'
import { PriceMove, valueText, percent, type MoveProps } from './Scenario'
import { poolPrice } from './sdk'
import './compare.css'

const criteria = { value: 'LP value', il: 'Loss vs hold', activePct: 'In range' }
function difference(delta: number, key: Criterion) {
  if (!delta) return 'Tie'
  const sign = delta > 0 ? '+' : '−'
  return sign + valueText(Math.abs(delta)) + (key === 'value' ? ' GNS' : ' pp')
}
export function Compare({ setMove, ...settings }: Comparison & MoveProps) {
  const { tbody, capture } = useRankMotion()
  const [key, sort] = useState<Criterion>('value')
  const { move } = settings
  const result = compareStrategies(settings)
  if (result.error !== null) return <p>{result.error}</p>
  const { own, competitors, maxGap } = rankStrategies(result.rows, key)
  const best = competitors[0]
  const tied = competitors.some((r) => r.rank === own.rank)
  const verdict = !best
    ? 'No alternatives for this range'
    : !maxGap
      ? key === 'activePct' && own.activePct === 0
        ? 'All strategies are out of range'
        : 'All strategies tie'
      : (tied ? 'Your allocation ties for #' : 'Your allocation ranks #') +
        own.rank +
        ' of ' +
        result.rows.length
  const caption = !best
    ? 'Try a ±10% range with a larger budget.'
    : !maxGap
      ? 'Change the price or comparison metric.'
      : best.delta === 0
        ? 'Same result as ' + best.name + '.'
        : valueText(Math.abs(best.delta)) +
          (key === 'value' ? ' GNS' : ' pp') +
          (best.delta > 0 ? ' behind ' : ' ahead of ') +
          best.name
  return (
    <div className="allocation-compare">
      <PriceMove
        p={poolPrice(settings.m)}
        {...{ move, setMove }}
        onPreset={(v) => {
          if (v !== move) {
            capture()
            setMove(v)
          }
        }}
        compare
      />
      <div className="compare-heading row wrap">
        <div aria-live="polite">
          <h2>{verdict}</h2>
          <p>{caption}</p>
        </div>
        <div className="seg" role="group" aria-label="Rank strategies by">
          {(Object.keys(criteria) as Criterion[]).map((k) => (
            <button
              key={k}
              aria-pressed={key === k}
              onClick={() => {
                if (k !== key) {
                  capture()
                  sort(k)
                }
              }}
            >
              {criteria[k]}
            </button>
          ))}
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col">Strategy</th>
            <th scope="col">LP value · GNS</th>
            <th scope="col">Loss vs hold</th>
            <th scope="col">In range</th>
            <th scope="col">{criteria[key]} vs yours</th>
          </tr>
        </thead>
        <tbody ref={tbody}>
          {[own, ...competitors].map(({ name, shape, value, il, activePct, rank, delta }, i) => (
            <tr key={name}>
              <th scope="row">
                <span className="compare-rank">#{rank}</span>
                <span
                  className="compare-shape"
                  role="img"
                  aria-label={
                    shape.length === 1
                      ? 'Single position'
                      : shape.length + ' ranges, relative weights ' + shape.join(', ')
                  }
                >
                  {shape.map((w, j) => (
                    <span key={j} style={{ height: (100 * w) / Math.max(...shape) + '%' }} />
                  ))}
                </span>
                {name}
              </th>
              <td data-sort={key === 'value'}>
                <span>LP value · GNS</span>
                {valueText(value)}
              </td>
              <td data-sort={key === 'il'}>
                <span>Loss vs hold</span>
                {percent(il, 3)}
              </td>
              <td data-sort={key === 'activePct'}>
                <span>In range</span>
                {percent(activePct)}
              </td>
              <td className="difference">
                <div aria-hidden className="delta-scale">
                  <i
                    style={{
                      width: (maxGap ? (50 * Math.abs(delta)) / maxGap : 0) + '%',
                      left: delta < 0 ? 'auto' : '50%',
                      right: delta < 0 ? '50%' : 'auto',
                    }}
                  />
                </div>
                <b className={delta < 0 ? 'loss' : delta > 0 ? 'gain' : ''}>
                  {i ? difference(delta, key) : 'Baseline'}
                </b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {result.notes.length > 0 && <p className="analysis-note">{result.notes.join(' ')}</p>}
      <p className="analysis-note">
        Each strategy starts with {valueText(result.initial)} GNS at the same price and range.{' '}
        {key === 'value'
          ? 'The difference is relative to your LP value.'
          : key === 'il'
            ? 'Loss is measured against holding each strategy’s starting tokens.'
            : 'In range is the share of starting capital still active.'}
        {key !== 'value' ? ' Differences are in percentage points (pp).' : ''}
      </p>
      <p className="analysis-note">Excludes swap costs, price impact, gas, fee income and rewards.</p>
    </div>
  )
}
