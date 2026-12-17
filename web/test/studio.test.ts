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
  mintAmounts,
  sqrtTick,
  Q,
} from '../src/math'
import {
  deployer,
  contracts,
  Gno,
  estimate,
  snapshot,
  depositCalls,
  manageCalls,
  deadline,
  sign,
  fields,
  parsePlan,
  validAddress,
  validID,
  type Account,
  type Holding,
  type Adena,
} from '../src/sdk'
import { resultIDs, hashHex, encode, execution, simulate } from '../src/simulate'
import reference from '../src/reference.json'
const { realm, address } = contracts.v9
const input = { input: 0, amount: 2000000n, range: 1000, slip: 100, weights: preset('Curve') }
const wallet: Account = {
  network: 'Onyx',
  version: 'v9',
  owner: deployer,
  native: 40000000n,
  balance: [3000000n, 3000000n],
  allow: [0n, 0n],
  ids: [],
}
const pos: Holding = {
  network: 'Onyx',
  version: 'v9',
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
const api = new Mock('Onyx', undefined, 'v9')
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
  assert.equal(sqrtTick(-887272), 4295128739n)
  assert.equal(sqrtTick(887272), 1461446703485210103287273052203988822378723970342n)
  assert.throws(() => sqrtTick(-887273))
  assert.throws(() => sqrtTick(1.1))
  assert.throws(() => boundaries(0, 120, 60, 0))
  for (const t of [-14076, 0, 13596]) {
    const s = sqrtTick(t),
      n = quoteAt(s, 1000000n, false, 4500n)
    assert.ok(quoteAt(s, n, true, 4500n) < 1000000n)
  }
})
test('Q96 mints round liquidity down and spent reserves up on either side of the range', () => {
  const band = { lo: -60, hi: 60, x: 1000000n, y: 2000000n, amount: 1000000n, index: 0 }
  assert.deepEqual(mintAmounts(band, sqrtTick(-60)), { liq: 166674749n, refundX: 0n, refundY: 2000000n })
  assert.deepEqual(mintAmounts(band, Q), { liq: 333850249n, refundX: 0n, refundY: 1000000n })
  assert.deepEqual(mintAmounts(band, sqrtTick(60)), { liq: 333349499n, refundX: 1000000n, refundY: 0n })
})
test('address checksum and plan validation reject inconsistent RPC data', () => {
  assert.ok(validAddress(address) && validAddress(deployer))
  assert.equal(validAddress(address.slice(0, -1) + 'q'), false)
  const plan = reference.Onyx.plan
  assert.equal(parsePlan(plan, 60, 0, 10000000n).swap, m.swap)
  assert.throws(() => parsePlan(plan, 60, 1, 10000000n))
  assert.throws(() => parsePlan(plan, 60, 0, 1n))
  assert.throws(() => parsePlan(plan.replace(String(m.sqrt), '1'), 60))
  assert.throws(() => parsePlan(plan.replace(String(m.spot), '1'), 60))
  assert.throws(() => parsePlan(plan.replace('4500 uint64', '-1 uint64'), 60))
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
  const a = new Mock('Onyx', undefined, 'v9')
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
  const calls = manageCalls(
    { ...pos, version: 'v11' },
    { ...wallet, version: 'v11' },
    'Compound',
    input,
    Date.now(),
  )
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
  calls[0].value.caller = deployer
  a.DoContract = async () => ({
    status: 'success',
    data: { hash: 'hash', deliverTx: { ResponseBase: { Error: 'reverted' } } },
  })
  await assert.rejects(sign(a, 'Onyx', calls, Date.now()), /not confirmed/)
})
test('extract actual mint IDs without interpreting token amounts as IDs', () => {
  assert.deepEqual(resultIDs('(1604 uint64)\n("1234" string)\n(55 int64)\n(1605 uint64)'), [
    '1604',
    '1605',
  ])
  assert.equal(hashHex('EHNRT2zDf9CrjMt6LedLnkkglYmHKl3wy1C9A6n/B8I=').length, 64)
  assert.equal(hashHex('0X' + 'a'.repeat(64)), 'a'.repeat(64))
})
test('settings changes during a pending quote cannot change the spend or the number of blocks', async () => {
  const settings = { ...input, weights: [50, 50, 50] }
  const pending = estimate(api, settings)
  settings.amount = 1n
  settings.weights.fill(0)
  const quote = await pending
  assert.equal(quote.s.amount, input.amount)
  assert.equal(quote.rows.length, 3)
  assert.deepEqual(quote.s.weights, [50, 50, 50])
})
test('ZapIn returns refunds, including zero, while a malformed result blocks review', async () => {
  const quote = await estimate(api, { ...input, amount: 10000000n, weights: [100] })
  const calls = depositCalls(quote, wallet)
  // Public mainnet position #1604, only its typed return values.
  const output = '(1604 uint64)\n("40563725" string)\n(0 int64)\n(13 int64)\n\n'
  assert.deepEqual(execution(calls, output).single, { refundX: 0n, refundY: 13n })
  assert.throws(() => execution(calls, '(1604 uint64)'))
  assert.throws(() => execution(calls, output.replace('13 int64', '-1 int64')))
})
for (const i of [0, 1])
  test('simulation checks actual swap and per-mint spend, input ' + i, async () => {
    const quote = await estimate(api, { ...input, input: i, weights: [10, 60, 10] })
    const calls = depositCalls(quote, wallet)
    const tuple = (n: bigint) => '("' + n + '" string)\n'
    const swap = tuple(quote.swap) + tuple(quote.received)
    const mint = quote.rows.map(
      (r, j) => '(' + (55 + j) + ' uint64)\n' + tuple(75n) + tuple(r.x) + tuple(r.y),
    )
    const output = swap + '\n' + mint.join('\n')
    const { direct } = execution(calls, output)
    assert.deepEqual(direct, {
      sold: quote.swap,
      received: quote.received,
      usedX: i ? quote.minimum : input.amount - quote.swap,
      usedY: i ? input.amount - quote.swap : quote.minimum,
    })
    assert.throws(() => execution(calls, output.replace('(56 uint64)', '(55 uint64)')), /duplicate/)
    assert.throws(() => execution(calls, output.replace(mint[0], '')), /Incomplete/)
    assert.throws(
      () => execution(calls, output.replace(swap, tuple(quote.swap) + tuple(quote.minimum - 1n))),
      /swap/,
    )
    assert.throws(
      () =>
        execution(
          calls,
          output.replace(mint[0], '(55 uint64)\n' + tuple(75n) + tuple(MAX) + tuple(MAX)),
        ),
      /mint/,
    )
  })
