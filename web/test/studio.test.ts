import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  boundaries,
  draw,
  fmt,
  units,
  net,
  preset,
  split,
  scenario,
  MAX,
  quoteAt,
  sqrtTick,
  Q,
} from '../src/math'
import {
  deployer,
  Gno,
  estimate,
  snapshot,
  depositCalls,
  manageCalls,
  deadline,
  sign,
  realm,
  fields,
  parsePlan,
  validID,
  type Account,
  type Holding,
  type Adena,
} from '../src/sdk'
import { resultIDs, hashHex, encode } from '../src/simulate'
const input = { input: 0, amount: 2000000n, range: 1000, slip: 100, weights: preset('Curve') }
const wallet: Account = {
  owner: deployer,
  native: 40000000n,
  balance: [3000000n, 3000000n],
  allow: [0n, 0n],
  ids: [],
}
const pos: Holding = {
  id: '51',
  owner: wallet.owner,
  lo: 12000,
  hi: 15000,
  tick: 13596,
  liquidity: 100n,
  x: 200n,
  y: 5n,
  f0: 2n,
  f1: 0n,
  price: 3.9,
  approved: false,
}
const m = snapshot('Onyx', 1000)
class Mock extends Gno {
  async market() {
    return m
  }
  async liquidity() {
    return 4500000000000n
  }
  async dry(i: number, v: bigint) {
    return quoteAt(m.sqrt, v, !!i, m.fee)
  }
}
const api = new Mock('Onyx')
test('six decimals and signed int64 limits', () => {
  for (const v of [0n, 1n, 10n, 2000001n, MAX]) assert.equal(units(fmt(v)), v)
  for (const bad of ['1e-1', '-1', '1.0000001', '2.3.4', fmt(MAX + 1n), 'Infinity'])
    assert.equal(units(bad), 0n)
  assert.equal(net(MAX, 5000), MAX / 2n)
})
test('largest remainder, deterministic ties and inactive blocks', () => {
  assert.deepEqual(split(5n, [1n, 1n, 1n]), [2n, 2n, 1n])
  for (let i = 1n; i <= 180n; i++) {
    const a = split(MAX - i, [0n, i, 13n, i * i])
    assert.equal(a[0], 0n)
    assert.equal(
      a.reduce((n, x) => n + x, 0n),
      MAX - i,
    )
  }
  assert.throws(() => split(1n, [0n, 0n]))
})
test('tick bounds and reverse quotes', () => {
  assert.deepEqual(boundaries(0, 420, 60, 5), [0, 60, 180, 240, 360, 420])
  assert.throws(() => boundaries(0, 120, 60, 5))
  assert.equal(sqrtTick(0), Q)
  for (const t of [-14076, 0, 13596]) {
    const s = sqrtTick(t),
      n = quoteAt(s, 1000000n, false, 4500n)
    assert.ok(quoteAt(s, n, true, 4500n) < 1000000n)
  }
})
test('mirror drag fills skipped bars and clamps', () => {
  assert.deepEqual(draw([0, 0, 0, 0, 0], 0, 1, 123, true), [100, 100, 0, 100, 100])
})
test('untrusted fields reject other pools or invalid IDs', () => {
  assert.deepEqual(fields('(slice[(51 uint64),(55 uint64)] []uint64)'), ['51', '55'])
  assert.throws(() => parsePlan('("abc" string)', 60))
  assert.equal(validID('51);'), false)
  assert.equal(validID('18446744073709551616'), false)
})
for (const i of [0, 1])
  for (const shape of ['Spot', 'Curve', 'Bid-Ask', 'Custom']) {
    test(
      shape + ' allocation preserves the exact spend and pays only the caller, input ' + i,
      async () => {
        const q = await estimate(api, {
          ...input,
          input: i,
          weights: shape === 'Custom' ? [1, 0, 0, 34, 85, 6, 7, 1, 0] : preset(shape),
        })
        const c = depositCalls(q, wallet)
        assert.equal(
          q.rows.reduce((a, r) => a + r.amount, 0n),
          input.amount,
        )
        assert.equal(
          q.rows.reduce((a, r) => a + (i ? r.y : r.x), q.swap),
          input.amount,
        )
        assert.equal(
          q.rows.reduce((a, r) => a + (i ? r.x : r.y), 0n),
          q.minimum,
        )
        const mint = c.filter((x) => x.value.func === 'Mint')
        assert.equal(mint.length, q.rows.length)
        assert.ok(mint.every((x) => x.value.args[10] === deployer))
        assert.equal(c.at(-1)?.value.args[1], '0')
        assert.ok(c.every((x) => x.value.caller === deployer))
        const sim = scenario(q.rows, 3.8945, 0)
        assert.ok(Math.abs(sim.il) < 1e-7)
        assert.ok(scenario(q.rows, 3.8945, -30).il < 0)
        assert.ok(encode(c, 'Onyx').length < 4000)
      },
    )
  }
