import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compareStrategies, rankStrategies, type Comparison } from '../src/compareData'
import { MAX, preset } from '../src/math'
import { poolPrice, snapshot } from '../src/sdk'

const m = snapshot('Onyx', 1000)
const settings = { m, range: 1000, amount: 10000000n, input: 0, move: 0, weights: preset('Curve', 5) }
function run(patch: Partial<Comparison> = {}) {
  const result = compareStrategies({ ...settings, ...patch })
  assert.equal(result.error, null)
  return result
}
test('all comparisons use the same starting budget and price, independent of fees and deposit direction', () => {
  for (const input of [0, 1]) {
    const result = run({ input })
    assert.equal(result.initial, 10 * (input ? 1 : poolPrice(m)))
    assert.equal(result.next, poolPrice(m))
    assert.deepEqual(
      result.rows.map((r) => r.name),
      ['Your allocation', 'Spot', 'Curve', 'Bid-Ask', 'Single range'],
    )
    for (const row of result.rows) {
      assert.ok(Math.abs(row.value - result.initial) < 1e-10)
      assert.ok(Math.abs(row.il) < 1e-10)
    }
    assert.deepEqual(run({ input, m: { ...m, fee: 100000n } }), result)
  }
})
test('matching presets produce identical values and holdings losses across moves', () => {
  for (const [i, name] of ['Spot', 'Curve', 'Bid-Ask'].entries()) {
    for (const move of [-50, -7, 5, 50]) {
      const { rows } = run({ weights: preset(name), move })
      assert.equal(rows[0].value, rows[i + 1].value)
      assert.equal(rows[0].il, rows[i + 1].il)
      for (const row of rows) {
        assert.ok(row.il <= 1e-10)
        assert.ok(row.activePct >= 0 && row.activePct <= 100)
        if (Math.abs(move) === 50) assert.equal(row.activePct, 0)
      }
    }
  }
})
test('allocation at only one side keeps its selected band, instead of becoming a single range', () => {
  const { rows, initial } = run({ weights: [100, 0, 0], move: 5 })
  assert.equal(rows[0].activePct, 0)
  assert.ok(Math.abs(rows[0].value - initial) < 1e-10)
  assert.equal(rows[4].activePct, 100)
})
test('unsupported comparisons are omitted for selected ranges, narrow markets and tiny budgets', () => {
  for (const range of [0, 200]) {
    const result = run({ weights: [100], range, m: snapshot('Onyx', range) })
    assert.equal(result.rows.length, 1)
    assert.ok(result.notes.length)
  }
  const wide = run({ range: 5000, m: snapshot('Onyx', 5000) })
  assert.equal(wide.rows.length, 4)
  const single = run({ weights: [100] })
  assert.equal(single.rows.length, 4)
  assert.equal(single.rows[1].shape.length, 9)
  const narrow = { ...m, lower: 13560, upper: 13620 }
  assert.equal(run({ m: narrow, weights: [100] }).rows.length, 1)
  assert.ok(compareStrategies({ ...settings, m: narrow }).error)
  assert.equal(run({ weights: [0, 100, 0], amount: 1n }).rows.length, 2)
})
test('invalid budgets, malformed inputs, and impossible prices cannot yield estimates', () => {
  for (const patch of [
    { amount: 0n },
    { amount: -1n },
    { amount: MAX + 1n },
    { amount: 1n },
    { weights: [0, 0, 0] },
    { weights: [10, 1.5, 0] },
    { range: 200 },
    { move: NaN },
    { move: -51 },
    { input: 2 },
    { m: { ...m, sqrt: 0n } },
    { m: { ...m, spacing: 0 } },
  ]) {
    assert.ok(compareStrategies({ ...settings, ...patch }).error)
  }
})
test('rankings keep user allocation fixed, handle ties and rank smaller losses higher', () => {
  const atSpot = rankStrategies(run().rows, 'value')
  assert.equal(atSpot.maxGap, 0)
  assert.equal(atSpot.own.rank, 1)
  const { rows } = run({ move: 17 })
  for (const key of ['il', 'value', 'activePct'] as const) {
    const { own, competitors } = rankStrategies(rows, key)
    assert.equal(own.name, 'Your allocation')
    assert.equal(own.delta, 0)
    const equal = competitors.find((r) => r.name === 'Curve')!
    assert.equal(equal.rank, own.rank)
    assert.equal(equal.delta, 0)
    assert.deepEqual(
      competitors.map((r) => r.rank),
      competitors.map((r) => r.rank).sort((a, b) => a - b),
    )
    if (key === 'activePct') assert.ok(competitors.every((r) => r.rank === 1))
  }
  assert.ok(rankStrategies(rows, 'il').competitors[0].il >= rows[0].il)
  assert.equal(
    rankStrategies(run({ weights: [100], range: 0, m: snapshot('Onyx', 0) }).rows, 'value').competitors
      .length,
    0,
  )
})
