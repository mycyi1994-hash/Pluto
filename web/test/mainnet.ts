// Public read-only smoke test. No wallet and no transaction submission.
import assert from 'node:assert/strict'
import { reconcile } from '../src/review'
import { Gno, realm, deployer, estimate, depositCalls } from '../src/sdk'
import { preset } from '../src/math'
import { simulate, resultIDs } from '../src/simulate'
const api = new Gno('Mainnet')
const w = await api.wallet(deployer)
const single = await estimate(api, {
  input: 0,
  amount: 2000000n,
  range: 1000,
  slip: 100,
  weights: [100],
})
const calls = depositCalls(single, w)
assert.equal(calls.at(-1)?.value.pkg_path, realm)
assert.equal(calls.at(-1)?.value.func, 'ZapIn')
const zap = await simulate(api.network, calls)
assert.equal(resultIDs(zap.output).length, 1)
assert.ok(reconcile(single, zap))
console.log('Mainnet v9 ZapIn simulation reconciled:', zap.gas, 'gas,', calls.length, 'call(s), 1 mint')
const q = await estimate(api, {
  input: 0,
  amount: 2000000n,
  range: 1000,
  slip: 100,
  weights: preset('Curve'),
})
const response = await simulate(api.network, depositCalls(q, w))
assert.equal(resultIDs(response.output).length, 9)
assert.ok(reconcile(q, response))
console.log('Mainnet simulation only', response.gas, 'gas, 9 mints')
const samples = await api.depth(q.m)
assert.equal(samples.length, 55)
assert.ok(samples.every((x) => x.liquidity >= 0n))
console.log('Depth samples:', samples.length)
const { records, verify } = await import('../src/receipts')
const checked = await Promise.all(records.map((tx) => verify(tx, AbortSignal.timeout(20000))))
assert.deepEqual(
  checked,
  records.map(() => 'Matched'),
)
console.log('Mainnet v9 receipts matched:', checked.length, 'of', records.length)
