import assert from 'node:assert/strict'
import { test } from 'node:test'
import { allocate, preset, units } from '../src/math'
import { rangesForBlock, toRanges } from '../src/projection'
import { minRangeBudget, snapshot } from '../src/sdk'

test('Existing range counts keep their exact weights and indices', () => {
  for (const n of [1, 3, 5, 9]) {
    const weights = n === 1 ? [100] : preset('Curve', n)
    const mapped = toRanges(weights)
    assert.deepEqual(mapped, weights)
    assert.notEqual(mapped, weights)
    weights.forEach((_, i) => assert.deepEqual(rangesForBlock(i, n), [i]))
  }
})

test('Each design block highlights exactly the execution ranges it funds', () => {
  for (let i = 0; i < 16; i++) {
    const only = Array.from({ length: 16 }, (_, k) => Number(k === i))
    const weights = toRanges(only)
    const first = Math.floor((9 * i) / 16)
    const last = Math.ceil((9 * (i + 1)) / 16) - 1
    const indices = first === last ? [first] : [first, last]
    assert.deepEqual(rangesForBlock(i, 16), indices)
    assert.deepEqual(
      weights.flatMap((w, j) => (w ? [j] : [])),
      indices,
    )
    assert.deepEqual(toRanges(only.reverse()), weights.toReversed())
    assert.equal(Math.max(...weights), 100)
  }
  // Block 1 spans seven units in range 0 and two units in range 1.
  const split = Array(16).fill(0)
  split[1] = 7
  assert.deepEqual(toRanges(split), [100, 29, 0, 0, 0, 0, 0, 0, 0])
})

test('Quantization keeps tiny overlaps positive without funding empty ranges', () => {
  const weights = Array(16).fill(0)
  weights[0] = weights[1] = 100
  weights[7] = 1
  assert.deepEqual(toRanges(weights), [100, 13, 0, 1, 1, 0, 0, 0, 0])
  const empty = toRanges(Array(16).fill(0))
  assert.deepEqual(empty, Array(9).fill(0))
  assert.throws(() => allocate(snapshot('Onyx', 1000), empty, units('0.1'), false), /at least one/)
})

test('Symmetric designs stay symmetric and the Curve budget sums to 0.1 wugnot', () => {
  for (const name of ['Spot', 'Curve', 'Bid-Ask']) {
    const raw = preset(name, 16)
    const weights = toRanges(raw)
    assert.deepEqual(raw, preset(name, 16))
    assert.equal(weights.length, 9)
    assert.deepEqual(weights, weights.toReversed())
    assert.ok(weights.every((v) => Number.isInteger(v) && v > 0 && v <= 100))
  }
  const curve = toRanges(preset('Curve', 16))
  assert.deepEqual(curve, [14, 33, 60, 88, 100, 88, 60, 33, 14])
  const total = units('0.1')
  for (const network of ['Onyx', 'Mainnet'] as const) {
    const rows = allocate(snapshot(network, 1000), curve, total, false)
    assert.equal(rows.length, 9)
    assert.equal(
      rows.reduce((sum, row) => sum + row.amount, 0n),
      total,
    )
    assert.ok(rows.every((row) => row.amount >= minRangeBudget))
    assert.deepEqual(
      rows.map((row) => row.amount),
      [2857n, 6735n, 12245n, 17959n, 20408n, 17959n, 12245n, 6735n, 2857n],
    )
  }
})

test('Unsupported designs fail closed and invalid hover indices select nothing', () => {
  for (const n of [0, 2, 8, 15, 17]) {
    assert.throws(() => toRanges(Array(n).fill(1)), RangeError)
    assert.deepEqual(rangesForBlock(0, n), [])
  }
  for (const value of [-1, 0.5, 101, Infinity, NaN])
    assert.throws(() => toRanges(Array(16).fill(value)), RangeError)
  for (const i of [-1, 0.5, 16, NaN]) assert.deepEqual(rangesForBlock(i, 16), [])
})
