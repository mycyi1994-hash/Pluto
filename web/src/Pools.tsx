import {Directory} from './Directory'
import { ExternalLink, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { Gno, networks, tokens as assets, poolPrice, type Network } from './sdk'
import { num, Pair } from './Assets'
import { useRead } from './Studio'
import { Depth } from './Depth'
import { cachedDepth, warmWindow } from './depthData'
import { fmt } from './math'

export function Pools({
  network,
  epoch,
  refresh,
}: {
  network: Network
  epoch: number
  refresh: () => void
}) {
  const [width, zoom] = useState(1000)
  const balances = useRead((sig) => new Gno(network, sig).poolBalances(), [network, epoch].join('/'))
  const market = useRead(async (sig) => {
    const m = await new Gno(network, sig).market(0, 10000000n, width)
    if (!sig.aborted) cachedDepth(network, m)
    return m
  }, [network, epoch, width].join('/'))
  const query = new URLSearchParams({
    in: assets[0],
    other: assets[1],
    amount: '1000000',
    fee: '3000',
    range: String(width),
  })
  const m = market.data
  const chart = m ?? (!market.error && warmWindow(network, width))
  const tokens = balances.data
  const price = m ? poolPrice(m) : 0
  return (
    <div className="pools-page">
      <div className="row heading">
        <div>
          <h1>
            Pools<span>.</span>
          </h1>
          <p>GnoSwap on {network} · Pool balances and market depth</p>
        </div>
        <a
          className="outline"
          href={networks[network].home + ':quote?' + query}
          target="_blank"
          rel="noreferrer"
        >
          Quote 1 wugnot on gnoweb <ExternalLink size={15} />
        </a>
      </div>
      {networks[network].version==='v11' && <Directory key={network} network={network} epoch={epoch} refresh={refresh}/>}
      <section className="card pool-overview">
        <div className="row">
          <Pair />
          <button className="icon" aria-label="Refresh pool data" onClick={refresh}>
            <RefreshCw size={16} />
          </button>
        </div>
        <dl className="pool-stats">
          <div>
            <dt>Spot · GNS per wugnot</dt>
            <dd>{m ? num(price, 5) : market.error ? 'Unavailable' : '…'}</dd>
          </div>
          {['wugnot', 'GNS'].map((name, i) => (
            <div key={name}>
              <dt>{name} in pool</dt>
              <dd>
                {tokens
                  ? Number(fmt(tokens[i])).toLocaleString('en-US', { maximumFractionDigits: 6 })
                  : balances.error
                    ? 'Unavailable'
                    : '…'}
              </dd>
            </div>
          ))}
        </dl>
        <div className="row wrap">
          <h2>Liquidity by price</h2>
          <div className="seg ranges" role="group" aria-label="Pool depth window">
            {[500, 1000, 2000].map((w) => (
              <button key={w} aria-pressed={width === w} onClick={() => zoom(w)}>
                ±{w / 100}%
              </button>
            ))}
          </div>
        </div>
        {chart ? (
          <Depth market={chart} network={network} />
        ) : (
          <div className="depth-wait" role="status">
            {market.error ? (
              <>
                <span>Pool data unavailable</span>
                <button className="outline" onClick={refresh}>
                  Retry
                </button>
              </>
            ) : (
              'Reading pool price…'
            )}
          </div>
        )}
        <p className="pool-caption">
          Each bar shows the liquidity available at that price. Select a bar to inspect it. L is the
          pool’s liquidity unit.
        </p>
      </section>
    </div>
  )
}
