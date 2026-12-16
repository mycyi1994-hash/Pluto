// A comparable public Onyx workload. Only estimate + .app/simulate, no wallet extension.
import assert from 'node:assert/strict'
import { Gno, deployer, estimate, depositCalls } from '../src/sdk'
import { preset } from '../src/math'
import { simulate } from '../src/simulate'
import { reconcile } from '../src/review'
const api = new Gno('Onyx')
const wallet = await api.wallet(deployer)
const samples = []
for (const count of [1, 3, 5, 9]) {
  const q = await estimate(api, {
    input: 0,
    amount: 2000000n,
    range: 1000,
    slip: 100,
    weights: count === 1 ? [100] : preset('Curve', count),
  })
  const calls = depositCalls(q, wallet)
  const tx = await simulate('Onyx', calls)
  const left = reconcile(q, tx)
  assert.ok(left && count === q.rows.length)
  samples.push({
    count,
    calls: calls.length,
    gas: tx.gas,
    tick: q.m.tick,
    refundX: Number(left.refundX),
    refundY: Number(left.refundY),
  })
}
assert.equal(new Set(samples.map((x) => x.tick)).size, 1, 'Market moved, retry the benchmark')
console.log(JSON.stringify({ when: new Date().toISOString(), samples }, null, 2))
