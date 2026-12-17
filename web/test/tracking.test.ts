import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX } from '../src/math'
import { Gno, contracts, deployer, fields, pool, tokens, type Holding } from '../src/sdk'
import { decodeMint, readStrategy, signedAmount, visits } from '../src/tracking'

// Public Mainnet strategy #1. Each test overrides reads locally, never contacting a wallet.
const mint = fields(
  '(struct{(1 uint64),("' +
    deployer +
    '" .uverse.address),(2350665 int64),("' +
    pool +
    '" string),("' +
    tokens[0] +
    '" string),(100000 int64),(1000 int64),("1,4,1" string),' +
    '(14076 int32),(13020 int32),(15060 int32),("1613,1614,1615" string)} ' +
    contracts.v11.realm +
    '.Strategy)',
)
function holding(id = '1614'): Holding {
  const { lo, hi } = decodeMint('1', mint).positions.find((row) => row.id === id)!
  return {
    id,
    lo,
    hi,
    tick: 13680,
    price: 3.9,
    network: 'Mainnet',
    version: 'v11',
    owner: deployer,
    liquidity: 12345n,
    approved: false,
    x: 20000n,
    y: 350n,
    f0: 1n,
    f1: 10n,
  }
}
function fixture() {
  const api = new Gno('Mainnet')
  api.values = async (query) => {
    assert.equal(query, contracts.v11.realm + '.GetStrategy(1)')
    return mint
  }
  api.position = async (id) => holding(id)
  return api
}

test('Strategy #1 uses original mint budgets and boundaries, independent of the live price', () => {
  const s = decodeMint('1', mint)
  assert.equal(s.amount, 100000n)
  assert.deepEqual(s.positions, [
    { id: '1613', lo: 13020, hi: 13680, budget: 16667n },
    { id: '1614', lo: 13680, hi: 14400, budget: 66667n },
    { id: '1615', lo: 14400, hi: 15060, budget: 16666n },
  ])
  const one = mint.with(7, '0,4,0').with(11, '1614')
  assert.deepEqual(decodeMint('1', one).positions, [{ ...s.positions[1], budget: s.amount }])
})

test('Reject unknown deployments, unsafe IDs and mismatched strategy responses before reading NFTs', async () => {
  const api = fixture()
  let count = 0
  api.position = async () => {
    count++
    return holding()
  }
  await assert.rejects(readStrategy(new Gno('Onyx', undefined, 'v10'), '1'), /v11/)
  await assert.rejects(readStrategy(api, '1).Malicious('), /positive/)
  for (const [i, bad] of [
    [0, '2'],
    [1, 'bad'],
    [2, '0'],
    [3, 'wrong pool'],
    [4, 'wrong token'],
    [5, String(MAX + 1n)],
    [5, '1'],
    [6, '9901'],
    [7, '0,0,0'],
    [7, '1,2,3,4'],
    [7, '101,1,1'],
    [7, '1,01,3'],
    [8, '15060'],
    [9, '13021'],
    [10, '999999'],
    [11, '1,2'],
    [11, '1613,1613,1615'],
    [11, '2,3,4)'],
    [11, '2,3,18446744073709551616'],
  ] as const) {
    api.values = async () => mint.with(i, bad)
    await assert.rejects(readStrategy(api, '1'))
  }
  assert.equal(count, 0)
})

test('Live strategy tracks current owners, exact asset sums and one active position at a shared boundary', async () => {
  const api = fixture()
  api.position = async (id) => {
    if (id === '1615') throw Error('Closed position')
    return { ...holding(id), owner: id === '1614' ? contracts.v11.address : deployer }
  }
  const s = await readStrategy(api, '1')
  assert.equal(s.open, 2)
  assert.equal(s.closed, 1)
  assert.equal(s.rows[1].p?.owner, contracts.v11.address)
  assert.deepEqual(s.totals, { active: 1, x: 40000n, y: 700n, f0: 2n, f1: 20n })
  api.position = async () => {
    throw Error('Closed position')
  }
  const closed = await readStrategy(api, '1')
  assert.equal(closed.closed, 3)
  assert.equal(closed.open, 0)
  assert.equal(closed.unknown, 0)
})

