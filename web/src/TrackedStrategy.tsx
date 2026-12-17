import { useEffect, useState } from 'react'
import { ArrowUpRight, ChevronUp, EyeOff, Plus, RefreshCw, Undo2 } from 'lucide-react'
import { PositionGuide } from './Release'
import { short } from './Assets'
import { useRead } from './Studio'
import { containsSpot } from './allocation'
import { fmt } from './math'
import { Gno, labels, networks, validID, type Holding, type Network } from './sdk'
import { positionVisits, readStrategy, signedAmount } from './tracking'
import './tracking.css'

const tokens = (x: bigint, y: bigint, format = fmt) => format(x) + ' wugnot · ' + format(y) + ' GNS'

export function VisitChanges({ p, viewer }: { p: Holding; viewer: string }) {
  const [visit, setVisit] = useState<ReturnType<typeof positionVisits.record>>()
  useEffect(() => setVisit(positionVisits.record(viewer, p)), [viewer, p])
  if (!visit) return null
  const d = visit.delta
  if (!d) return <div className="visit-note">Snapshot saved on this device.</div>
  const date = new Date(d.at)
  return (
    <div className="visit-changes">
      <div>
        <b>Since last visit</b>
        <time dateTime={date.toISOString()}>
          {date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
        </time>
      </div>
      <div>
        Principal
        <b>{d.x || d.y ? tokens(d.x, d.y, signedAmount) : 'Unchanged'}</b>
      </div>
      <div>
        Unclaimed fees
        <b>{d.f0 || d.f1 ? tokens(d.f0, d.f1, signedAmount) : 'Unchanged'}</b>
      </div>
      <div>
        Range
        <b className={d.crossed ? (d.active ? 'entered' : 'left') : ''}>
          {d.crossed
            ? d.active
              ? 'Entered range'
              : 'Left range'
            : d.active
              ? 'Still in range'
              : 'Still out of range'}
        </b>
      </div>
    </div>
  )
}

type Props = {
  network: Network
  owner: string
  epoch: number
  add: (id: string) => void
}

function StrategyResult({
  data,
  add,
  network,
  owner,
}: Omit<Props, 'epoch'> & { data: Awaited<ReturnType<typeof readStrategy>> }) {
  const { mint, rows, open, closed, unknown, totals } = data
  const asset = labels[mint.input]
  const [added, setAdded] = useState('')
  return (
    <article aria-label={'Strategy #' + mint.id} className="strategy-result">
      <div className="row wrap">
        <h3>
          <a
            href={networks[network].home + ':strategy?id=' + mint.id}
            rel="noreferrer"
            target="_blank"
          >
            Strategy #{mint.id} <ArrowUpRight size={17} />
          </a>
        </h3>
        <strong>
          {open} open · {closed} closed
          {unknown ? ' · ' + unknown + ' unavailable' : null}
          {totals && open > 0 && <> · {totals.active} in range</>}
        </strong>
      </div>
      <p>
        Original deposit{' '}
        <b>
          {fmt(mint.amount)} {asset}
        </b>{' '}
        · {mint.band ? '±' + mint.band / 100 + '%' : 'Full range'} · Weights{' '}
        {mint.weights.join(' ∶ ')}
        {' · '}Minted by <span title={mint.owner}>{short(mint.owner)}</span> at block {mint.height}
      </p>
      {totals ? (
        open > 0 ? (
          <div className="tracking-totals">
            <div>
              Principal · all open NFTs<b>{tokens(totals.x, totals.y)}</b>
            </div>
            <div>
              Unclaimed fees<b>{tokens(totals.f0, totals.f1)}</b>
            </div>
          </div>
        ) : null
      ) : (
        <p className="tracking-issue" role="status">
          {unknown
            ? 'Some positions could not be verified.'
            : 'The pool price changed during this check.'}{' '}
          Refresh to see totals.
        </p>
      )}
      <ul className="strategy-nfts">
        {rows.map(({ id, p, status, lo, hi, budget }) => (
          <li key={id}>
            <div className="strategy-nft">
              <b>NFT #{id}</b>
              <span>
                Ticks {lo} → {hi}
              </span>
              <span>
                Initial {fmt(budget)} {asset}
              </span>
              {p ? (
                <>
                  <span title={p.owner}>
                    {p.owner !== mint.owner ? 'Transferred to ' : 'Owner '}
                    {short(p.owner)}
                  </span>
                  <b className={containsSpot(p, p.tick) ? 'entered' : 'left'}>
                    {containsSpot(p, p.tick) ? 'In range' : 'Out of range'}
                  </b>
                  <button
                    className="outline"
                    onClick={() => {
                      add(id)
                      setAdded(id)
                    }}
                    aria-label={'Track NFT #' + id}
                  >
                    Track NFT <Plus size={15} />
                  </button>
                </>
              ) : (
                <b className={'nft-status ' + status}>
                  {status === 'closed' ? 'Closed' : 'Unavailable'}
                </b>
              )}
            </div>
            {p && (
              <>
                <div className="nft-tokens">
                  <span>
                    Principal <b>{tokens(p.x, p.y)}</b>
                  </span>
                  <span>
                    Unclaimed fees <b>{tokens(p.f0, p.f1)}</b>
                  </span>
                </div>
                {added === id && <p role="status">Added NFT #{id} to the positions below.</p>}
                <VisitChanges p={p} viewer={owner} />
              </>
            )}
          </li>
        ))}
      </ul>
    </article>
  )
}

function savedID(key: string) {
  try {
    const saved = localStorage.getItem(key)
    if (saved && validID(saved)) return saved
  } catch {}
  return ''
}

type LookupProps = Props & {
  refresh: () => void
  example: boolean
  manual: string
  edit: (value: string) => void
  proof: () => void
  selectDemo: (network: Network) => void
}

export function TrackedStrategy({
  network,
  owner,
  epoch,
  add,
  refresh,
  example,
  manual,
  edit,
  proof,
  selectDemo,
}: LookupProps) {
  const { version } = networks[network]
  const enabled = version === 'v11'
  const key = ['funnel-tracked-strategy', network, version, owner].join('/')
  const [id, select] = useState(() => (enabled ? savedID(key) : ''))
  const [hidden, hide] = useState('')
  const [expanded, expand] = useState(false)
  const [strategy, chooseStrategy] = useState(false)
  const [retry, reload] = useState(0)
  const [localError, setLocalError] = useState('')
  const { data, error } = useRead(
    (signal) => readStrategy(new Gno(network, signal), id),
    [key, id, epoch, retry].join('/'),
    0,
    !!id && enabled,
  )
  useEffect(() => {
    if (!data) return
    try {
      localStorage.setItem(key, data.mint.id)
      setLocalError('')
    } catch {
      setLocalError('This browser could not save the strategy ID.')
    }
  }, [key, data])
  const view = (next: string) => {
    hide('')
    select(next)
    reload((n) => n + 1)
    edit('')
    expand(false)
  }
  return (
    <>
      <div className="portfolio-heading">
        <div>
          <h1>
            Positions<span>.</span>
          </h1>
          <p>
            {network} · {example ? 'Demo portfolio' : owner ? short(owner) : 'Liquidity and fees'}
          </p>
        </div>
        <div className="portfolio-actions">
          <button
            className="outline"
            aria-expanded={expanded}
            aria-controls="portfolio-lookup"
            onClick={() => {
              edit('')
              expand(!expanded)
            }}
          >
            {expanded ? <ChevronUp size={17} /> : <Plus size={17} />}
            Find positions
          </button>
          <button className="icon" aria-label="Refresh positions" onClick={refresh}>
            <RefreshCw size={16} />
          </button>
        </div>
      </div>
      {expanded && (
        <form
          className="portfolio-lookup"
          id="portfolio-lookup"
          onSubmit={(e) => {
            e.preventDefault()
            if (!validID(manual)) return
            if (strategy) view(manual)
            else {
              add(manual)
              expand(false)
            }
          }}
        >
          {enabled && (
            <div className="seg" role="group" aria-label="Lookup type">
              <button type="button" aria-pressed={!strategy} onClick={() => chooseStrategy(false)}>
                NFT
              </button>
              <button type="button" aria-pressed={strategy} onClick={() => chooseStrategy(true)}>
                Strategy
              </button>
            </div>
          )}
          <div className="portfolio-entry">
            <input
              autoFocus
              id="lookup-id"
              inputMode="numeric"
              className="text"
              aria-label={strategy ? 'Strategy ID' : 'Position ID'}
              placeholder={strategy ? 'Strategy ID' : 'NFT ID'}
              maxLength={20}
              value={manual}
              onChange={(e) => edit(e.target.value.trim())}
            />
            <button className="outline" disabled={!validID(manual)}>
              {strategy ? 'View strategy' : 'View NFT'}
            </button>
          </div>
        </form>
      )}
      <PositionGuide
        network={network}
        proof={proof}
        select={selectDemo}
        example={example}
        demo={example || !owner}
        view={enabled && id !== '1' ? () => view('1') : undefined}
      />
      {localError && <p role="status">{localError}</p>}
      {id && (
        <section className="tracked-strategy card" aria-label="On-chain strategy">
          <div className="tracking-tools">
            <span role="status">
              {data
                ? 'NFTs from one deposit'
                : error
                  ? 'Could not load strategy #' + id + '. Check the ID or retry.'
                  : 'Checking strategy #' + id + '…'}
            </span>
            <button
              className="icon"
              aria-label="Refresh strategy"
              onClick={() => reload((n) => n + 1)}
            >
              <RefreshCw size={15} />
            </button>
            <button
              className="position-hide"
              aria-label={'Hide strategy #' + id}
              onClick={() => {
                hide(id)
                select('')
                try {
                  localStorage.removeItem(key)
                  setLocalError('')
                } catch {
                  setLocalError('Could not remove the stored ID.')
                }
              }}
            >
              <EyeOff size={15} />
              Hide
            </button>
          </div>
          {data && <StrategyResult {...{ data, add, network, owner }} />}
        </section>
      )}
      {hidden && (
        <div role="status" className="undo-position strategy-hidden">
          Strategy #{hidden} hidden
          <button onClick={() => view(hidden)}>
            <Undo2 size={16} />
            Undo
          </button>
        </div>
      )}
    </>
  )
}