test('every managed position needs the matching typed simulation output', () => {
  const calls = (['Rebalance', 'ZapOut', 'AddTo', 'Compound'] as const).flatMap((action) =>
    manageCalls(pos, wallet, action, input, Date.now()),
  )
  const output = [
    '(55 uint64)\n("235887419" string)\n(0 int64)\n(15296 int64)',
    '(11859995 int64)\n(0 int64)',
    '("38436872" string)\n(0 int64)\n(13699 int64)',
    '("7081" string)\n(2 int64)\n(0 int64)',
  ].join('\n\n(undefined)\n\n')
  assert.doesNotThrow(() => execution(calls, output))
  assert.throws(() => execution(calls, output.replace('(55 uint64)', '')), /Rebalance/)
  assert.throws(() => execution(calls, output.replace('7081', '0')), /Compound/)
  assert.throws(() => execution(calls, output.replace('(2 int64)', '')), /Incomplete/)
})
test('read-only ABCI rejects successful envelopes with missing amounts or malformed gas', async (t) => {
  const quote = await estimate(api, { ...input, amount: 10000000n, weights: [100] })
  const calls = depositCalls(quote, wallet)
  let bytes = [10, 0, 24, 100]
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ result: { response: { Value: btoa(String.fromCharCode(...bytes)) } } }),
  )
  await assert.rejects(simulate('Onyx', calls), /Incomplete simulated/)
  bytes = [10, 0, 24, 101]
  await assert.rejects(simulate('Onyx', calls), /simulation failed/)
  bytes = [10, 4, 2, 8]
  await assert.rejects(simulate('Onyx', calls), /Incomplete/)
})
test('insufficient GNS cannot be fixed by wrapping native GNOT', () => {
  const partial: Account = { ...wallet, balance: [3000000n, input.amount - 1n] }
  assert.throws(
    () => manageCalls(pos, partial, 'AddTo', { ...input, input: 1 }, Date.now()),
    /Insufficient GNS balance/,
  )
})

test('Onyx v10 targets the pinned spender and rejects stale v9 permissions', async () => {
  assert.ok(validAddress(contracts.v10.address))
  assert.throws(() => new Gno('Mainnet', undefined, 'v10'), /unavailable/)
  const api = new Mock('Onyx', undefined, 'v10')
  const q = await estimate(api, { ...input, amount: 10000000n, weights: [100] })
  const w = { ...wallet, version: 'v10' as const }
  const calls = depositCalls(q, w)
  assert.deepEqual(calls[1].value.args, [contracts.v10.address, '10000000'])
  assert.equal(calls.at(-1)?.value.pkg_path, contracts.v10.realm)
  assert.throws(() => depositCalls(q, wallet), /realm changed/)
  assert.throws(() => manageCalls(pos, w, 'Compound', input, Date.now()), /realm changed/)
  const add = manageCalls({ ...pos, version: 'v10' }, w, 'AddTo', input, Date.now())
  assert.equal(add[1].value.args[0], contracts.v10.address)
  assert.equal(add[2].value.pkg_path, contracts.v10.realm)
  assert.throws(() => execution(calls, ''), /Incomplete simulated actions/)
})

test('v10 imports legacy IDs without inheriting the v9 allowance', async () => {
  const g = new Gno('Onyx', undefined, 'v10')
  g.query = async () => '100ugnot'
  g.values = async (exp) => {
    if (exp.includes('.Address(')) return [contracts.v10.address]
    if (exp.includes('.PositionsOf(')) return exp.startsWith(realm + '.') ? ['51', '55'] : ['55', '78']
    if (exp.includes('.Allowance(')) assert.ok(exp.includes(contracts.v10.address))
    return ['0']
  }
  const w = await g.wallet(deployer)
  assert.deepEqual(w.ids, ['78', '55', '51'])
  assert.deepEqual(w.allow, [0n, 0n])
})
