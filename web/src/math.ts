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
  if (
    ![lo, hi, step, count].every(Number.isInteger) ||
    count < 1 ||
    step <= 0 ||
    !Number.isInteger(n) ||
    n < count ||
    lo % step ||
    hi % step ||
    lo < -887272 ||
    hi > 887272
  )
    throw Error('Widen the price range to fit the selected blocks.')
  return Array.from({ length: count + 1 }, (_, i) => lo + step * Math.round((i * n) / count))
}
// GnoSwap gnsmath/v1 TickMathGetSqrtRatioAtTick uses rounded Q128.128
// multipliers. A different intermediate precision changes extreme ticks.
const tickFactors = [
  0xfffcb933bd6fad37aa2d162d1a594001n,
  0xfff97272373d413259a46990580e213an,
  0xfff2e50f5f656932ef12357cf3c7fdccn,
  0xffe5caca7e10e4e61c3624eaa0941cd0n,
  0xffcb9843d60f6159c9db58835c926644n,
  0xff973b41fa98c081472e6896dfb254c0n,
  0xff2ea16466c96a3843ec78b326b52861n,
  0xfe5dee046a99a2a811c461f1969c3053n,
  0xfcbe86c7900a88aedcffc83b479aa3a4n,
  0xf987a7253ac413176f2b074cf7815e54n,
  0xf3392b0822b70005940c7a398e4b70f3n,
  0xe7159475a2c29b7443b29c7fa6e889d9n,
  0xd097f3bdfd2022b8845ad8f792aa5825n,
  0xa9f746462d870fdf8a65dc1f90e061e5n,
  0x70d869a156d2a1b890bb3df62baf32f7n,
  0x31be135f97d08fd981231505542fcfa6n,
  0x9aa508b5b7a84e1c677de54f3e99bc9n,
  0x5d6af8dedb81196699c329225ee604n,
  0x2216e584f5fa1ea926041bedfe98n,
  0x48a170391f7dc42444e8fa2n,
]
export function sqrtTick(t: number) {
  if (!Number.isInteger(t) || Math.abs(t) > 887272) throw Error('Tick out of range.')
  let result = 1n << 128n
  for (let i = 0; i < tickFactors.length; i++)
    if (Math.abs(t) & (1 << i)) result = (result * tickFactors[i]) >> 128n
  if (t > 0) result = ((1n << 256n) - 1n) / result
  return (result + 0xffffffffn) >> 32n
}

export const roundUp = (n: bigint, d: bigint) => (n + d - 1n) / d

// GetLiquidityForAmounts floors liquidity, then Mint rounds both positive
// reserve deltas up. The input sqrt price can still move before execution.
export function mintAmounts(r: Band, s: bigint) {
  const a = sqrtTick(r.lo),
    b = sqrtTick(r.hi)
  const mid = s < a ? a : s > b ? b : s
  const lx = mid === b ? 0n : (r.x * ((mid * b) / Q)) / (b - mid)
  const ly = mid === a ? 0n : (r.y * Q) / (mid - a)
  const liq = mid === a ? lx : mid === b ? ly : lx < ly ? lx : ly
  const usedX = roundUp(liq * Q * (b - mid), b * mid)
  const usedY = roundUp(liq * (mid - a), Q)
  return { liq, refundX: r.x - usedX, refundY: r.y - usedY }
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
// Display only. Never use a spot estimate to build or authorize a transaction.
export function modelBands(m: Market, weights: number[], amount: bigint, input: number): Band[] {
  if (!amount || !weights.some(Boolean)) return []
  return allocate(m, weights, amount, !!input).map((r) => ({
    ...r,
    x: input ? r.out : r.x,
    y: input ? r.y : r.out,
  }))
}
export function scenario(bands: Band[], p: number, move: number) {
  const next = p * (1 + move / 100)
  const activeIndices: number[] = []
  let token0 = 0,
    token1 = 0,
    hold = 0,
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
    token0 += L * x1
    token1 += L * y1
    if (capital > 0 && next >= price(r.lo) && next < price(r.hi)) {
      active += capital
      activeIndices.push(r.index)
    }
  }
  return {
    value,
    hold,
    active,
    next,
    activeIndices,
    token0,
    token1,
    il: hold ? (value / hold - 1) * 100 : 0,
  }
}
