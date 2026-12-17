// Optional read-only checks against the published Onyx fixture. No keys or broadcasts.
import { strict as assert } from 'node:assert'
import { Gno, deployer, estimate, depositCalls, manageCalls } from '../src/sdk'
import { preset } from '../src/math'
import { simulate, resultIDs, receipt } from '../src/simulate'
const preview = process.argv.includes('--v10')
const api = new Gno('Onyx', undefined, preview ? 'v10' : 'v9')
console.log('Testing deployed Onyx', api.version, api.contract.realm)
const w = await api.wallet(deployer),
  p = await api.position('51')
assert.equal(p.owner, w.owner)
assert.ok(w.ids.includes('51'))
const base = { input: 0, amount: 2000000n, range: 1000, slip: 100, weights: [100] }
for (const [title, weights, input] of [
  ['Single', [100], 0],
  ['3 Spot', preset('Spot', 3), 0],
  ['5 Bid-Ask', preset('Bid-Ask', 5), 0],
  ['9 Curve', preset('Curve'), 0],
  ['Custom GNS', [0, 7, 11, 13, 18, 4, 0, 0, 2], 1],
] as const) {
  const q = await estimate(api, { ...base, input, weights: [...weights] })
  const tx = await simulate(api.network, depositCalls(q, w))
  assert.equal(resultIDs(tx.output).length, q.rows.length)
  console.log(title, tx.gas, 'gas', resultIDs(tx.output).length, 'simulated mints')
}
for (const a of ['Rebalance', 'ZapOut', 'AddTo', 'Compound'] as const) {
  if (a === 'Rebalance' || a === 'ZapOut')
    assert.ok((await api.transition('51', a, a === 'Rebalance' ? 1000 : 0)).received > 0n)
  const tx = await simulate(api.network, manageCalls(p, w, a, base, Date.now()))
  assert.ok(tx.gas > 0)
  console.log(a, tx.gas, 'gas')
}
const single = await estimate(api, base)
const calls = depositCalls(single, w)
const late = structuredClone(calls)
late.at(-1)!.value.args[7] = '1'
await assert.rejects(simulate(api.network, late), /deadline/i)
const result = await receipt(
  'Mainnet',
  'EHNRT2zDf9CrjMt6LedLnkkglYmHKl3wy1C9A6n/B8I=',
  new AbortController().signal,
)
assert.deepEqual(result.ids, ['1604'])
console.log('Expired deadline rejected. Historical mint #1604 verified.')
// A full batch should roll back if its final mint cannot reach the minima.
const many = await estimate(api, { ...base, weights: preset('Curve') })
const broken = depositCalls(many, w)
const lastMint = broken.findLast((x) => x.value.func === 'Mint')!
lastMint.value.args[7] = '9999999999'
await assert.rejects(simulate(api.network, broken), /slippage|minimum/i)
const again = await api.wallet(deployer)
assert.deepEqual(again.balance, w.balance)
assert.deepEqual(again.ids, w.ids)
const after = await api.position('51')
assert.equal(after.owner, p.owner)
assert.equal(after.liquidity, p.liquidity)
console.log('Impossible mint rejected. Onyx balances, owner and NFT IDs unchanged.')
const wrap = await estimate(api, { ...base, amount: w.balance[0] + 1000000n, weights: [100] })
const wrapCalls = depositCalls(wrap, { ...w, allow: [0n, 0n] })
assert.equal(wrapCalls[0].value.send, '1000000ugnot')
console.log('Wrap + approve + ZapIn', (await simulate(api.network, wrapCalls)).gas, 'gas')
