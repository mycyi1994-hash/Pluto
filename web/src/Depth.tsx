import { useEffect, useMemo, useState } from 'react'
import { price, type Market } from './math'
import { poolPrice, type Network } from './sdk'
import { cachedDepth, recentDepth, depthKey, depthScale } from './depthData'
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
  const [log, setLog] = useState<boolean>()
  const [selected, select] = useState<number>()
  const scale = useMemo(() => data && depthScale(data, log), [data, log])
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
  if (!data || !scale)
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
      <div className="depth-chart">
        <div className="scale-choice" role="group" aria-label="Liquidity scale">
          <button onClick={() => setLog(false)} aria-pressed={!scale.log}>
            Linear
          </button>
          <button onClick={() => setLog(true)} aria-pressed={scale.log}>
            Log
          </button>
        </div>
        {scale.log && (
          <div className="depth-ticks" aria-hidden>
            {scale.axis.map((n) => (
              <span
                key={n}
                style={{ bottom: (100 * (n - scale.bottom)) / (scale.top - scale.bottom) + '%' }}
              >
                10<sup>{n}</sup>
              </span>
            ))}
          </div>
        )}
        <div
          className={'depth-plot' + (scale.log ? ' logarithmic' : '')}
          onPointerLeave={() => select(undefined)}
        >
          {scale.log &&
            scale.axis.map((n) => (
              <span
                key={'line' + n}
                className="depth-line"
                aria-hidden
                style={{ bottom: (100 * (n - scale.bottom)) / (scale.top - scale.bottom) + '%' }}
              />
            ))}
          {data.map((d, i) => (
            <i
              key={i}
              className={i === current ? 'highlight' : i < spot ? 'lower' : ''}
              style={{ height: scale.heights[i] + '%', animationDelay: Math.abs(spot - i) * 4 + 'ms' }}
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
      </div>
      <div className="row depth-limits">
        <span>{format(price(data[0].tick))}</span>GNS per wugnot
        <span>{format(price(data.at(-1)!.tick))}</span>
      </div>
    </div>
  )
}
