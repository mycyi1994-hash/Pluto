import assert from 'node:assert/strict'
import { test } from 'node:test'
import { discoverStrategies } from '../src/discovery'
import { Gno, contracts, deployer, pool, tokens } from '../src/sdk'

const realm = contracts.v11.realm
const owner = deployer
const history = ['1615', '1614', '1613', '1606', '1605', '1604']
function mint(id: string, ids = '1613,1614,1615', address = owner) {
  return [
    id,
    address,
    '2350665',
    pool,
    tokens[0],
    '100000',
    '1000',
    ids.includes(',') ? '1,4,1' : '0,1,0',
    '14076',
    '13020',
    '15060',
    ids,
  ]
}

function fixture(
  count: string,
  read: (id: string) => string[] | Promise<string[]>,
  signal?: AbortSignal,
) {
  const api = new Gno('Mainnet', signal)
  const calls: string[] = []
  api.values = async (expr) => {
    calls.push(expr)
    if (expr === realm + '.StrategyCount()') return [count]
    const id = expr.match(/\.GetStrategy\(([1-9]\d*)\)$/)?.[1]
    assert.equal(expr, realm + '.GetStrategy(' + id + ')')
    return read(id!)
  }
  return { api, calls }
}

test('Discover only original owner mints, including one funded range, and leave singles ungrouped', async () => {
  const { api, calls } = fixture('3', (id) => {
    if (id === '3') return mint(id, '1700')
    if (id === '2') return mint(id, '1604,1605,1606', contracts.v11.address)
    return mint(id)
  })
  const page = await discoverStrategies(api, owner, ['1700', ...history, '1614'])
  assert.deepEqual(
    page.mints.map((m) => [m.id, ...m.positions.map((p) => p.id)]),
    [
      ['3', '1700'],
      ['1', '1613', '1614', '1615'],
    ],
  )
  assert.equal(page.incomplete, false)
  assert.equal(page.next, undefined)
  assert.equal(calls.length, 4)
})

test('Reject conflicting records, missing NFT history and wrong IDs while preserving verified mints', async () => {
  const { api } = fixture('7', (id) => {
    if (id === '7') throw Error('RPC unavailable')
    if (id === '6') return mint('1')
    if (id === '5') return mint(id, '1604,1605,9999')
    if (id === '4') return mint(id, '1613,1613,1615')
    if (id === '3') return mint(id, '1604,1605,1606')
    if (id === '2') return mint(id, '1606')
    return mint(id)
  })
  const page = await discoverStrategies(api, owner, history)
  assert.equal(page.incomplete, true)
  assert.deepEqual(
    page.mints.map((m) => m.id),
    ['1'],
  )
})

test('Invalid owner, IDs, cursor and other deployments cause no RPC calls', async () => {
  const { api, calls } = fixture('1', mint)
  const legacy = new Gno('Onyx', undefined, 'v9')
  legacy.values = api.values
  assert.deepEqual(await discoverStrategies(api, owner, []), { mints: [], incomplete: false })
  for (const page of [
    await discoverStrategies(api, 'bad', history),
    await discoverStrategies(api, owner, ['0', ...history]),
    await discoverStrategies(api, owner, history, '1).Other('),
    await discoverStrategies(api, owner, history, '18446744073709551616'),
    await discoverStrategies(legacy, owner, history),
  ])
    assert.deepEqual(page, { mints: [], incomplete: true })
  assert.equal(calls.length, 0)
})

test('An empty strategy table differs from a failed or malformed count', async () => {
  const { api } = fixture('0', mint)
  assert.deepEqual(await discoverStrategies(api, owner, history), { mints: [], incomplete: false })
  for (const count of [[], ['01'], ['-1'], ['1', '2'], ['18446744073709551616'], null]) {
    api.values = async () => {
      if (!count) throw Error('RPC unavailable')
      return count
    }
    assert.deepEqual(await discoverStrategies(api, owner, history), { mints: [], incomplete: true })
  }
})

test('Discovery has a bounded page size and concurrency with an exclusive uint64 cursor', async () => {
  let active = 0,
    peak = 0
  const top = (1n << 64n) - 1n
  const ids = Array.from({ length: 24 }, (_, i) => String(top - BigInt(i)))
  const { api, calls } = fixture(String(top), async (id) => {
    peak = Math.max(peak, ++active)
    await Promise.resolve()
    active--
    return mint(id, id)
  })
  const first = await discoverStrategies(api, owner, ids)
  assert.equal(first.next, ids[11])
  const second = await discoverStrategies(api, owner, ids, first.next)
  assert.deepEqual(
    [...first.mints, ...second.mints].map((m) => m.id),
    ids,
  )
  assert.equal(calls.length, 25)
  assert.ok(peak > 1 && peak <= 4)
  const last = await discoverStrategies(api, owner, ['1'], '2')
  assert.equal(last.next, undefined)
  assert.deepEqual(
    last.mints.map((m) => m.id),
    ['1'],
  )
})

test('A page of unrelated mints still leads to older wallet strategies', async () => {
  const { api } = fixture('13', (id) =>
    id === '1' ? mint(id) : mint(id, String(1700 + Number(id)), contracts.v11.address),
  )
  const latest = await discoverStrategies(api, owner, history)
  assert.deepEqual(latest, { mints: [], incomplete: false, next: '2' })
  const older = await discoverStrategies(api, owner, history, latest.next)
  assert.equal(older.mints[0].id, '1')
  assert.equal(older.next, undefined)
})

test('An aborted wallet lookup stops before scheduling another batch', async () => {
  const controller = new AbortController()
  const { api, calls } = fixture(
    '30',
    (id) => {
      controller.abort()
      return mint(id)
    },
    controller.signal,
  )
  await assert.rejects(discoverStrategies(api, owner, history), { name: 'AbortError' })
  assert.ok(calls.length <= 5)
  const before = calls.length
  await assert.rejects(discoverStrategies(api, owner, history), { name: 'AbortError' })
  assert.equal(calls.length, before)
})
