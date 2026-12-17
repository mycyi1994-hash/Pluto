// Onyx read-only smoke test. Never fall back to another version or send a transaction.
import { strict as assert } from 'node:assert'
import {
  Gno,
  deployer,
  depositCalls,
  estimate,
  exitManyCalls,
  fields,
  manageCalls,
  validID,
  type Call,
} from '../src/sdk'
import { simulate, resultIDs } from '../src/simulate'
import { recheck } from '../src/recheck'
import { reconcile } from '../src/review'
import { preset } from '../src/math'

const api = new Gno('Onyx', undefined, 'v11')
const { realm, address } = api.contract
const info = JSON.parse(await api.query(realm, 'vm/qpkgmeta_json'))
assert.equal(info.path, realm)
if (info.status !== 'live') {
  console.error('Onyx v11 is ' + info.status + '. No simulated result or gas measurement.')
  process.exit(2)
}
assert.equal(info.creator, deployer)
assert.deepEqual(await api.values(realm + '.Address()'), [address])
const [wallet, position] = await Promise.all([api.wallet(deployer), api.position('51')])
assert.ok(wallet.ids.includes(position.id))
assert.equal(position.owner, wallet.owner)
assert.ok(position.liquidity > 0n && position.f0 + position.f1 > 0n)
const base = { input: 0, amount: 2000000n, range: 1000, slip: 100, weights: [100] }

// Bypass client-side validation only in these negative cases. Match the realm's
// reason so a timeout or a rejected ABCI envelope can never count as a pass.
async function rejectArgument(calls: Call[], index: number, value: string, reason: RegExp) {
  const invalid = structuredClone(calls)
  invalid.at(-1)!.value.args[index] = value
  await assert.rejects(simulate(api.network, invalid), reason)
}

console.log('Unsigned Onyx simulations for', realm)
for (const n of [3, 5, 9] as const) {
  for (const input of [0, 1]) {
    const q = await estimate(api, { ...base, input, weights: preset('Curve', n) })
    const calls = depositCalls(q, wallet)
    const entry = calls.at(-1)!.value
    assert.equal(entry.func, 'ZapInBlocks')
    assert.equal(entry.pkg_path, realm)
    assert.equal(calls.filter((c) => c.value.pkg_path === realm).length, 1)
    assert.ok(calls.length <= 3)
    const tx = await simulate(api.network, calls)
    assert.ok(reconcile(q, tx) && tx.single?.strategy)
    assert.equal(resultIDs(tx.output).length, n)
    console.log(
      entry.func,
      n,
      'bands, input',
      input,
      'messages',
      calls.length,
      'gas',
      tx.gas,
      'simulated IDs',
      resultIDs(tx.output),
    )
    if (n === 3 && input === 0) {
      assert.ok(tx.storage && tx.storage.locked > 0n)
      await recheck(api, { calls, at: q.at, account: wallet, quote: q }, tx)
      console.log('Pre-signing replay matched. Storage in ugnot', tx.storage)
      await rejectArgument(calls, 8, '1', /deadline passed/)
      await rejectArgument(calls, 5, '1,101,1', /weight outside/)
      await rejectArgument(calls, 6, String(q.m.tick + 1000), /stale price/)
      await rejectArgument(calls, 7, '1001', /invalid slippage/)
      const native = structuredClone(calls)
      native.at(-1)!.value.send = '1ugnot'
      await assert.rejects(simulate(api.network, native), /do not send native coins/)
    }
  }
}

