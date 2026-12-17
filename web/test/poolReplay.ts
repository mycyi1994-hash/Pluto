// Probe GnoSwap with unsigned direct messages. This does not call a deployed
// v11 realm. The companion Gno test replays the same range allocation locally.
import assert from 'node:assert/strict'
import { Gno, deployer, depositCalls, type Quote } from '../src/sdk'
import { allocate, Q, preset, roundUp, mintAmounts, net } from '../src/math'
import { simulate } from '../src/simulate'

const network = process.argv.includes('--mainnet') ? 'Mainnet' : 'Onyx'
const api = new Gno(network)
const wallet = await api.wallet(deployer)
const observations = []
// The public mainnet deployment address has no GNS. Test the reverse leg on Onyx.
for (const input of network === 'Mainnet' ? [0] : [0, 1]) {
  const amount = 2000000n
  const m = await api.market(input, amount, 1000)
  const L = await api.liquidity()
  for (const count of [3, 5, 9]) {
    const weights = preset('Curve', count)
    const s = { input, amount, range: 1000, slip: 100, weights }
    const rows = allocate(m, weights, amount, !!input)
    const swap = rows.reduce((z, r) => z + r.swap, 0n)
    const received = await api.dry(input, swap)
    let sold = 0n,
      paid = 0n
    for (const row of rows) {
      sold += row.swap
      const next = (received * sold) / swap
      if (input) row.x = next - paid
      else row.y = next - paid
      paid = next
    }
    const afterPoolFee = (swap * 997n) / 1000n
    const projected = input
      ? m.sqrt + (afterPoolFee * Q) / L
      : roundUp(L * m.sqrt * Q, L * Q + afterPoolFee * m.sqrt)
    // The simulator must produce exactly the dry-quoted amount or the snapshot is stale.
    const quote: Quote = {
      s,
      network,
      version: 'v9',
      direct: true,
      m,
      at: Date.now(),
      swap,
      received,
      minimum: received,
      rows,
      impact: 0,
      gas: 0,
      report: [],
    }
    const calls = depositCalls(quote, wallet)
    const mintCalls = calls.filter((c) => c.value.func === 'Mint')
    assert.equal(mintCalls.length, count)
    for (const [i, r] of rows.entries()) {
      const expected = mintAmounts(r, projected)
      const min = (n: bigint) => (n <= 0n ? 0n : net(n, 100) || 1n)
      mintCalls[i].value.args[7] = String(min(r.x - expected.refundX))
      mintCalls[i].value.args[8] = String(min(r.y - expected.refundY))
    }
    const tx = await simulate(network, calls)
    assert.equal(tx.direct?.received, received, 'Stale dry quote')
    const results = [
      ...tx.output.matchAll(
        /\((\d+) uint64\)\s+\("(\d+)" string\)\s+\("(\d+)" string\)\s+\("(\d+)" string\)/g,
      ),
    ]
    assert.equal(results.length, count)
    const bands = rows.map((r, i) => {
      const dx = BigInt(results[i][3]),
        dy = BigInt(results[i][4])
      const used = dx * projected ** 2n + dy * Q ** 2n
      const budget = r.x * projected ** 2n + r.y * Q ** 2n
      assert.ok(used * 20n >= budget * 19n, network + ' band ' + i + ' below 95%')
      return {
        lower: r.lo,
        upper: r.hi,
        budget: r.amount,
        swap: r.swap,
        x: r.x,
        y: r.y,
        dx,
        dy,
        usedBps: (used * 10000n) / budget,
      }
    })
    observations.push({
      input,
      amount,
      weights,
      tick: m.tick,
      lower: m.lower,
      upper: m.upper,
      price: m.sqrt,
      fee: m.fee,
      projected,
      swap,
      received,
      bands,
    })
  }
}
const after = await api.wallet(deployer)
assert.deepEqual(after.balance, wallet.balance)
assert.deepEqual(after.ids, wallet.ids)
console.log(
  JSON.stringify(
    {
      network,
      when: new Date().toISOString(),
      method:
        'Unsigned direct GnoSwap simulations. Projected post-swap price. No Funnel v11 deployment or v11 gas measurement.',
      observations,
    },
    (_, x) => (typeof x === 'bigint' ? String(x) : x),
    2,
  ),
)
