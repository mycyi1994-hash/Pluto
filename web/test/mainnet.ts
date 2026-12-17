// Public, unsigned RPC only. A low balance is an expected rejection only under
// the named demo policy, and only on the dedicated demo account.
import assert from 'node:assert/strict'
import { reconcile } from '../src/review'
import { Gno, realm, deployer, estimate, depositCalls, readError, contracts } from '../src/sdk'
import { simulate, resultIDs } from '../src/simulate'
import { readStrategy } from '../src/tracking'
import { preflight } from '../src/preflight'
import { allReceipts as records, verify } from '../src/receipts'

const api = new Gno('Mainnet')
const w = await api.wallet(deployer)
assert.equal(w.version, 'v11')
assert.equal(api.contract.realm, contracts.v11.realm)
assert.deepEqual(await api.values(realm + '.Address()'), [contracts.v11.address])
let limited = 0
for (const weights of [[100], [20, 80, 20]]) {
  const q = await estimate(api, { input: 0, amount: 100000n, range: 1000, slip: 100, weights })
  const calls = depositCalls(q, w)
  const name = weights.length === 1 ? 'ZapIn' : 'ZapInBlocks'
  assert.equal(calls.at(-1)?.value.pkg_path, realm)
  assert.equal(calls.at(-1)?.value.func, name)
  assert.equal(q.direct, false)
  const costs = preflight('Mainnet', calls, w.native)
  assert.ok(costs.known)
  assert.ok(!costs.feeShort, 'Mainnet demo cannot cover even the simulation fee')
  try {
    const result = await simulate(api.network, calls)
    assert.equal(resultIDs(result.output).length, weights.length)
    assert.ok(reconcile(q, result))
    console.log('Mainnet v11', name, 'simulation reconciled', result.gas)
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !/lockStorageDeposit failed/.test(error.message) ||
      !/insufficient coins/i.test(error.message) ||
      !readError(error).includes('storage deposit') ||
      w.owner !== deployer
    )
      throw error
    limited++
    console.log(
      'Mainnet',
      name,
      'QUOTE ONLY: storage deposit rejected, balance',
      String(w.native),
      'ugnot, simulation fee',
      String(costs.fee),
    )
  }
  if (weights.length === 3) {
    const samples = await api.depth(q.m)
    assert.equal(samples.length, 55)
    assert.ok(samples.every((x) => x.liquidity >= 0n))
    console.log('Depth samples:', samples.length)
  }
}
const strategy = await readStrategy(api, '1')
assert.deepEqual(
  strategy.mint.positions.map((p) => p.id),
  ['1613', '1614', '1615'],
)
assert.equal(strategy.closed, 3)
assert.equal(records.length, 8)
const checked = await Promise.all(records.map((tx) => verify(tx, AbortSignal.timeout(20000))))
assert.deepEqual(
  checked,
  records.map(() => 'Matched'),
)
console.log('Mainnet v11 + v9 receipts matched:', checked.length, 'of', records.length)
if (limited && !process.argv.includes('--demo-policy'))
  throw Error(
    'Funded mainnet simulation unavailable. Live quote and receipt checks completed separately.',
  )
console.log('Mainnet validated. Funded simulations:', 2 - limited, 'of 2. Storage limits:', limited)
