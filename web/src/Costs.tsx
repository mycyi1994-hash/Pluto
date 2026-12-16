import benchmark from './benchmark.json'
import { fmt } from './math'
export function Costs() {
  return (
    <details className="costs">
      <summary>How much does each extra range cost?</summary>
      <p>
        Onyx simulation · {benchmark.when.slice(0, 10)} UTC · 2 wugnot · ±10% · 1% slippage. Single uses
        v9 with existing allowance. Blocks use Curve and one direct batch.
      </p>
      <table>
        <thead>
          <tr>
            <th>NFTs</th>
            <th>Calls</th>
            <th>Gas · M</th>
            <th>GNS left</th>
          </tr>
        </thead>
        <tbody>
          {benchmark.samples.map((x) => (
            <tr key={x.count}>
              <td>{x.count}</td>
              <td>{x.calls}</td>
              <td>{(x.gas / 1e6).toFixed(2)}</td>
              <td>{fmt(BigInt(x.refundY))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        All four runs used tick {benchmark.samples[0].tick} and left zero wugnot. These are recorded
        examples. Simulate your own allocation for current gas and unused amounts.
      </p>
    </details>
  )
}
