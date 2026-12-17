import { num } from './Assets'
import { price } from './math'
import { scaleFor, priceLabel } from './allocation'

type Interval = { lo: number; hi: number }
export function RangeScale({
  band,
  tick,
  spot,
  next,
}: {
  band: Interval
  tick: number
  spot: number
  next?: Interval
}) {
  const bands = next ? [band, next] : [band]
  const at = scaleFor(tick, bands)
  const full = band.lo === -887220 && band.hi === 887220
  const percent = (t: number) => {
    const diff = (price(t) / spot - 1) * 100
    return (diff > 0 ? '+' : '') + (diff > 1e6 ? diff.toExponential(2) : num(diff, 2)) + '%'
  }
  return (
    <div className={'range-scale' + (next ? ' dual-scale' : '')}>
      <div className="range-cap">
        <span>{next ? 'Range comparison' : full ? 'Full range' : 'Price range'}</span>
        <span>
          Spot <b>{num(spot)} GNS</b>
        </span>
      </div>
      {bands.map((r, i) => (
        <div className="range-line" key={i}>
          {next && <span className="range-kind">{i ? 'New' : 'Current'}</span>}
          <div className="range-endpoints">
            <b>{priceLabel(r.lo)}</b>
            <b>{priceLabel(r.hi)}</b>
          </div>
          <div className="range-track" aria-hidden>
            <span style={{ left: at(r.lo) + '%', width: at(r.hi) - at(r.lo) + '%' }} />
            <i style={{ left: at(tick) + '%' }} />
          </div>
          {!next && !full && (
            <div className="range-endpoints relative-price">
              <span>{percent(r.lo)}</span>
              <span>vs spot</span>
              <span>{percent(r.hi)}</span>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
