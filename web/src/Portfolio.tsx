import { useState, useCallback, useEffect } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  CirclePlay,
  RefreshCw,
  Search,
  Undo2,
  Wallet,
} from 'lucide-react'
import { type Shared, Slippage, useRead } from './Studio'
import {
  Gno,
  networks,
  exitManyCalls,
  manageCalls,
  validID,
  readError,
  type Network,
  type Holding,
} from './sdk'
import { short, num } from './Assets'
import { demoBuild } from './build'
import { PositionList } from './PositionCard'
import { StrategyCard } from './StrategyCard'
import {Lab} from './Lab'
import { DemoPortfolio } from './DemoPortfolio'
import { PositionGuide } from './Release'
import { type StrategyData } from './strategyData'
import { discoverStrategies } from './discovery'
import './portfolio-home.css'

type View = {
  owner: string
  example: boolean
  props: Shared
  ids: string[]
  exitID: string
  add: (id: string) => void
  excluded: string[]
  remove: (id: string) => void
  undo: () => void
  proof: () => void
  studio: () => void
  copy: (data: StrategyData) => void
  demo: () => void
  selectDemo: (network: Network) => void
}

function Welcome({ props, demo }: Pick<View, 'props' | 'demo'>) {
  return (
    <section className="portfolio-welcome">
      <div>
        <h2>Your liquidity in one place</h2>
        <p>See your Funnel strategies, track fees and withdraw all active ranges together.</p>
        <div className="controls wrap">
          <button className="primary" onClick={props.connect}>
            <Wallet size={18} />
            {demoBuild ? 'View address' : 'Connect Wallet'}
          </button>
          {!demoBuild && (
            <button className="outline" onClick={demo}>
              <CirclePlay size={17} />
              Try Demo
            </button>
          )}
        </div>
      </div>
      <svg viewBox="0 0 380 188" aria-hidden="true">
        <defs>
          <linearGradient id="portfolio-fill" x2="0" y2="1">
            <stop stopColor="#cbff38" />
            <stop offset="1" stopColor="#6a930a" stopOpacity=".16" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3].map((x) => (
          <path key={x} d={'M0 ' + (36 + 43 * x) + 'h380'} stroke="#35392e" strokeDasharray="3 5" />
        ))}
        {[20, 26, 33, 42, 57, 82, 112, 131, 114, 87, 69, 55, 44, 39, 36, 30].map((h, i) => (
          <rect
            key={i}
            x={7 + 23 * i}
            y={165 - h}
            width={18}
            height={h}
            rx="4"
            fill="url(#portfolio-fill)"
            opacity={i < 3 || i > 12 ? 0.32 : 1}
          />
        ))}
        <path d="M179 19v147" stroke="white" strokeDasharray="3 3" />
        <circle cx="179" cy="19" r="5" fill="white" />
      </svg>
    </section>
  )
}

export function Portfolio(view: View) {
  const { props, example, owner, studio, selectDemo, proof } = view
  const { network } = props
  const sample = example && !demoBuild && network === 'Mainnet'
  return (
    <div className="portfolio-page">
      {sample ? (
        <>
          <div className="portfolio-heading">
            <div>
              <h1>
                Positions<span>.</span>
              </h1>
            </div>
            <button className="outline" onClick={studio}>
              Open Studio <ArrowUpRight size={16} />
            </button>
          </div>
          <DemoPortfolio />
          <div className="sample-links">
            <Lab network={network} apply={view.copy} />
            <button className="link" onClick={proof}>
              Mainnet receipts <ArrowUpRight size={15} />
            </button>
            <button className="link" onClick={() => selectDemo('Onyx')}>
              Try Onyx position #51 <ArrowRight size={15} />
            </button>
          </div>
        </>
      ) : (
        <LivePortfolio {...view} />
      )}
    </div>
  )
}