test('single path wraps only deficit, approves exact amount, and invokes v9', async () => {
  const q = await estimate(api, { ...input, amount: 10000000n, weights: [100] })
  const c = depositCalls(q, wallet)
  assert.deepEqual(
    c.map((x) => x.value.func),
    ['Deposit', 'Approve', 'ZapIn'],
  )
  assert.equal(c[0].value.send, '7000000ugnot')
  assert.equal(c[1].value.args[1], '10000000')
  assert.equal(c[2].value.pkg_path, realm)
  assert.throws(() => depositCalls({ ...q, at: 0 }, wallet))
})
test('reject invalid slippage, dust, empty pools and price impact', async () => {
  await assert.rejects(estimate(api, { ...input, slip: 800 }))
  await assert.rejects(estimate(api, { ...input, amount: 8n }))
  const a = new Mock('Onyx')
  a.liquidity = async () => 0n
  await assert.rejects(estimate(a, input))
  a.liquidity = api.liquidity
  a.dry = async () => 200n
  await assert.rejects(estimate(a, input))
})
test('position ownership, allowances, expired requests and empty fees', () => {
  for (const name of ['Compound', 'Rebalance', 'AddTo', 'ZapOut'] as const) {
    const list = manageCalls(pos, wallet, name, input, Date.now())
    assert.equal(list.at(-1)?.value.func, name)
    assert.deepEqual(list.at(-2)?.value.args.slice(-1), ['51'])
    assert.throws(() => manageCalls({ ...pos, owner: 'unrelated' }, wallet, name, input, Date.now()))
  }
  assert.throws(() => manageCalls({ ...pos, f0: 0n }, wallet, 'Compound', input, Date.now()))
  assert.throws(() => deadline(0, 120000))
})
test('Adena guard rejects wrong chain, account switch and failed delivery', async () => {
  const calls = manageCalls(pos, wallet, 'Compound', input, Date.now())
  let requested = 0
  const a: Adena = {
    GetAccount: async () => ({ status: 'success', data: { address: deployer } }),
    GetNetwork: async () => ({ status: 'success', data: { chainId: 'onyx-1' } }),
    AddEstablish: async () => ({ status: 'success' }),
    DoContract: async () => {
      requested++
      return { status: 'success', data: { hash: 'hash', deliverTx: { code: 1 } } }
    },
  }
  await assert.rejects(sign(a, 'Mainnet', calls, Date.now()), /Switch/)
  await assert.rejects(sign(a, 'Onyx', calls, 0), /expired/)
  assert.equal(requested, 0)
  await assert.rejects(sign(a, 'Onyx', calls, Date.now()))
  calls[0].value.caller = 'other'
  await assert.rejects(sign(a, 'Onyx', calls, Date.now()), /Account changed/)
  assert.equal(requested, 1)
})
test('extract actual mint IDs without interpreting token amounts as IDs', () => {
  assert.deepEqual(resultIDs('(1604 uint64)\n("1234" string)\n(55 int64)\n(1605 uint64)'), [
    '1604',
    '1605',
  ])
  assert.equal(hashHex('EHNRT2zDf9CrjMt6LedLnkkglYmHKl3wy1C9A6n/B8I=').length, 64)
})
