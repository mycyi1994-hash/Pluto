import test from 'node:test'
import assert from 'node:assert/strict'
import { contracts, readError, type Call } from '../src/sdk'
import { preflight } from '../src/preflight'
import { simulationGas } from '../src/simulate'
const call = (func: string, args: string[] = [], send = ''): Call => ({
  type: '/vm.m_call',
  value: { caller: 'demo', pkg_path: contracts.v11.realm, func, args, send },
})
const approve = call('Approve')
approve.value.pkg_path = 'token'
const block = (count: number) =>
  call('ZapInBlocks', ['', '', '', '', '', Array(count).fill('1').join(',')])
test('simulation reserves scale with the number of ranges, independently of balance', () => {
  assert.deepEqual(
    [3, 5, 9].map((n) => simulationGas([approve, block(n)])),
    [675000000, 845000000, 1185000000],
  )
  assert.ok(
    simulationGas([call('ZapOutMany', ['1,2,3'])]) > simulationGas([call('ZapOutMany', ['1,2'])]),
  )
  assert.ok(simulationGas([call('ZapIn')]) >= 331623710)
})
test('historical storage reference is separate from a mandatory fee check', () => {
  const batch = [approve, block(3)]
  const estimate = preflight('Mainnet', batch, 860800n)
  assert.equal(estimate.fee, 675000n)
  assert.equal(estimate.storageRisk, true)
  assert.equal(estimate.feeShort, false)
  assert.equal(preflight('Onyx', batch, 860800n).reference, undefined)
  assert.equal(preflight('Mainnet', batch, 674999n).feeShort, true)
  assert.equal(preflight('Mainnet', batch, undefined).known, false)
  const wrap = { ...approve, value: { ...approve.value, send: '535291ugnot' } }
  assert.equal(preflight('Mainnet', [wrap, call('ZapIn')], 860800n).feeShort, true)
  assert.equal(preflight('Mainnet', [call('ZapIn', [], 'xx')], 860800n).known, false)
})
test('network and VM diagnostics are actionable and hide stack traces', () => {
  for (const [info, expected] of [
    ['lockStorageDeposit failed', 'storage deposit'],
    ['insufficient funds to pay for fees', 'GNOT'],
    ['deadline passed', 'expired'],
    ['panic', 'refresh'],
    ['insufficient account funds', 'balance'],
    ['invalid slippage', 'limit'],
  ]) {
    const text = readError(new Error(info + ' Stack Trace: github.com/gnolang/foo.go:34'))
    assert.ok(text.includes(expected), text)
    assert.doesNotMatch(text, /github|Trace|panic|\.go:/)
  }
})