for (const action of ['AddTo', 'Compound', 'Rebalance', 'ZapOut'] as const) {
  const settings = { ...base, range: 1500 }
  if (action === 'Rebalance' || action === 'ZapOut') {
    const plan = await api.transition(position.id, action, action === 'ZapOut' ? 0 : settings.range)
    assert.equal(plan.tick, position.tick)
    assert.ok(plan.received > 0n)
  }
  const calls = manageCalls(position, wallet, action, settings, Date.now())
  const entry = calls.at(-1)!.value
  assert.equal(entry.pkg_path, realm)
  assert.equal(entry.func, action)
  const tx = await simulate(api.network, calls)
  const minted = resultIDs(tx.output)
  assert.equal(minted.length, action === 'Rebalance' ? 1 : 0)
  assert.ok(!minted.includes(position.id))
  // This fixture has enough accrued fees for Compound to add liquidity.
  const result = fields(tx.output).slice(action === 'ZapOut' ? -2 : -3)
  assert.ok(BigInt(result[0]) > 0n)
  console.log(action, 'gas', tx.gas, action === 'ZapOut' ? 'payout' : 'liquidity', result[0])
  if (action === 'AddTo') await rejectArgument(calls, 2, '0', /amountIn must be positive/)
  // Onyx #1 has a different owner. Omit the approval to exercise the realm's
  // ownership check directly, before it checks any NFT permissions.
  if (action === 'Compound')
    await rejectArgument(calls.slice(-1), 0, '1', /position #1 is owned by .*not the caller/)
  if (action === 'ZapOut' && !position.approved)
    await assert.rejects(simulate(api.network, calls.slice(-1)), /approve each position NFT/)
}

const quote = await estimate(api, base)
const single = depositCalls(quote, wallet)
assert.equal(single.at(-1)!.value.func, 'ZapIn')
assert.equal(single.at(-1)!.value.pkg_path, realm)
const mint = await simulate(api.network, single)
assert.ok(reconcile(quote, mint))
console.log('ZapIn gas', mint.gas, 'simulated ID', resultIDs(mint.output)[0])

// Approve the requested amount in full so the failure is specifically for
// insufficient wugnot. A normal Studio batch would try to wrap the shortfall.
const overdrawn = structuredClone(single)
const excess = String(wallet.balance[0] + 1n)
assert.equal(overdrawn[0].value.func, 'Approve')
overdrawn[0].value.args[1] = excess
await rejectArgument(overdrawn, 1, excess, /insufficient balance/)

// #55–57 have already exited. Discover fresh IDs in a dry run, then repeat
// the two mints, approve each NFT and exit both within ONE unsigned batch.
// Nothing persists between simulations, including the IDs or the approvals.
const setup = [...single, ...single]
const predicted = resultIDs((await simulate(api.network, setup)).output)
assert.equal(predicted.length, 2)
assert.equal(new Set(predicted).size, 2)
const exits = exitManyCalls(
  predicted.map((id) => ({ ...position, id, tick: quote.m.tick, approved: false })),
  wallet,
  base.input,
  base.slip,
  quote.at,
)
assert.deepEqual(
  exits.map((c) => c.value.func),
  ['Approve', 'Approve', 'ZapOutMany'],
)
assert.deepEqual(
  exits.slice(0, 2).map((c) => c.value.args),
  predicted.map((id) => [address, id]),
)
assert.equal(exits.at(-1)!.value.pkg_path, realm)
const roundtrip = await simulate(api.network, [...setup, ...exits])
assert.deepEqual(resultIDs(roundtrip.output), predicted)
const [payout, remainder] = fields(roundtrip.output).slice(-2).map(BigInt)
assert.ok(payout > 0n)
assert.equal(remainder, 0n)
console.log('Two ZapIns + approvals + ZapOutMany gas', roundtrip.gas, 'payout', String(payout))
await rejectArgument(exits.slice(-1), 0, '51,51', /duplicate position/)
await assert.rejects(
  simulate(api.network, [...setup, exits[0], exits[2]]),
  /approve each position NFT/,
)

const ids = process.argv.slice(2)
if (ids.length) {
  assert.ok(
    ids.length >= 2 && ids.length <= 9 && ids.every(validID) && new Set(ids).size === ids.length,
  )
  const positions = await Promise.all(ids.map((id) => api.position(id)))
  const calls = exitManyCalls(positions, wallet, 0, 100, Date.now())
  assert.equal(calls.at(-1)!.value.func, 'ZapOutMany')
  const tx = await simulate(api.network, calls)
  assert.ok(BigInt(fields(tx.output).at(-2)!) > 0n)
  console.log(ids.length, 'positions, simulated exit gas', tx.gas)
}
const [after, current] = await Promise.all([api.wallet(deployer), api.position(position.id)])
assert.deepEqual(after, wallet)
assert.equal(current.owner, position.owner)
assert.equal(current.liquidity, position.liquidity)
assert.equal(current.approved, position.approved)
console.log('Rejected expired, stale, malformed, overdrawn, unauthorized and duplicate requests.')
console.log('All seven actions simulated. Balances, allowances, IDs and position #51 unchanged.')
