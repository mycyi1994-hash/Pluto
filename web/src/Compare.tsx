import { compareStrategies, type Comparison } from './compareData'
import './compare.css'

const valueText = (value: number) =>
  value.toLocaleString('en-US', {
    notation: value >= 1e9 || (value > 0 && value < 0.000001) ? 'scientific' : 'standard',
    maximumFractionDigits: value < 1 ? 6 : 4,
  })
const percent = (x: number, digits = 1) => Number(x.toFixed(digits)) + '%'

export function Compare({ setMove, ...settings }: Comparison & { setMove: (v: number) => void }) {
  const { move } = settings
  const result = compareStrategies(settings)
  if (result.error !== null) return <p>{result.error}</p>
  return (
    <div className="allocation-compare">
      <div className="row wrap">
        <label htmlFor="compare-move">Price change</label>
        <strong>
          {move > 0 ? '+' : ''}
          {move}% → {valueText(result.next)} GNS
        </strong>
      </div>
      <input
        id="compare-move"
        type="range"
        min="-50"
        max="50"
        value={move}
        aria-valuetext={move + ' percent'}
        onChange={(e) => setMove(+e.target.value)}
      />
      <div className="row wrap">
        <b>Starting value · {valueText(result.initial)} GNS</b>
        <small>
          {settings.weights.length === 1 ? 'Single range' : settings.weights.length + ' blocks'}
        </small>
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col">Strategy</th>
            <th scope="col">LP value · GNS</th>
            <th scope="col">IL</th>
            <th scope="col">Active</th>
          </tr>
        </thead>
        <tbody>
          {result.rows.map(({ name, shape, value, il, activePct }) => (
            <tr key={name}>
              <th scope="row">
                <span
                  className="compare-shape"
                  role="img"
                  aria-label={
                    shape.length === 1
                      ? 'Single position'
                      : shape.length + ' blocks, relative weights ' + shape.join(', ')
                  }
                >
                  {shape.map((w, i) => (
                    <span key={i} style={{ height: (100 * w) / Math.max(...shape) + '%' }} />
                  ))}
                </span>
                {name}
              </th>
              <td>
                <span>LP value · GNS</span>
                {valueText(value)}
              </td>
              <td>
                <span>IL</span>
                {percent(il, 3)}
              </td>
              <td>
                <span>Active</span>
                {percent(activePct)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {result.notes.length > 0 && <p className="note">{result.notes.join(' ')}</p>}
      <p className="note">
        Each strategy uses the same budget, starting price and range. IL compares LP value with holding
        that strategy’s initial token mix. Active shows the share of starting capital still in range.
      </p>
      <p className="note">This model excludes swap costs, price impact, gas, fee income and rewards.</p>
    </div>
  )
}
