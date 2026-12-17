// Onyx read-only smoke test. Never fall back to another version or send a transaction.
import { strict as assert } from 'node:assert'
import { Gno, deployer, depositCalls, estimate, exitManyCalls, validID } from '../src/sdk'
import { simulate, resultIDs } from '../src/simulate'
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
const wallet = await api.wallet(deployer)
const amount = 2000000n
for (const n of [3, 5, 9] as const) {
  for (const input of [0, 1]) {
    const q = await estimate(api, { input, amount, range: 1000, slip: 100, weights: preset('Curve', n) })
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
      const expired = structuredClone(calls)
      expired.at(-1)!.value.args[8] = '1'
      await assert.rejects(simulate(api.network, expired), /deadline/i)
      const invalid = structuredClone(calls)
      invalid.at(-1)!.value.args[5] = '1,101,1'
      await assert.rejects(simulate(api.network, invalid), /weight/i)
    }
  }
}
const ids = process.argv.slice(2)
if (ids.length) {
  assert.ok(ids.length >= 2 && ids.length <= 9 && ids.every(validID) && new Set(ids).size === ids.length)
  const positions = await Promise.all(ids.map((id) => api.position(id)))
  const calls = exitManyCalls(positions, wallet, 0, 100, Date.now())
  assert.equal(calls.at(-1)!.value.func, 'ZapOutMany')
  const tx = await simulate(api.network, calls)
  console.log(ids.length, 'positions, simulated exit gas', tx.gas)
} else console.log('Group exit untested. Pass funded Onyx IDs to test it.')
const after = await api.wallet(deployer)
assert.deepEqual(after.ids, wallet.ids)
assert.deepEqual(after.balance, wallet.balance)