test('Errors, mismatched NFT data and inconsistent prices never imply closed positions or trustworthy totals', async () => {
  const api = fixture()
  for (const bad of [
    null,
    { id: '99' },
    { network: 'Onyx' as const },
    { lo: 0 },
    { x: -1n },
    { liquidity: 0n },
    { price: Infinity },
  ]) {
    api.position = async (id) => {
      if (id !== '1614') return holding(id)
      if (!bad) throw Error('RPC unavailable')
      return { ...holding(id), ...bad }
    }
    const s = await readStrategy(api, '1')
    assert.equal(s.unknown, 1)
    assert.equal(s.closed, 0)
    assert.equal(s.totals, undefined)
  }
  api.position = async (id) => ({ ...holding(id), tick: id === '1614' ? 13679 : 13680 })
  assert.equal((await readStrategy(api, '1')).totals, undefined)
})

function storage() {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  }
}
test('Visit deltas stay anchored through refreshes and use the last good reading on return', () => {
  const store = storage(),
    p = holding(),
    visit = () => visits(() => store)
  const first = visit()
  assert.equal(first.record('', p, 1)?.delta, undefined)
  assert.equal(first.record('', { ...p, x: 1n }, 2)?.delta, undefined)
  const next = visit()
  const changed = { ...p, tick: p.hi, x: MAX, y: 0n, f0: 0n, f1: 12n }
  assert.deepEqual(next.record('', changed, 3)?.delta, {
    at: 2,
    x: MAX - 1n,
    y: -350n,
    f0: -1n,
    f1: 2n,
    active: false,
    crossed: true,
  })
  assert.equal(next.record('', changed, 4)?.delta?.at, 2)
  assert.equal(next.record('', { ...changed, f1: -123n }, 5), undefined)
  const back = visit().record('', p, 6)?.delta
  assert.equal(back?.at, 4)
  assert.equal(back?.active, true)
  assert.equal(back?.crossed, true)
  assert.equal(signedAmount(-1n), '−0.000001')
  assert.equal(signedAmount(0n), '0')
  assert.equal(signedAmount(2340000n), '+2.34')
})

test('Snapshots are isolated by network, deployment, viewer, position, NFT owner and range', () => {
  const p = holding()
  for (const changed of [
    { network: 'Onyx' as const },
    { version: 'v10' as const },
    { id: '99' },
    { owner: contracts.v11.address },
    { hi: p.hi + 60 },
  ]) {
    const store = storage()
    visits(() => store).record('', p)
    assert.equal(visits(() => store).record('', { ...p, ...changed })?.delta, undefined)
  }
  const store = storage()
  visits(() => store).record(deployer, p)
  const page = visits(() => store)
  assert.equal(page.record('', p)?.delta, undefined)
  assert.equal(page.record(contracts.v11.address, p)?.delta, undefined)
  assert.equal(page.record(deployer, p)?.delta?.crossed, false)
  page.forget(deployer, p)
  assert.equal(visits(() => store).record(deployer, p)?.delta, undefined)
})

test('Disabled or invalid local storage cannot manufacture a delta or block live positions', () => {
  const p = holding()
  assert.equal(
    visits(() => {
      throw Error('disabled')
    }).record('', p),
    undefined,
  )
  const store = storage()
  visits(() => store).record('', p, 10)
  const [key, json] = Array.from(store.data.entries())[0]
  for (const raw of [
    '{',
    '[]',
    'null',
    json.replace('"20000"', '"-123"'),
    json.replace('"at":10', '"at":99'),
  ]) {
    store.data.set(key, raw)
    assert.equal(visits(() => store).record('', p, 12)?.delta, undefined)
  }
})
