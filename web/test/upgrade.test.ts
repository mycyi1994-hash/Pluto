import test from 'node:test'
import assert from 'node:assert/strict'
import { storageEvents } from '../src/simulate'
import { reserve } from '../src/recheck'
import { modelBands, scenario, preset } from '../src/math'
import { toRanges } from '../src/projection'
import { pool, poolPrice, snapshot, tokens } from '../src/sdk'
import { parseDirectory } from '../src/directory'

function event(name: string, amount: string, held = false) {
  const type = Array.from(Buffer.from('/tm.' + name + 'Event'))
  const value = Array.from(Buffer.from(amount))
  const data = [18, value.length, ...value, ...(held ? [32, 1] : [])]
  return Uint8Array.from([10, type.length, ...type, 18, data.length, ...data])
}

test('reserve counts all storage locks and excludes refunds, even if an unlock event is first', () => {
  const storage = storageEvents([
    event('StorageUnlock', '645100ugnot'),
    event('StorageDeposit', '4564000ugnot'),
    event('StorageUnlock', '999ugnot', true),
    event('StorageDeposit', '880100ugnot'),
    event('Unknown', '3'),
  ])
  assert.deepEqual(storage, { locked: 5444100n, released: 645100n })
  assert.equal(
    reserve([], { storage, gas: 490320238, single: undefined, direct: undefined, output: '' }),
    5934421n,
  )
  assert.equal(storageEvents([]), undefined)
  assert.throws(() => storageEvents([event('StorageDeposit', '-1ugnot')]), /Invalid storage/)
  assert.throws(() => storageEvents([event('StorageUnlock', '30GNS')]), /Invalid storage/)
})

for (const input of [0, 1])
  test('16-block inventory conserves marked value, token ' + input, () => {
    const m = snapshot('Mainnet', 1000)
    const rows = modelBands(m, toRanges(preset('Curve', 16)), 100000n, input)
    assert.equal(rows.length, 9)
    const p = poolPrice(m)
    for (let move = -50; move <= 50; move++) {
      const r = scenario(rows, p, move)
      assert.ok(Math.abs(r.token0 * r.next + r.token1 - r.value) < 1e-10)
      if (move === 0) {
        assert.ok(Math.abs(r.il) < 1e-10)
        assert.deepEqual(r.activeIndices, [4])
      }
      if (move <= -15) assert.equal(r.token1, 0)
      if (move >= 15) assert.equal(r.token0, 0)
      if (Math.abs(move) >= 15) assert.equal(r.activeIndices.length, 0)
    }
    assert.deepEqual(modelBands(m, [0, 0, 0], 100n, input), [])
  })
test('pool data must include canonical keys, tier and a complete set of frames', () => {
  const summary =
    '**2** pools\n<gno-frame>**wugnot / GNS** · 0.3%\n1 wugnot ≈ **3.99 GNS**\nLiquidity 2e10 · tick 14432\n<gno-button href="/r/x:quote?fee=3000&amp;in=' +
    tokens[1] +
    '&amp;other=' +
    tokens[0] +
    '"/></gno-frame><gno-frame>**wugnot / GNS** · 0.05%\n_No liquidity in range._</gno-frame>'
  const entries = parseDirectory(summary)
  assert.equal(entries[0].path, pool)
  assert.equal(entries[1].path, undefined)
  for (const invalid of [
    summary.replace('**2**', '**3**'),
    summary.replace('fee=3000', 'fee=500'),
    summary.replace(tokens[0], 'invalid'),
    summary.replace('14432', '-999999'),
  ])
    assert.throws(() => parseDirectory(invalid))
})
