import { price, type Band } from './math'

export function tokenShare(x: bigint, y: bigint, spot: number) {
  const base = Number(x) * spot
  return base + Number(y) > 0 ? (base / (base + Number(y))) * 100 : 0
}

// Use the chain's tick at the lower-inclusive, upper-exclusive boundary.
export const containsSpot = (band: Pick<Band, 'lo' | 'hi'>, tick: number) =>
  band.lo <= tick && tick < band.hi
export const weightPct = (amount: bigint, total: bigint) =>
  total ? (Number(amount) / Number(total)) * 100 : 0
export function priceLabel(tick: number) {
  const p = price(tick)
  if (p < 0.0001 || p >= 1e6) return p.toExponential(2)
  return p.toLocaleString('en-US', { maximumFractionDigits: p < 0.1 ? 6 : 4 })
}
export function scaleFor(tick: number, bands: Pick<Band, 'lo' | 'hi'>[]) {
  const lo = Math.min(tick, ...bands.map((r) => r.lo))
  const hi = Math.max(tick, ...bands.map((r) => r.hi))
  const pad = (hi - lo) * 0.06
  return (v: number) => (100 * (v - lo + pad)) / (hi - lo + 2 * pad)
}
