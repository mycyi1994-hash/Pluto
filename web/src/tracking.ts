import { containsSpot } from './allocation'
import { boundaries, fmt, MAX, split } from './math'
import { type Gno, type Holding, pool, tokens, validAddress, validID } from './sdk'

function check(ok: unknown): asserts ok {
  if (!ok) throw Error('Unexpected strategy data. Check the ID and refresh.')
}

// GetStrategy describes the original mint. Stored IDs follow funded rows only.
export function decodeMint(id: string, fields: string[]) {
  const [sid, owner, height, path, asset, amount, band, raw, tick, lower, upper, names] = fields
  check(
    fields.length === 12 &&
      sid === id &&
      validID(id) &&
      validAddress(owner) &&
      validID(height) &&
      BigInt(height) <= MAX &&
      path === pool &&
      tokens.includes(asset) &&
      validID(amount) &&
      BigInt(amount) <= MAX &&
      /^(0|[1-9]\d{0,3})$/.test(band) &&
      +band <= 9900 &&
      [tick, lower, upper].every((t) => /^-?\d{1,6}$/.test(t)) &&
      +lower <= +tick &&
      +tick < +upper &&
      raw.length <= 35 &&
      names.length <= 188,
  )
  const weights = raw.split(',').map(Number)
  const ids = names.split(',')
  check(
    [3, 5, 9].includes(weights.length) &&
      weights.join(',') === raw &&
      weights.every((w) => Number.isInteger(w) && w >= 0 && w <= 100) &&
      weights.filter(Boolean).length === ids.length &&
      new Set(ids).size === ids.length &&
      ids.every(validID),
  )
  const edges = boundaries(+lower, +upper, 60, weights.length)
  const budgets = split(BigInt(amount), weights.map(BigInt))
  const funded = budgets.flatMap((budget, i) =>
    budget ? [{ lo: edges[i], hi: edges[i + 1], budget }] : [],
  )
  check(funded.length === ids.length)
  return {
    id,
    owner,
    height,
    input: tokens.indexOf(asset),
    amount: BigInt(amount),
    band: +band,
    weights,
    tick: +tick,
    positions: ids.map((id, i) => ({ id, ...funded[i] })),
  }
}

const amounts = ['x', 'y', 'f0', 'f1'] as const
function validHolding(p: Holding) {
  return (
    validID(p.id) &&
    validAddress(p.owner) &&
    p.liquidity > 0n &&
    Number.isFinite(p.price) &&
    p.price > 0 &&
    Number.isInteger(p.tick) &&
    Math.abs(p.tick) <= 887272 &&
    p.lo >= -887272 &&
    p.hi <= 887272 &&
    p.lo < p.hi &&
    p.lo % 60 === 0 &&
    p.hi % 60 === 0 &&
    amounts.every((k) => typeof p[k] === 'bigint' && p[k] >= 0n && p[k] <= MAX)
  )
}

export async function readStrategy(api: Gno, id: string) {
  if (api.version !== 'v11') throw Error('Strategy tracking requires Funnel v11.')
  if (!validID(id)) throw Error('Enter a positive strategy ID.')
  const mint = decodeMint(id, await api.values(api.contract.realm + '.GetStrategy(' + id + ')'))
  const rows = await Promise.all(
    mint.positions.map(async (row) => {
      try {
        const p = await api.position(row.id)
        check(
          p.network === api.network &&
            p.version === api.version &&
            p.id === row.id &&
            p.lo === row.lo &&
            p.hi === row.hi &&
            validHolding(p),
        )
        return { ...row, status: 'open' as const, p }
      } catch (e) {
        api.signal?.throwIfAborted()
        const status = e instanceof Error && e.message === 'Closed position' ? 'closed' : 'unknown'
        return { ...row, status, p: undefined }
      }
    }),
  )
  const open = rows.flatMap((row) => (row.p ? [row.p] : []))
  const closed = rows.filter((row) => row.status === 'closed').length
  const unknown = rows.length - open.length - closed
  // Individual latest-state reads may straddle a price move. Avoid presenting
  // incomplete sums or two different ranges as active at the same time.
  const moved = open.some((p) => p.tick !== open[0].tick || p.price !== open[0].price)
  const sum = (key: (typeof amounts)[number]) => open.reduce((n, p) => n + p[key], 0n)
  const totals =
    unknown || moved
      ? undefined
      : {
          active: open.filter((p) => containsSpot(p, p.tick)).length,
          x: sum('x'),
          y: sum('y'),
          f0: sum('f0'),
          f1: sum('f1'),
        }
  return { mint, rows, open: open.length, closed, unknown, totals }
}

export const signedAmount = (n: bigint) => (n < 0n ? '−' + fmt(-n) : (n > 0n ? '+' : '') + fmt(n))

type Snapshot = Pick<Holding, 'owner' | 'lo' | 'hi' | 'tick' | 'x' | 'y' | 'f0' | 'f1'> & {
  at: number
}
function previous(raw: string | null, now: number): Snapshot | undefined {
  if (!raw || raw.length > 512) return
  try {
    const v = JSON.parse(raw)
    if (
      !Number.isSafeInteger(v.at) ||
      v.at <= 0 ||
      v.at > now ||
      !amounts.every(
        (k) => typeof v[k] === 'string' && /^\d{1,19}$/.test(v[k]) && BigInt(v[k]) <= MAX,
      ) ||
      !Number.isInteger(v.tick) ||
      Math.abs(v.tick) > 887272
    )
      return
    return { ...v, x: BigInt(v.x), y: BigInt(v.y), f0: BigInt(v.f0), f1: BigInt(v.f1) }
  } catch {
    return
  }
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
type PositionRef = Pick<Holding, 'id' | 'network' | 'version'>
const positionKey = (viewer: string, p: PositionRef) =>
  ['funnel-visit-1', p.network, p.version, viewer, p.id].join('/')

// Keep a fixed baseline for this page load, including repeated refreshes,
// remounts and the same NFT appearing in both a card and a strategy.
export function visits(storage: () => Store) {
  const baseline = new Map<string, Snapshot | undefined>()
  return {
    forget(viewer: string, p: PositionRef) {
      const key = positionKey(viewer, p)
      baseline.delete(key)
      try {
        storage().removeItem(key)
      } catch {}
    },
    record(viewer: string, p: Holding, at = Date.now()) {
      if (!validHolding(p) || (viewer && !validAddress(viewer))) return
      const key = positionKey(viewer, p)
      const { owner, tick, lo, hi, x, y, f0, f1 } = p
      try {
        const store = storage()
        if (!baseline.has(key)) baseline.set(key, previous(store.getItem(key), at))
        store.setItem(
          key,
          JSON.stringify({
            at,
            owner,
            tick,
            lo,
            hi,
            x: String(x),
            y: String(y),
            f0: String(f0),
            f1: String(f1),
          }),
        )
      } catch {
        return
      }
      const old = baseline.get(key)
      if (!old || old.owner !== owner || old.lo !== lo || old.hi !== hi) {
        baseline.set(key, undefined)
        return { saved: true }
      }
      const active = containsSpot(p, tick)
      return {
        saved: true,
        delta: {
          at: old.at,
          x: x - old.x,
          y: y - old.y,
          f0: f0 - old.f0,
          f1: f1 - old.f1,
          active,
          crossed: active !== containsSpot(old, old.tick),
        },
      }
    },
  }
}

export const positionVisits = visits(() => localStorage)
