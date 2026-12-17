import { useEffect, useState } from 'react'
import { price, type Market } from './math'
import { poolPrice, type Network } from './sdk'
import { cachedDepth, recentDepth, depthKey } from './depthData'
import './depth.css'

const format = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 4 })
type Params = { market: Market; network: Network }
export function Depth(props: Params) {
  return <DepthPlot key={depthKey(props.network, props.market)} {...props} />
}
function DepthPlot({ market, network }: Params) {
  const [data, setData] = useState(() => recentDepth(network, market))
  const [error, fail] = useState(false)
  const [attempt, retry] = useState(0)
  const [selected, select] = useState<number>()
  useEffect(() => {
    let active = true
    cachedDepth(network, market).promise.then(
      (d) => {
        if (active) setData(d)
      },
      () => {
        if (active) fail(true)
      },
    )
    return () => {
      active = false
    }
  }, [attempt])
  if (!data)
    return (
      <div className="depth-wait" role="status">
        {error ? (
          <>
            <span>Pool depth unavailable</span>
            <button
              className="outline"
              onClick={() => {
                fail(false)
                retry((x) => x + 1)
              }}
            >
              Retry
            </button>
          </>
        ) : (
          <>
            <span className="depth-progress" aria-hidden />
            Reading pool liquidity…
          </>
        )}
      </div>
    )
  const max = Math.max(1, ...data.map((d) => Number(d.liquidity)))
  const spot = data.findIndex((x) => x.tick === market.tick)
  const current = selected ?? spot
  const focus = data[current]
  const px = current === spot ? poolPrice(market) : price(focus.tick)
  return (
    <div className="depth">
      <div className="row wrap depth-label">
        <div>
          <small>{current === spot ? 'Active liquidity' : 'Liquidity at price'}</small>
          <strong>
            {focus.liquidity.toLocaleString('en-US')} <small>L</small>
          </strong>
        </div>
        <div>
          <small>{current === spot ? 'Spot price' : 'Selected price'}</small>
          <strong>
            {format(px)} <small>GNS</small>
          </strong>
        </div>
      </div>
      <div className="depth-plot" onPointerLeave={() => select(undefined)}>
        {data.map((d, i) => (
          <i
            key={i}
            className={i === current ? 'highlight' : i < spot ? 'lower' : ''}
            style={{ height: (100 * Number(d.liquidity)) / max + '%' }}
          />
        ))}
        <div className="spot-guide" style={{ left: (100 * (spot + 0.5)) / data.length + '%' }}>
          <span>Spot</span>
        </div>
        <input
          type="range"
          min="0"
          max={data.length - 1}
          value={current}
          aria-label="Inspect pool liquidity"
          aria-valuetext={format(px) + ' GNS, ' + focus.liquidity + ' liquidity'}
          onChange={(e) => select(+e.target.value)}
          onBlur={() => select(undefined)}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            select(
              Math.max(
                0,
                Math.min(data.length - 1, Math.floor((data.length * (e.clientX - r.left)) / r.width)),
              ),
            )
          }}
        />
      </div>
      <div className="row depth-limits">
        <span>{format(price(data[0].tick))}</span>GNS per wugnot
        <span>{format(price(data.at(-1)!.tick))}</span>
      </div>
    </div>
  )
}
