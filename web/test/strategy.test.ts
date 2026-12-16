import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  decodeStrategy,
  encodeStrategy,
  strategyLink,
  readStrategies,
  strategyLimit,
} from '../src/strategyData'

test('strategies round-trip every selectable range and preserve zero-weight neighbours', () => {
  for (const input of [0, 1]) {
    for (const weights of [
      [100],
      [0, 99, 0],
      [1, 10, 20, 0, 2],
      [1, 2, 3, 4, 5, 6, 7, 8, 9],
      Array(9).fill(100),
    ]) {
      const ranges = weights.length === 1 ? [200, 500, 1000, 2000, 0] : [500, 1000, 2000, 5000]
      for (const range of ranges) {
        const data = { input, range, weights }
        const hash = encodeStrategy(data)
        assert.ok(hash)
        assert.deepEqual(decodeStrategy(hash), data)
      }
    }
  }
})

test('strategy links exclude credentials, query parameters, previous hash, and transaction settings', () => {
  const data = {
    input: 1,
    range: 1000,
    weights: [0, 88, 0],
    amount: 450000n,
    network: 'Mainnet',
    slip: 50,
    wallet: 'private',
    signature: 'signed',
  }
  assert.equal(
    strategyLink('https://name:pass@host/app/?address=secret#private', data),
    'https://host/app/#strategy=1.1000.0-88-0',
  )
  assert.equal(strategyLink('file:///local', data), null)
})

test('only canonical fragments pass strict bounds, lengths, and syntax checks', () => {
  for (const invalid of [
    '2.500.1-2-3',
    '0.200.1-2-3',
    '1.5000.100',
    '1.0.0-1-0',
    '1.0500.100',
    '1.600.100',
    '1.500.90',
    '1.500.0-0-0',
    '1.500.0-101-0',
    '1.500.0-01-0',
    '1.500.1-2',
    '1.500.1-2-3-4',
    '0.500.1-2-3-4-5-6-7',
    '1.500.1--2-3',
    '1.500.1.0-2-3',
    '1.500.1-2-3&amount=20',
    '1.500.1-2-3\n',
    '1.500.1-2-3#strategy=1.500.100',
    '1.500.%31-2-3',
    '1.500.' + '1-'.repeat(10000) + '1',
  ]) {
    assert.equal(decodeStrategy('#strategy=' + invalid), null, invalid)
  }
  assert.equal(decodeStrategy('strategy=1.500.100'), null)
  for (const weights of [
    [0, 0, 0],
    [1.5, 2, 3],
    [-2, 1, 1],
    [NaN, 2, 3],
  ])
    assert.equal(encodeStrategy({ input: 0, range: 500, weights }), null)
})

test('local data is bounded, validated, and deduplicated before display', () => {
  const valid = '#strategy=1.500.100'
  for (const raw of [null, '{', '{}', '[]', ' '.repeat(1025)]) assert.deepEqual(readStrategies(raw), [])
  assert.deepEqual(readStrategies(JSON.stringify([false, null, {}, [valid], valid, valid, 'x'])), [
    valid,
  ])
  const many = Array.from({ length: strategyLimit + 1 }, (_, i) => '#strategy=1.500.1-2-' + i)
  assert.deepEqual(readStrategies(JSON.stringify(many)), many.slice(0, strategyLimit))
})
