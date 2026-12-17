import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fmt, MAX, units } from '../src/math'
import {
  decodeStrategy,
  encodeStrategy,
  exampleStrategy,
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
        const legacy = '#strategy=' + input + '.' + range + '.' + weights.join('-')
        assert.deepEqual(decodeStrategy(legacy), {
          network: 'Onyx',
          amount: 2_000_000n,
          input,
          range,
          weights,
        })
        for (const network of ['Onyx', 'Mainnet'] as const) {
          for (const amount of [1n, 100_000n, 2_000_001n, MAX]) {
            const data = { network, amount, input, range, weights }
            const hash = encodeStrategy(data)
            assert.ok(hash)
            const restored = decodeStrategy(hash)
            assert.deepEqual(restored, data)
            assert.equal(units(fmt(restored.amount)), amount)
          }
        }
      }
    }
  }
})

test('the Proof #1 preset restores its exact Mainnet deposit and editable weights', () => {
  const hash = '#strategy=v2.Mainnet.100000.0.1000.20-80-20'
  assert.equal(encodeStrategy(exampleStrategy), hash)
  const data = decodeStrategy(hash)
  assert.deepEqual(data, exampleStrategy)
  assert.equal(fmt(data.amount), '0.1')
})

test('strategy links exclude credentials, query parameters, previous hash, and transaction settings', () => {
  const data = {
    input: 1,
    range: 1000,
    weights: [0, 88, 0],
    amount: 450000n,
    network: 'Mainnet' as const,
    slip: 50,
    wallet: 'private',
    signature: 'signed',
  }
  assert.equal(
    strategyLink('https://name:pass@host/app/?address=secret#private', data),
    'https://host/app/#strategy=v2.Mainnet.450000.1.1000.0-88-0',
  )
  assert.equal(strategyLink('file:///local', data), null)
  assert.equal(strategyLink('invalid', data), null)
  assert.equal(strategyLink('https://host/', { ...data, amount: 0n }), null)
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
    assert.equal(decodeStrategy('#strategy=v2.Mainnet.123.' + invalid), null, invalid)
  }
  assert.equal(decodeStrategy('strategy=1.500.100'), null)
  for (const weights of [
    [0, 0, 0],
    [1.5, 2, 3],
    [-2, 1, 1],
    [NaN, 2, 3],
  ])
    assert.equal(encodeStrategy({ ...exampleStrategy, range: 500, weights }), null)
})

test('only supported networks and positive signed int64 micro-unit budgets can be shared', () => {
  for (const prefix of [
    'v2',
    'v2.Mainnet',
    'v2..100000',
    'v2.mainnet.100000',
    'v2.Onyx-1.100000',
    'v1.Onyx.100000',
    'v3.Mainnet.100000',
    'v2.constructor.100000',
    'v2.Mainnet.',
    'v2.Onyx.-1',
    'v2.Mainnet.0',
    'v2.Mainnet.0001',
    'v2.Mainnet.+1',
    'v2.Mainnet.0.1',
    'v2.Mainnet.1e6',
    'v2.Mainnet.%31',
    'v2.Onyx. 1',
    'v2.Mainnet.' + (MAX + 1n),
    'v2.Onyx.11111111111111111111',
  ]) {
    assert.equal(decodeStrategy('#strategy=' + prefix + '.1.500.100'), null, prefix)
  }
  for (const amount of [0n, -1n, MAX + 1n])
    assert.equal(encodeStrategy({ ...exampleStrategy, amount }), null)
  for (const extra of ['&sign=true', '?wallet=bad', '#proof', '.1', '&network=Mainnet'])
    assert.equal(decodeStrategy('#strategy=v2.Onyx.100000.1.500.100' + extra), null)
})

test('local data is bounded, validated, and deduplicated before display', () => {
  const legacy = '#strategy=1.500.100'
  const valid = '#strategy=v2.Onyx.2000000.1.500.100'
  for (const raw of [null, '{', '{}', '[]', ' '.repeat(1025)]) assert.deepEqual(readStrategies(raw), [])
  assert.deepEqual(
    readStrategies(JSON.stringify([false, null, {}, [valid], legacy, valid, valid, 'x'])),
    [valid],
  )
  assert.deepEqual(readStrategies(JSON.stringify([legacy])), [valid])
  const many = Array.from(
    { length: strategyLimit + 1 },
    (_, i) => '#strategy=v2.Mainnet.' + (MAX - BigInt(i)) + '.1.5000.' + Array(9).fill(100).join('-'),
  )
  assert.deepEqual(readStrategies(JSON.stringify(many)), many.slice(0, strategyLimit))
})
