// Amounts are integer micro-units. Floating point is confined to display and scenario estimates.
export const Q = 1n << 96n,
  SCALE = 1000000n,
  MAX = (1n << 63n) - 1n
export function units(text: string) {
  if (!/^\d{1,13}(?:\.\d{0,6})?$/.test(text)) return 0n
  const [a, b = ''] = text.split('.'),
    n = BigInt(a + b.padEnd(6, '0'))
  return n <= MAX ? n : 0n
}
export const fmt = (n: bigint) =>
  String(n / SCALE) + ('.' + String(n % SCALE).padStart(6, '0')).replace(/\.?0+$/, '')
export const price = (tick: number) => 1.0001 ** tick
export const net = (n: bigint, bps: number) => (n * BigInt(10000 - bps)) / 10000n
export const ratio = (a: bigint, b: bigint) => (b ? Number((a * 1000000n) / b) / 1e6 : 0)
export const shapes = ['Spot', 'Curve', 'Bid-Ask', 'Custom'] as const
export function preset(kind: string, n = 9) {
  return Array.from({ length: n }, (_, i) => {
    const x = Math.abs((2 * i) / (n - 1) - 1)
    return kind === 'Spot'
      ? 70
      : kind === 'Bid-Ask'
        ? Math.round(12 + 84 * x * x)
        : Math.round(96 * Math.exp(-2.3 * x * x))
  })
}
export function draw(weights: number[], from: number, to: number, h: number, mirror: boolean) {
  const copy = weights.slice()
  for (let i = Math.min(from, to); i <= Math.max(from, to); i++) {
    copy[i] = Math.max(0, Math.min(100, Math.round(h)))
    if (mirror) copy[copy.length - 1 - i] = copy[i]
  }
  return copy
}
// Largest remainder apportionment. Zero-weight bands never receive dust.
export function split(total: bigint, weights: bigint[]) {
  const sum = weights.reduce((a, b) => a + b, 0n)
  if (!sum || total < 0n || weights.some((x) => x < 0n)) throw Error('Draw at least one block.')
  const values = weights.map((w) => (total * w) / sum)
  const rem = weights.map((w, i) => ({ i, r: (total * w) % sum })).sort((a, b) => Number(b.r - a.r))
  const dust = Number(total - values.reduce((a, b) => a + b, 0n))
  for (let j = 0; j < dust; j++) values[rem[j].i]++
  return values
}
export interface Market {
  tick: number
  sqrt: bigint
  lower: number
  upper: number
  spacing: number
  fee: bigint
  swap: bigint
  spot: bigint
}
export type Band = { lo: number; hi: number; amount: bigint; x: bigint; y: bigint; index: number }
export function boundaries(lo: number, hi: number, step: number, count: number) {
  const n = (hi - lo) / step
  if (!Number.isInteger(n) || n < count || lo % step || hi % step || lo < -887272 || hi > 887272)
    throw Error('Widen the price range to fit the selected blocks.')
  return Array.from({ length: count + 1 }, (_, i) => lo + step * Math.round((i * n) / count))
}
// sqrt(1.0001)^tick in Q96, exponentiating in Q192 to keep precision.
export function sqrtTick(t: number) {
  let x = 6277415582627465222980879537863866035143131484452495518431n
  const scale = Q * Q
  let result = scale
  for (let i = Math.abs(t); i; i >>= 1) {
    if (i & 1) result = (result * x) / scale
    x = (x * x) / scale
  }
  return ((t < 0 ? (scale * scale) / result : result) + Q - 1n) / Q
}
export function quoteAt(s: bigint, amount: bigint, reverse: boolean, fee: bigint) {
  const n = (amount * (SCALE - fee)) / SCALE
  return reverse ? (((n * Q) / s) * Q) / s : (((n * s) / Q) * s) / Q
}
export function allocate(m: Market, weights: number[], total: bigint, reverse: boolean) {
  if (
    weights.length > 9 ||
    weights.some((x) => !Number.isInteger(x) || x < 0 || x > 100) ||
    total <= 0n ||
    total > MAX
  )
    throw Error('Invalid budget or blocks.')
  const bounds = boundaries(m.lower, m.upper, m.spacing, weights.length)
  const amounts = split(total, weights.map(BigInt))
  return amounts.flatMap((amount, i) => {
    if (!weights[i]) return []
    const lo = bounds[i],
      hi = bounds[i + 1],
      a = sqrtTick(lo),
      b = sqrtTick(hi),
      s = m.sqrt
    const mid = s < a ? a : s > b ? b : s
    // Proportional values of the two reserves at the pool price in token1.
    const v0 = ((b - mid) * s * s) / (b * mid),
      v1 = mid - a
    const need = reverse ? v0 : v1,
      keep = reverse ? v1 : v0
    const swap = (amount * need * SCALE) / (need * SCALE + keep * (SCALE - m.fee))
    const out = quoteAt(s, swap, reverse, m.fee)
    return [
      {
        lo,
        hi,
        amount,
        x: reverse ? swap : amount - swap,
        y: reverse ? amount - swap : swap,
        index: i,
        swap,
        out,
      },
    ]
  })
}
export function fund(rows: ReturnType<typeof allocate>, reverse: boolean, received: bigint) {
  const outs = received
    ? split(
        received,
        rows.map((r) => r.swap),
      )
    : rows.map(() => 0n)
  return rows.map((r, i) => ({ ...r, x: reverse ? outs[i] : r.x, y: reverse ? r.y : outs[i] }))
}
export function scenario(bands: Band[], p: number, move: number) {
  const next = p * (1 + move / 100)
  let hold = 0,
    value = 0,
    active = 0
  for (const r of bands) {
    const a = Math.sqrt(price(r.lo)),
      b = Math.sqrt(price(r.hi))
    const at = (px: number) => {
      const s = Math.max(a, Math.min(b, Math.sqrt(px)))
      return [1 / s - 1 / b, s - a]
    }
    const [x, y] = at(p),
      [x1, y1] = at(next)
    const capital = (Number(r.x) * p + Number(r.y)) / 1e6,
      L = capital / (x * p + y)
    hold += L * (x * next + y)
    value += L * (x1 * next + y1)
    if (next >= a * a && next < b * b) active += capital
  }
  return { value, hold, active, il: hold ? (value / hold - 1) * 100 : 0 }
}