// Slots are separate from manually inspected NFTs. Never render the same mint
// as both a strategy and a row of single positions, even during a refresh.
function LivePortfolio(view: View) {
  const {
    owner,
    props,
    ids,
    exitID,
    add,
    excluded,
    undo,
    remove,
    example,
    proof,
    studio,
    copy,
    selectDemo,
  } = view
  const { network, epoch, wallet, refresh, walletError, loadingWallet } = props
  const enabled = networks[network].version === 'v11'
  const [expanded, expand] = useState(false)
  const [strategy, chooseStrategy] = useState(false)
  const [manual, edit] = useState('')
  const [lookup, find] = useState('')
  const [inspected, inspect] = useState('')
  const [pages, more] = useState(1)
  const [showUnmatched, reveal] = useState(false)
  const { data, error } = useRead(
    async (signal) => {
      if (!wallet || !enabled || !wallet.ids.length)
        return { mints: [], incomplete: false, next: undefined }
      const api = new Gno(network, signal)
      const results = await discoverStrategies(api, owner, wallet.ids)
      for (let i = 1; i < pages && results.next; i++) {
        const older = await discoverStrategies(api, owner, wallet.ids, results.next)
        results.mints.push(...older.mints)
        results.next = older.next
        results.incomplete ||= older.incomplete
      }
      return results
    },
    [network, owner, epoch, wallet?.ids.join(','), pages].join('/'),
    0,
    !!wallet,
  )
  const fetching = loadingWallet || (!!wallet && !data && !error)
  const covered = new Set(data?.mints.flatMap((m) => m.positions.map((p) => p.id)))
  const remaining = ids.filter((i) => !covered.has(i))
  const pending = !!(data?.next || data?.incomplete || error)
  const groups = (data?.mints || []).map((m) => m.id)
  const manualGroup = lookup && !groups.includes(lookup)
  const onInspect = (id: string) => inspect(id)
  const showGroup = (id: string) => (
    <StrategyCard key={id} {...{ id, props, proof, copy, onInspect, exitID }} />
  )
  const empty = !ids.length && !excluded.length && !groups.length && !lookup
  return (
    <>
      <div className="portfolio-heading">
        <div>
          <h1>
            Positions<span>.</span>
          </h1>
          <p>
            {owner
              ? (props.watch ? 'Viewing ' : 'Your wallet · ') + short(owner) + ' · ' + network
              : 'Funnel · ' + network}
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
            <Search size={16} />
            Find positions
          </button>
          {(owner || !empty) && (
            <button className="icon" aria-label="Refresh positions" onClick={refresh}>
              <RefreshCw size={16} />
            </button>
          )}
        </div>
      </div>
      {expanded && (
        <form
          className="portfolio-lookup"
          id="portfolio-lookup"
          onSubmit={(e) => {
            e.preventDefault()
            if (!validID(manual)) return
            if (strategy) find(manual)
            else if (covered.has(manual)) inspect(manual)
            else add(manual)
            expand(false)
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
      {example && (
        <PositionGuide network={network} proof={proof} select={selectDemo} demo example />
      )}
      {walletError && (
        <div role="alert" className="warning row wrap">
          Could not load wallet.{' '}
          <button className="outline" onClick={refresh}>
            Retry
          </button>
        </div>
      )}
      {!owner && empty && <Welcome {...view} />}
      {owner && !walletError && !fetching && empty && (
        <div className="empty-positions">
          <h2>No Funnel positions yet</h2>
          <button className="link" onClick={studio}>
            Create a strategy <ArrowRight size={16} />
          </button>
        </div>
      )}
      {fetching && (
        <div role="status" className="position-pending">
          Reading positions…
        </div>
      )}
      {groups.map(showGroup)}
      {pending && (
        <div className="row wrap portfolio-more">
          {data?.next && (
            <button className="outline" onClick={() => more(pages + 1)}>
              Load older strategies
            </button>
          )}
          {(data?.incomplete || error) && (
            <button className="link" onClick={refresh}>
              Incomplete history · Retry
            </button>
          )}
          {!!remaining.length && (
            <button className="link" onClick={() => reveal(!showUnmatched)}>
              {showUnmatched ? 'Hide' : 'Inspect'} ungrouped positions
            </button>
          )}
        </div>
      )}
      {!fetching && (!pending || showUnmatched) && <Singles {...view} ids={remaining} />}
      {manualGroup && (
        <section className="portfolio-inspect">
          <button className="link" onClick={() => find('')}>
            Close strategy lookup
          </button>
          {showGroup(lookup)}
        </section>
      )}
      {inspected && (
        <Inspection id={inspected} props={props} owner={owner} close={() => inspect('')} />
      )}
      {excluded.length > 0 && (
        <div className="undo-position" role="status">
          Position #{excluded.at(-1)} hidden{' '}
          <button onClick={undo}>
            <Undo2 size={16} />
            Undo
          </button>
        </div>
      )}
    </>
  )
}
const ignore = () => {}
function Inspection({
  id,
  props,
  owner,
  close,
}: {
  id: string
  props: Shared
  owner: string
  close: () => void
}) {
  useEffect(() => {
    document.getElementById('inspected-position')?.scrollIntoView({ block: 'center' })
  }, [id])
  return (
    <section id="inspected-position" className="portfolio-inspect">
      <button className="link" onClick={close}>
        Close position details
      </button>
      <PositionList
        ids={[id]}
        viewer={owner}
        props={props}
        report={ignore}
        exitID=""
        remove={close}
      />
    </section>
  )
}

function Singles({ owner, props, ids, exitID, remove }: View) {
  const { network, epoch, wallet, slip, setSlip } = props
  const key = [owner, network, ids.join(',')].join('/')
  const bookKey = [key, epoch].join('/')
  const [holdings, setHoldings] = useState<{ key: string; items: Record<string, Holding> }>({
    key: '',
    items: {},
  })
  const report = useCallback(
    (p: Holding) => {
      setHoldings((old) => ({
        key: bookKey,
        items: { ...(old.key === bookKey ? old.items : {}), [p.id]: p },
      }))
    },
    [bookKey],
  )
  const mine =
    holdings.key === bookKey && owner
      ? ids.map((id) => holdings.items[id]).filter((p) => p && p.owner === owner)
      : []
  const [group, setGroup] = useState<string[]>([]),
    [batchError, batchFail] = useState(''),
    [loading, working] = useState(false)
  useEffect(() => {
    setGroup([])
    batchFail('')
  }, [key, epoch])
  const batch = async (action: 'ZapOut' | 'Compound') => {
    if (!wallet) return
    const at = Date.now()
    working(true)
    batchFail('')
    try {
      const api = new Gno(network)
      const positions = await Promise.all(group.map((id) => api.position(id)))
      const calls =
        action === 'ZapOut' && wallet.version === 'v11' && positions.length > 1
          ? exitManyCalls(positions, wallet, 0, slip, at)
          : positions.flatMap((p) =>
              manageCalls(
                p,
                wallet,
                action,
                { slip, input: 0, amount: 0n, range: 1000, weights: [100] },
                at,
              ),
            )
      props.review({
        batch: positions,
        title: action === 'ZapOut' ? 'Exit to wugnot' : 'Reinvest fees',
        at,
        gas: 0.28 * group.length,
        calls,
        detail:
          'NFTs ' +
          group.map((i) => '#' + i).join(', ') +
          ' · ' +
          slip / 100 +
          '% tolerance · All calls succeed or revert together.',
      })
    } catch (e) {
      batchFail(readError(e))
    } finally {
      working(false)
    }
  }
  return (
    <>
      {mine.length > 1 && (
        <section className="card batch totals">
          <div>
            <small>Owned positions in range</small>
            <strong>
              {mine.filter((p) => p.tick >= p.lo && p.tick < p.hi).length} / {mine.length}
            </strong>
          </div>
          <div>
            <small>Principal at pool price</small>
            <strong>
              ≈{' '}
              {num(
                mine.reduce((sum, p) => sum + (Number(p.x) * p.price + Number(p.y)) / 1e6, 0),
                5,
              )}{' '}
              GNS
            </strong>
          </div>
          <div>
            <small>Unclaimed fees</small>
            <strong>
              ≈{' '}
              {num(
                mine.reduce((sum, p) => sum + (Number(p.f0) * p.price + Number(p.f1)) / 1e6, 0),
                6,
              )}{' '}
              GNS
            </strong>
          </div>
          <small>
            Loaded positions for this address only. Excludes rewards, swap fees and gas.
          </small>
        </section>
      )}
      {wallet && mine.length > 1 && (
        <details className="card batch">
          <summary>Manage together</summary>
          <p>
            Choose up to {wallet.version === 'v11' ? 'nine' : 'five'} active NFTs owned by this
            address.
          </p>
          <div className="controls wrap">
            {mine.map(({ id: i }) => (
              <button
                key={i}
                className="outline"
                disabled={
                  loading ||
                  (!group.includes(i) && group.length >= (wallet.version === 'v11' ? 9 : 5))
                }
                aria-pressed={group.includes(i)}
                onClick={() =>
                  setGroup(group.includes(i) ? group.filter((x) => x !== i) : [...group, i])
                }
              >
                #{i}
              </button>
            ))}
          </div>
          <Slippage {...{ slip, setSlip }} />
          <div className="controls wrap">
            <button
              className="outline"
              disabled={loading || !group.length || group.length > 5}
              onClick={() => batch('Compound')}
            >
              Compound selected
            </button>
            <button
              className="outline"
              disabled={loading || !group.length}
              onClick={() => batch('ZapOut')}
            >
              Exit selected to wugnot
            </button>
          </div>
          {batchError && <p className="warning">{batchError}</p>}
        </details>
      )}
      <PositionList viewer={owner} {...{ ids, props, report, exitID, remove }} />
    </>
  )
}
