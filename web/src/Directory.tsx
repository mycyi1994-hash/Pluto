import { useState } from 'react'
import { ChevronDown, Layers3, Search } from 'lucide-react'
import { Gno, pool, type Network } from './sdk'
import { price } from './math'
import { useRead } from './Studio'
import { directory, poolWindow, type Listing } from './directory'

function Window({
  listing,
  network,
  epoch,
}: {
  listing: Listing
  network: Network
  epoch: number
}) {
  const [retry, reload] = useState(0)
  const { data, error } = useRead(
    (sig) => poolWindow(new Gno(network, sig), listing),
    [network, epoch, retry, listing.path].join('/'),
  )
  if (!data)
    return (
      <div className="pool-scan" role="status">
        {error ? (
          <button onClick={() => reload(retry + 1)}>Depth unavailable · Retry</button>
        ) : (
          'Reading pool depth…'
        )}
      </div>
    )
  const max = Math.max(...data.samples.map((r) => Number(r.liquidity)), 1)
  const spot = data.samples.find((r) => r.tick === data.tick)!
  const fmt = (v: number) => Number(price(v).toPrecision(5))
  return (
    <div className="pool-scan">
      <div className="row wrap">
        <b>
          {listing.quote} per {listing.base}
        </b>
        <span>Active liquidity · {spot.liquidity.toLocaleString('en-US')} L</span>
      </div>
      <div className="depth-bars" role="img" aria-label="Liquidity near the current price">
        {data.samples.map(({ liquidity, tick }, i) => (
          <i
            key={i}
            title={fmt(tick) + ' · ' + liquidity.toString() + ' L'}
            data-spot={tick === data.tick}
            style={{
              height: Math.max(2, (Number(liquidity) / max) * 100) + '%',
              opacity: liquidity ? 1 : 0.18,
            }}
          />
        ))}
      </div>
      <div className="row">
        <span>{fmt(data.lower)}</span>
        <b>Tick {data.tick}</b>
        <span>{fmt(data.upper)}</span>
      </div>
    </div>
  )
}

export function Directory({
  network,
  epoch,
  refresh,
}: {
  network: Network
  epoch: number
  refresh: () => void
}) {
  const { data, error } = useRead(
    (signal) => directory(new Gno(network, signal)),
    network + '/' + epoch,
  )
  const [query, search] = useState('')
  const [selected, select] = useState('')
  const visible = data?.filter((x) =>
    (x.base + ' / ' + x.quote + ' ' + x.fee / 10000 + '%')
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  )
  return (
    <details
      className="card directory"
      onToggle={(e) => {
        if (!e.currentTarget.open) select('')
      }}
    >
      <summary>
        <Layers3 size={19} />
        Explore pools <span>{data ? data.length + ' pools' : network}</span>
        <ChevronDown size={17} />
      </summary>
      {error ? (
        <button className="link" onClick={refresh}>
          Pool list unavailable · Retry
        </button>
      ) : !data ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="row wrap">
            <label>
              <Search size={16} />
              <input
                type="search"
                aria-label="Find a pool"
                placeholder="Token or fee tier"
                value={query}
                onChange={(e) => {
                  search(e.target.value)
                  select('')
                }}
              />
            </label>
            <span>Studio execution · wugnot / GNS 0.30% only</span>
          </div>
          <div className="pool-list">
            {!visible?.length && <p>No matching pools</p>}
            {visible?.map((item, i) => {
              const active = !!item.path && item.path === selected
              return (
                <div key={item.path ?? i}>
                  <button
                    disabled={!item.path}
                    aria-expanded={active}
                    onClick={() => select(active ? '' : item.path!)}
                  >
                    <span>
                      <b>
                        {item.base} / {item.quote}
                      </b>{' '}
                      {item.fee / 10000}%
                    </span>
                    <span>
                      {item.spot ? '≈ ' + item.spot + ' ' + item.quote : 'No liquidity in range'}
                    </span>
                    <span title="Active liquidity in pool units">
                      {item.liquidity
                        ? Number(item.liquidity).toLocaleString('en-US', {
                            notation: 'compact',
                            maximumFractionDigits: 2,
                          }) + ' L'
                        : ''}
                    </span>
                    <span data-studio={item.path === pool}>
                      {item.path === pool ? 'Studio' : 'View only'}
                      <ChevronDown size={16} />
                    </span>
                  </button>
                  {active && <Window listing={item} network={network} epoch={epoch} />}
                </div>
              )
            })}
          </div>
        </>
      )}
    </details>
  )
}
