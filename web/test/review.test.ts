import assert from 'node:assert/strict'
import { test } from 'node:test'
import { reconcile, requiredNative } from '../src/review'
const row = { index: 0, amount: 1000n, lo: 0, hi: 60, x: 500n, y: 900n, swap: 500n, out: 960n }
const q = { s: { amount: 1000n, input: 0 }, rows: [row], direct: true, minimum: 900n, swap: 500n }
const direct = { sold: 500n, received: 960n, usedX: 497n, usedY: 890n }
const tx = { gas: 1, output: '(123 uint64)', direct, single: undefined }
test('refund includes excess over minimum and unused mint budget in both directions', () => {
  assert.deepEqual(reconcile(q, tx), { refundX: 3n, refundY: 70n })
  assert.deepEqual(
    reconcile(
      { ...q, s: { ...q.s, input: 1 } },
      { ...tx, direct: { ...direct, usedX: 890n, usedY: 497n } },
    ),
    { refundX: 70n, refundY: 3n },
  )
})
test('mismatching plans cannot be reviewed as verified', () => {
  assert.equal(reconcile(q, { ...tx, output: '' }), null)
  assert.equal(reconcile({ ...q, rows: [row, row] }, { ...tx, output: tx.output.repeat(2) }), null)
  assert.equal(reconcile(q, { ...tx, direct: { ...direct, received: 888n } }), null)
  assert.equal(reconcile(q, { ...tx, direct: { ...direct, usedX: 505n } }), null)
  assert.equal(reconcile(q, { ...tx, direct: { ...direct, sold: 501n } }), null)
  assert.equal(reconcile({ ...q, direct: false }, tx), null)
})
test('v9 returns its own refunds', () => {
  const single = { refundX: 1n, refundY: 2n }
  assert.deepEqual(reconcile({ ...q, direct: false }, { ...tx, direct: undefined, single }), single)
})
test('v9 cannot refund more input than was supplied', () => {
  for (const input of [0, 1]) {
    const single = { refundX: 1001n, refundY: 1001n }
    assert.equal(
      reconcile({ ...q, direct: false, s: { ...q.s, input } }, { ...tx, direct: undefined, single }),
      null,
    )
  }
})
test('native requirement counts all sends, rounds up and fails closed on malformed input', () => {
  assert.equal(requiredNative(['', '', ''], 1000), 1n)
  assert.equal(requiredNative(['1000ugnot', '', '300ugnot'], 1001), 1302n)
  assert.equal(requiredNative(['1gnot'], 1), null)
  assert.equal(requiredNative([], 0), null)
  assert.equal(requiredNative([], 1.5), null)
})
test('reference fee boundary is inclusive after native wrapping', () => {
  const need = requiredNative(['1000000ugnot', '', ''], 533244934)!
  assert.equal(need, 1533245n)
  assert.equal(1533244n >= need, false)
  assert.equal(1533245n >= need, true)
  assert.equal(1533246n >= need, true)
})
