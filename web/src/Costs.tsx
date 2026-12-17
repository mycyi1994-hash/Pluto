// Measured Onyx runs are archived in docs/V11.md. No extrapolated mainnet costs.
const samples = [
  [3, 430928244, 432584540],
  [5, 523985059, 526987064],
  [9, 711310655, 717019892],
]
export function Costs() {
  return (
    <details className="costs">
      <summary>How much does each extra range cost?</summary>
      <p>
        Onyx v11 simulations · 2 input tokens · Curve · ±10%. Each batch included approval and
        ZapInBlocks.
      </p>
      <table>
        <thead>
          <tr>
            <th>Ranges</th>
            <th>wugnot input</th>
            <th>GNS input</th>
          </tr>
        </thead>
        <tbody>
          {samples.map(([count, x, y]) => (
            <tr key={count}>
              <td>{count}</td>
              <td>{(x / 1e6).toFixed(2)}M</td>
              <td>{(y / 1e6).toFixed(2)}M</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Gas used, in millions. Network fees and storage costs depend on the chain and pool state.
        Simulate your own deposit to check current costs.
      </p>
    </details>
  )
}
