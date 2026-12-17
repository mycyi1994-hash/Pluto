import { Gno, pool } from './sdk'

export type Listing = {
  base: string
  quote: string
  fee: number
  path?: string
  spot?: string
  liquidity?: string
  tick?: number
}
const token = /^gno\.land\/r\/[a-zA-Z0-9_/-]{1,180}\.[a-zA-Z0-9_-]{1,32}$/

// v11 exposes this list via Render. Treat the contents as untrusted text,
// never HTML, links or transaction parameters. Reject partial snapshots.
export function parseDirectory(source: string) {
  const count = Number(/\*\*(\d+)\*\* pools/.exec(source)?.[1])
  const records: Listing[] = []
  for (const [, frame] of source.matchAll(/<gno-frame>([\s\S]*?)<\/gno-frame>/g)) {
    const pair = /\*\*([\w-]+) \/ ([\w-]+)\*\* · ([\d.]+)%/.exec(frame)
    if (!pair) continue
    const [, base, quote, tier] = pair
    const fee = Number(tier) * 10000
    if (![100, 500, 3000, 10000].includes(fee)) continue
    if (frame.includes('_No liquidity in range._')) {
      records.push({ base, quote, fee })
      continue
    }
    const raw = /:quote\?([^"]+)"/.exec(frame)?.[1]
    const stats = /Liquidity ([\d.e+-]+) · tick (-?\d+)/.exec(frame)
    const spot = /≈ \*\*([\d.e+-]+) /.exec(frame)?.[1]
    if (
      !raw ||
      !stats ||
      !spot ||
      !(Number(spot) > 0) ||
      !(Number(stats[1]) > 0) ||
      Math.abs(+stats[2]) > 887272
    )
      continue
    const params = new URLSearchParams(raw.replaceAll('&amp;', '&'))
    const keys = [params.get('in') ?? '', params.get('other') ?? ''].sort()
    if (
      !keys.every((k) => token.test(k)) ||
      !keys[0].endsWith('.' + base) ||
      !keys[1].endsWith('.' + quote) ||
      keys[0] === keys[1] ||
      params.get('fee') !== String(fee)
    )
      continue
    const path = keys.join(':') + ':' + fee
    records.push({ base, quote, fee, path, spot, liquidity: stats[1], tick: +stats[2] })
  }
  if (!count || count !== records.length || count > 500) throw Error('Pool list unavailable.')
  return records.sort((a, b) => Number(b.path === pool) - Number(a.path === pool))
}

export async function directory(api: Gno) {
  const bytes = await api.query(api.contract.realm + ':pools', 'vm/qrender')
  return parseDirectory(new TextDecoder().decode(Uint8Array.from(bytes, (c) => c.charCodeAt(0))))
}

export async function poolWindow(api: Gno, listing: Listing) {
  const { path, fee } = listing
  if (!path) throw Error('No liquidity in range.')
  const prefix = 'gno.land/r/gnoswap/pool.'
  const [[t], [s]] = await Promise.all([
    api.values(prefix + 'GetSlot0Tick(' + JSON.stringify(path) + ')'),
    api.values(prefix + 'GetFeeAmountTickSpacing(' + fee + ')'),
  ])
  const tick = Number(t),
    spacing = Number(s)
  if (!Number.isInteger(tick) || Math.abs(tick) > 887271 || ![1, 10, 60, 200].includes(spacing))
    throw Error('Invalid pool state.')
  const distance = Math.min(1000, 40 * spacing)
  const lower = Math.max(-887272, tick - distance),
    upper = Math.min(887272, tick + distance)
  const samples = await api.depth({ tick, spacing, lower, upper }, undefined, path)
  return { samples, tick, lower, upper }
}
