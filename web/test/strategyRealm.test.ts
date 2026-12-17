import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allocate, boundaries, preset, quoteAt } from '../src/math'
import {
  checkedBlocks,
  Gno,
  snapshot,
  pool,
  contracts,
  deployer,
  validAddress,
  estimate,
  depositCalls,
  exitManyCalls,
  type Holding,
  type Account,
  type Settings,
  type Call,
} from '../src/sdk'
import { execution, resultIDs } from '../src/simulate'
import { reconcile } from '../src/review'

const market = snapshot('Onyx', 1000)
function response(s: Settings) {
  const rows = allocate(market, s.weights, s.amount, !!s.input)
  const edges = boundaries(market.lower, market.upper, 60, s.weights.length)
  const sold = rows.reduce((n, r) => n + r.swap, 0n)
  const out = quoteAt(market.sqrt, sold, !!s.input, market.fee)
  return [
    pool,
    market.tick,
    ...s.weights.flatMap((_, i) => {
      const row = rows.find((r) => r.index === i)
      return [edges[i], edges[i + 1], row?.amount ?? 0n, row?.swap ?? 0n]
    }),
    sold,
    out,
    out,
  ].map(String)
}
const w: Account = {
  network: 'Onyx',
  version: 'v11',
  owner: deployer,
  native: 40000000n,
  balance: [3000000n, 3000000n],
  allow: [0n, 0n],
  ids: [],
}
function fixture(s: Settings) {
  const api = new Gno('Onyx', undefined, 'v11')
  api.market = async () => market
  api.liquidity = async () => 4500000000000n
  api.values = async (expr) => {
    assert.ok(expr.startsWith(contracts.v11.realm + '.MakeBlockPlan('))
    assert.ok(expr.includes(s.weights.join(',')))
    return response(s)
  }
  return api
}
const base = { input: 0, amount: 2000000n, weights: [1, 4, 1], range: 1000, slip: 100 }
for (const weights of [[1, 4, 1], [0, 0, 100], preset('Curve', 5), preset('Bid-Ask', 9)]) {
  for (const input of [0, 1])
    test('Realm strategy ' + weights.join(',') + ' asset ' + input, async () => {
      const s = { ...base, input, weights }
      const q = await estimate(fixture(s), s)
      const calls = depositCalls(q, w)
      assert.ok(validAddress(contracts.v11.address))
      assert.equal(q.direct, false)
      assert.deepEqual(
        calls.map((c) => c.value.func),
        ['Approve', 'ZapInBlocks'],
      )
      assert.deepEqual(calls[0].value.args, [contracts.v11.address, String(s.amount)])
      assert.equal(calls[1].value.pkg_path, contracts.v11.realm)
      assert.equal(calls[1].value.args[5], weights.join(','))
      assert.equal(
        q.rows.reduce((n, r) => n + (input ? r.x : r.y), 0n),
        q.received,
      )
      const ids = q.rows.map((_, i) => String(i + 100))
      const output =
        '(71 uint64)\n("nfts:' +
        ids.join(',') +
        '" string)\n(' +
        q.swap +
        ' int64)\n(' +
        q.received +
        ' int64)\n(0 int64)\n(0 int64)'
      assert.deepEqual(resultIDs(output), ids)
      const tx = { gas: 1, output, ...execution(calls, output) }
      assert.equal(reconcile(q, tx)?.strategy, '71')
      assert.equal(reconcile(q, { ...tx, single: { ...tx.single!, sold: q.swap + 1n } }), null)
      assert.throws(() => execution(calls, output.replace('nfts:' + ids.join(','), 'nfts:100,100,100')))
      assert.throws(() => execution(calls, output.replace('nfts:', '')))
      if (!input) assert.equal(depositCalls(q, { ...w, balance: [0n, 0n] }).length, 3)
    })
}
test('Mismatched block quote fails before approvals', () => {
  for (const i of [0, 1, 2, 3, 4, 5, 14, 15, 16]) {
    const f = response(base)
    f[i] = i === 0 ? 'different pool' : '99999999999999999999999'
    assert.throws(() => checkedBlocks(f, market, base))
  }
})
test('One direct exit with exact NFT approvals and no approval-for-all', () => {
  const positions = [51, 52, 53].map(
    (id, i) =>
      ({
        id: String(id),
        network: 'Onyx',
        version: 'v11',
        owner: w.owner,
        tick: 123,
        approved: i === 1,
      }) as Holding,
  )
  const make = (items: Holding[]) => exitManyCalls(items, w, 0, 100, Date.now())
  const calls = make(positions)
  assert.deepEqual(
    calls.map((c) => c.value.func),
    ['Approve', 'Approve', 'ZapOutMany'],
  )
  assert.deepEqual(
    calls.slice(0, 2).map((c) => c.value.args[1]),
    ['51', '53'],
  )
  assert.equal(calls[2].value.args[0], '51,52,53')
  assert.doesNotThrow(() => execution(calls, '(123 int64)\n(1 int64)'))
  assert.throws(() => make(positions.concat(positions[0])))
  assert.throws(() => make([...positions, { ...positions[0], id: '99', owner: contracts.v11.address }]))
  assert.throws(() => make([{ ...positions[0], tick: 45 }, positions[1]]))
})
test('Compound dust result is valid only for v11 with an actual refund', () => {
  const calls: Call[] = [
    {
      type: '/vm.m_call',
      value: { caller: w.owner, send: '', pkg_path: contracts.v11.realm, func: 'Compound', args: [] },
    },
  ]
  assert.doesNotThrow(() => execution(calls, '("0" string) (1 int64) (0 int64)'))
  assert.throws(() => execution(calls, '("0" string) (0 int64) (0 int64)'))
  calls[0].value.pkg_path = contracts.v9.realm
  assert.throws(() => execution(calls, '("0" string) (1 int64) (0 int64)'))
})
