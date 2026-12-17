import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allocate, price, preset } from '../src/math'
import { poolPrice, snapshot } from '../src/sdk'
import { containsSpot, priceLabel, scaleFor, tokenShare, weightPct } from '../src/allocation'

test('exact boundary belongs to the block on its right', () => {
  const a = { lo: 120, hi: 180 },
    b = { lo: 180, hi: 240 }
  assert.equal(containsSpot(a, 120), true)
  assert.equal(containsSpot(a, 180), false)
  assert.equal(containsSpot(b, 180), true)
  assert.equal(containsSpot(b, 240), false)
})

test('token composition is based on value, including one-sided ranges', () => {
  assert.equal(tokenShare(1n, 4n, 4), 50)
  assert.equal(tokenShare(1000000n, 1000000n, 3), 75)
  assert.equal(tokenShare(1n, 0n, 3.87123), 100)
  assert.equal(tokenShare(0n, 1n, 3.87123), 0)
  assert.equal(tokenShare(0n, 0n, 1), 0)
  assert.equal(weightPct(0n, 0n), 0)
})

test('breakdown uses the integer deposit budget in both directions and preserves block IDs', () => {
  for (const network of ['Onyx', 'Mainnet'] as const) {
    const m = snapshot(network, 1000)
    for (const reverse of [false, true]) {
      for (const weights of [
        [100],
        [20, 80, 20],
        preset('Spot', 5),
        preset('Curve', 9),
        [0, 30, 0, 0, 20],
      ]) {
        const total = 2123456n
        const rows = allocate(m, weights, total, reverse)
        assert.deepEqual(
          rows.map((r) => r.index),
          weights.flatMap((w, i) => (w ? [i] : [])),
        )
        assert.equal(
          rows.reduce((s, r) => s + r.amount, 0n),
          total,
        )
        assert.ok(Math.abs(rows.reduce((s, r) => s + weightPct(r.amount, total), 0) - 100) < 1e-10)
        for (const r of rows) {
          const share = tokenShare(reverse ? r.out : r.x, reverse ? r.y : r.out, poolPrice(m))
          assert.ok(share >= 0 && share <= 100)
          if (r.hi <= m.tick) assert.equal(share, 0)
          if (r.lo > m.tick) assert.equal(share, 100)
        }
      }
    }
  }
})
test('range comparison keeps one scale even when spot is outside both positions', () => {
  const a = { lo: 100, hi: 200 },
    b = { lo: 120, hi: 170 }
  for (const tick of [20, 150, 280]) {
    const at = scaleFor(tick, [a, b])
    for (const n of [a.lo, a.hi, b.lo, b.hi, tick]) assert.ok(at(n) > 0 && at(n) < 100)
    assert.ok(Math.abs(at(a.hi) - at(a.lo) - 2 * (at(b.hi) - at(b.lo))) < 1e-10)
  }
})
test('full-range endpoints remain distinct from zero, with usable precision at spot', () => {
  assert.match(priceLabel(-887220), /e-/)
  assert.match(priceLabel(887220), /e\+/)
  assert.equal(+priceLabel(13596), +price(13596).toFixed(4))
})
