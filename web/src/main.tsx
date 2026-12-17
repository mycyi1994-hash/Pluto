import { LiquidityField } from './LiquidityField'
import { Picker } from './Picker'
import { Portfolio } from './Portfolio'
import { preflight } from './preflight'
import { repository } from './Release'
import { Dialog } from './Dialog'
import { WalletDialog, AccountTrigger } from './AccountMenu'
import { demoBuild } from './build'
import { decodeStrategy, exampleStrategy, type StrategyData } from './strategyData'
import { clearDepth } from './depthData'
import { Pools } from './Pools'
import { Proof } from './Proof'
import { ReviewPlan } from './ReviewPlan'
import { recheck, reserve } from './recheck'
import type { readStrategy } from './tracking'
import type { Account } from './sdk'
import { reconcile } from './review'
import { simulate, receipt as fetchReceipt, execution } from './simulate'
import { Activity, useState, useEffect, useRef, useEffectEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, ArrowUpRight, Eye, ShieldCheck, X } from 'lucide-react'
import '@fontsource-variable/manrope'
import './style.css'
import './portfolio.css'
import './motion.css'
import './studio.css'
import './upgrade.css'
import { MotionNav } from './Motion'
import {
  Call,
  deployer,
  Gno,
  readError,
  Holding,
  Network,
  networks,
  previewV10,
  previewV11,
  onyxWallet,
  Quote,
  sign,
  ttl,
  validID,
} from './sdk'
import { num } from './Assets'
import { Metric, Studio, useRead } from './Studio'
import { fmt } from './math'
export type Review = {
  account?: Account
  group?: Awaited<ReturnType<typeof readStrategy>>
  batch?: Holding[]
  strategyId?: string
  title: string
  at: number
  calls: Call[]
  detail: string
  gas: number
  quote?: Quote
  drawing?: number[]
  previous?: Holding
  readOnly?: boolean
}
function ReviewDialog({
  native,
  r,
  n,
  close,
  proof,
  tryOnyx,
  done,
}: {
  r: Review
  native?: bigint
  n: Network
  close: () => void
  proof: () => void
  tryOnyx: () => void
  done: (hash: string) => void
}) {
  const [busy, wait] = useState(false),
    [err, set] = useState(''),
    [readyToSign, checked] = useState(false),
    [now, tick] = useState(Date.now()),
    [accepted, accept] = useState(false)
  const handoff = useRef<AbortController | null>(null)
  useEffect(() => () => handoff.current?.abort(), [r, n])
  const costs = preflight(n, r.calls, native)
  const { data: simulation, error: rpcError } = useRead(
    (signal) => simulate(n, r.calls, signal),
    n + r.at,
    0,
    !costs.feeShort && costs.known,
  )
  const simulationError = !costs.known
    ? 'Refresh to check this address’s network balance.'
    : costs.feeShort
      ? 'This address cannot cover the wrap and simulation fee. No funds moved.'
      : rpcError
  const remaining = Math.floor((ttl - now + r.at) / 1000)
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 500)
    return () => clearInterval(t)
  }, [])
  const q = r.quote
  const wrap = r.calls.find((c) => c.value.func === 'Deposit')?.value.send
  const refund = simulation && q ? reconcile(q, simulation) : undefined
  const verified = !!simulation && (!q || !!refund)
  const required = simulation ? reserve(r.calls, simulation) : null
  const enough =
    !!simulation &&
    simulation.gas <= costs.gas &&
    required !== null &&
    native !== undefined &&
    native >= required &&
    !costs.feeShort
  const submit = async () => {
    if (
      (onyxWallet && n === 'Mainnet') ||
      demoBuild ||
      r.readOnly ||
      !enough ||
      !verified ||
      !accepted ||
      remaining <= 0 ||
      busy
    )
      return
    if (!window.adena || !simulation) {
      set('Reconnect your wallet.')
      return
    }
    wait(true)
    try {
      const provider = window.adena
      const controller = new AbortController()
      handoff.current = controller
      await recheck(new Gno(n, controller.signal), r, simulation)
      controller.signal.throwIfAborted()
      if (provider !== window.adena) throw Error('Wallet changed. Reconnect and review again.')
      checked(true)
      done(await sign(provider, n, r.calls, r.at, controller.signal))
    } catch (e) {
      set(readError(e))
      wait(false)
    }
  }
  return (
    <Dialog title={r.title} onClose={close} locked={busy}>
      <div className="review-panel">
        <ReviewPlan
          {...{
            r,
            n,
            native,
            costs,
            simulation,
            simulationError,
            refund,
            verified,
            enough,
            required,
            remaining,
          }}
        />
        {wrap && !simulation?.storage && (
          <p className="bad">
            Includes a wrap of{' '}
            {costs.budget === null ? wrap : fmt(costs.budget - costs.fee) + ' GNOT'} from the native
            balance.
          </p>
        )}
        {!demoBuild && !r.readOnly && r.calls.some((c) => c.value.func === 'Approve') && (
          <p>Includes token or NFT approvals. Check every spender and limit in Adena.</p>
        )}
        {!demoBuild && q?.direct && (
          <p className="warning">
            Experimental GnoSwap batch. NFTs go directly to you outside Funnel’s index. Pool and
            router allowances used here reset to zero. Save the NFT IDs from the receipt. Check the
            wallet simulation and gas limit.
          </p>
        )}
        {demoBuild || r.readOnly ? (
          <>
            <div className="review-mode">
              <Eye size={16} aria-hidden /> Read only · No signature or transfer
            </div>
            <div className="review-actions">
              {q && n === 'Mainnet' && (
                <button className="primary" onClick={tryOnyx}>
                  Preview on Onyx <ArrowRight size={17} aria-hidden />
                </button>
              )}
              {(verified || !!simulationError) && (
                <button className="outline simulation-receipts" onClick={proof}>
                  <ShieldCheck size={17} aria-hidden /> View mainnet receipts
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <label className="confirm">
              <input
                type="checkbox"
                disabled={busy}
                checked={accepted}
                onChange={(e) => accept(e.target.checked)}
              />
              I understand the unaudited contract and liquidity risks
              {n === 'Mainnet' ? ' and that this uses real funds' : ''}.
            </label>
            {err && (
              <p className="warning" role="alert">
                {err}
              </p>
            )}
            <button
              className="primary"
              disabled={!verified || !enough || !accepted || busy || remaining <= 0 || !!err}
              onClick={submit}
            >
              {busy
                ? readyToSign
                  ? 'Waiting for Adena…'
                  : 'Rechecking transaction…'
                : remaining <= 0
                  ? 'Expired · close to refresh'
                  : 'Review in Adena'}{' '}
              <ArrowUpRight size={18} />
            </button>
          </>
        )}
      </div>
    </Dialog>
  )
}
const startsInDemo = demoBuild || location.hash === '#demo'
function pageFor(hash: string) {
  return hash === '#proof'
    ? 'Proof'
    : hash === '#positions' || hash === '#demo'
      ? 'Positions'
      : 'Studio'
}
function App() {
  const [still, setStill] = useState(false)
  const [initial, setInitial] = useState(() => decodeStrategy(location.hash))
  const [network, change] = useState<Network>(
      initial?.network ?? (previewV10 || previewV11 ? 'Onyx' : 'Mainnet'),
    ),
    [page, setPage] = useState(() => pageFor(location.hash)),
    [linkVersion, reloadLink] = useState(0),
    [owner, setOwner] = useState(startsInDemo ? deployer : ''),
    [example, setExample] = useState(startsInDemo),
    [connected, auth] = useState(false),
    [walletModal, modal] = useState(false),
    [review, setReview] = useState<Review>(),
    [slip, setSlip] = useState(100),
    [epoch, bump] = useState(0),
    [excluded, exclude] = useState<string[]>([]),
    [exitID, open] = useState(''),
    [receipt, receiptOf] = useState<{ hash: string; r: Review }>()
  const go = (next: string) => {
    const hash = next === 'Proof' ? '#proof' : next === 'Positions' ? '#positions' : ''
    if (location.hash !== hash)
      history.pushState(null, '', location.pathname + location.search + hash)
    setPage(next)
  }
  const onRoute = useEffectEvent(() => {
    if (document.querySelector('dialog[open]')) return
    const strategy = decodeStrategy(location.hash)
    if (strategy) loadStrategy(strategy)
    else {
      // An external fragment must never replace a connected account.
      if (location.hash === '#demo' && !owner) switchDemo('Mainnet')
      setPage(pageFor(location.hash))
    }
  })
  useEffect(() => {
    const load = () => onRoute()
    window.addEventListener('hashchange', load)
    return () => window.removeEventListener('hashchange', load)
  }, [])
  useEffect(() => {
    if (!initial || !decodeStrategy(location.hash)) return
    history.replaceState(null, '', location.pathname + location.search)
  }, [initial])
  useEffect(() => {
    if (page !== 'Positions') return
    const hash = example && !demoBuild && network === 'Mainnet' ? '#demo' : '#positions'
    if (location.hash !== hash)
      history.replaceState(null, '', location.pathname + location.search + hash)
  }, [page, example, network])
  const key = 'funnel-positions-' + network + '-' + (example ? 'demo-' : '') + owner
  const { data: confirmed, error: receiptError } = useRead(
    async (sig) => {
      const tx = await fetchReceipt(network, receipt!.hash, sig)
      // It is a valid receipt even when an unfamiliar result cannot be decoded.
      try {
        return { ...tx, single: execution(receipt!.r.calls, tx.output).single }
      } catch {
        return { ...tx, single: undefined }
      }
    },
    network + (receipt?.hash || ''),
    0,
    !!receipt,
  )
  const [saved, setSaved] = useState<{ key: string; ids: string[] }>({ key: '', ids: [] })
  const tracked = saved.key === key ? saved.ids : []
  const track = (ids: string[]) => setSaved({ key, ids })
  useEffect(() => {
    try {
      track((JSON.parse(localStorage.getItem(key) || '[]') as string[]).filter(validID))
    } catch {
      track([])
    }
    exclude([])
    open('')
  }, [key])
  const add = (id: string, exit = false) => {
    if (!validID(id)) return
    const ids = [...new Set([id, ...tracked])]
    track(ids)
    exclude(excluded.filter((a) => a !== id))
    open(exit ? id : '')
    go('Positions')
    try {
      localStorage.setItem(key, JSON.stringify(ids))
    } catch {}
  }
  const refresh = () => {
    clearDepth()
    bump((n) => n + 1)
  }
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [page])
  useEffect(() => {
    if (!confirmed || !receipt) return
    refresh()
    if (receipt.r.calls[0].value.caller !== owner) return
    const ids = [...new Set([...confirmed.ids, ...tracked])]
    track(ids)
    try {
      localStorage.setItem(key, JSON.stringify(ids))
    } catch {}
  }, [confirmed])

  const { data: account, error } = useRead(
    (sig) => new Gno(network, sig).wallet(owner),
    [network, owner, epoch].join('/'),
    0,
    !!owner &&
      page !== 'Proof' &&
      !(page === 'Positions' && example && !demoBuild && network === 'Mainnet' && !walletModal),
  )
  const scope = [key, epoch, page, connected, walletModal, slip, !!review].join('/')
  const current = useRef(scope)
  current.current = scope
  const wallet = account
  const props = {
    network,
    wallet,
    epoch,
    slip,
    setSlip,
    refresh,
    watch: !!owner && !connected,
    loadingWallet: !!owner && !account && !error,
    walletError: error,
    connect: () => modal(true),
    review: (r: Review) => {
      if (
        scope !== current.current ||
        !owner ||
        !r.calls.length ||
        r.calls.some((c) => c.value.caller !== owner)
      )
        return
      setReview({
        ...r,
        account: r.account ?? wallet,
        readOnly: !!r.readOnly || demoBuild || !connected || (onyxWallet && network === 'Mainnet'),
      })
    },
  }
  const ids = [...new Set([...tracked, ...(account?.ids || [])])].filter(
    (i) => !excluded.includes(i),
  )
  const home = networks[network].home
  const showProof = () => go('Proof')
  const switchDemo = (next: Network) => {
    change(next)
    setExample(true)
    setOwner(deployer)
    auth(false)
    receiptOf(undefined)
    refresh()
  }
  const toggleDemo = () => {
    if (example) {
      auth(false)
      setExample(false)
      setOwner('')
      receiptOf(undefined)
      refresh()
    } else {
      switchDemo('Mainnet')
      go('Positions')
    }
  }
  function loadStrategy(strategy: StrategyData) {
    setReview(undefined)
    setInitial(strategy)
    reloadLink((n) => n + 1)
    if (strategy.network !== network) {
      if (example) switchDemo(strategy.network)
      else {
        change(strategy.network)
        auth(false)
        setOwner('')
        receiptOf(undefined)
      }
    }
    setSlip(100)
    go('Studio')
  }
  return (
    <>
      <LiquidityField />
      <header>
        <div className="shell row top">
          <button className="brand" onClick={() => go('Studio')}>
            <img src="/mark.svg" width="35" alt="" />
            Funnel
          </button>
          <MotionNav label="Main">
            {['Studio', 'Positions', 'Pools', 'Proof'].map((p) => (
              <button key={p} aria-pressed={p === page} onClick={() => go(p)}>
                {p}
              </button>
            ))}
          </MotionNav>
          {page === 'Proof' ? (
            <span className="proof-network">
              <ShieldCheck size={16} />
              Mainnet
            </span>
          ) : (
            <div className="controls">
              <Picker
                kind="network"
                label="Network"
                value={network}
                items={(['Mainnet', 'Onyx'] as const).map((name) => ({
                  name,
                  value: name,
                  icon: <i aria-hidden />,
                  note: networks[name].chain,
                }))}
                change={(next) => {
                  change(next)
                  receiptOf(undefined)
                  auth(false)
                  setOwner(example ? deployer : '')
                }}
              />
              <AccountTrigger
                {...{ owner, connected, example }}
                onDemo={toggleDemo}
                onClick={props.connect}
              />
            </div>
          )}
        </div>
      </header>
      <main className="shell" data-page={page}>
        {receipt && page !== 'Proof' && (
          <section className="card compact">
            <div className="row">
              <b className="good">
                {confirmed ? 'Confirmed at block ' + confirmed.height : 'Submitted'} ·{' '}
                {receipt.r.title}
              </b>
              <button
                className="icon"
                aria-label="Dismiss receipt"
                onClick={() => receiptOf(undefined)}
              >
                <X size={16} />
              </button>
            </div>
            <p>{receipt.r.detail}</p>
            <a
              className="link mono"
              href={
                networks[network].explorer +
                '/transactions/details?txhash=' +
                encodeURIComponent(receipt.hash)
              }
              target="_blank"
              rel="noreferrer"
            >
              {receipt.hash} ↗
            </a>
            {confirmed ? (
              <>
                <p>
                  {receipt.r.previous ? 'From #' + receipt.r.previous.id + ' · ' : ''}
                  {num(confirmed.gas)} gas used
                </p>
                {receipt.r.quote && confirmed.single && (
                  <Metric name="Returned to wallet">
                    {fmt(confirmed.single.refundX)} wugnot · {fmt(confirmed.single.refundY)} GNS
                  </Metric>
                )}
                <details>
                  <summary>Chain result</summary>
                  {confirmed.ids.length > 0 && (
                    <p>Minted {confirmed.ids.map((x) => '#' + x).join(', ')}</p>
                  )}
                  <pre>{confirmed.output.trim().replace(/\n{2,}/g, '\n')}</pre>
                </details>
                <button className="link" onClick={() => go('Positions')}>
                  Manage positions <ArrowRight size={16} />
                </button>
              </>
            ) : (
              <p>{receiptError || 'Waiting for confirmation…'}</p>
            )}
          </section>
        )}
        <Activity mode={page === 'Studio' ? 'visible' : 'hidden'}>
          <Studio
            key={linkVersion}
            initial={initial}
            reviewing={!!review}
            loadStrategy={loadStrategy}
            proof={showProof}
            {...props}
            demo={() => switchDemo(network)}
            sample={example && !demoBuild && network === 'Mainnet'}
            positions={() => go('Positions')}
            openID={(id) => add(id, true)}
          />
        </Activity>
        {page === 'Studio' ? null : page === 'Proof' ? (
          <Proof copy={() => loadStrategy(exampleStrategy)} />
        ) : page === 'Positions' ? (
          <Portfolio
            key={key}
            {...{ owner, example, props, ids, exitID, add, excluded }}
            studio={() => go('Studio')}
            proof={showProof}
            copy={loadStrategy}
            demo={toggleDemo}
            selectDemo={switchDemo}
            remove={(id) => {
              exclude([...excluded, id])
              const rest = tracked.filter((x) => x !== id)
              track(rest)
              try {
                localStorage.setItem(key, JSON.stringify(rest))
              } catch {}
            }}
            undo={() => {
              const id = excluded.at(-1)!
              if (account?.ids.includes(id)) exclude(excluded.slice(0, -1))
              else add(id)
            }}
          />
        ) : (
          <Pools {...{ network, epoch, refresh }} />
        )}
      </main>
      <footer className="shell row wrap">
        <span>
          Funnel · {page === 'Proof' ? 'Mainnet' : network}
          {previewV10 && page !== 'Proof' && network === 'Onyx' && ' · Early v10 preview'} ·
          Unaudited
        </span>
        <div className="controls wrap">
          <button
            className="motion-toggle"
            aria-pressed={still}
            onClick={() => {
              document.documentElement.toggleAttribute('data-still', !still)
              if (!still) {
                for (const animation of document.getAnimations()) {
                  if (Number.isFinite(animation.effect?.getComputedTiming().endTime))
                    animation.finish()
                }
              }
              setStill(!still)
            }}
          >
            {still ? 'Resume motion' : 'Pause motion'}
          </button>
          <a href={repository + '/web'} target="_blank" rel="noreferrer">
            Studio docs <ArrowUpRight size={14} />
          </a>
          <a
            href={page === 'Proof' ? networks.Mainnet.home : home}
            target="_blank"
            rel="noreferrer"
          >
            Open gnoweb <ArrowUpRight size={14} />
          </a>
        </div>
      </footer>
      {walletModal && (
        <WalletDialog
          network={network}
          close={() => modal(false)}
          {...{ owner, connected, account, error, refresh, example }}
          positions={() => {
            modal(false)
            go('Positions')
          }}
          choose={(a, isWallet) => {
            modal(false)
            receiptOf(undefined)
            setExample(demoBuild && a === deployer && !isWallet)
            setOwner(a)
            auth(!demoBuild && isWallet)
            refresh()
            if (a && !isWallet) go('Positions')
          }}
        />
      )}
      {review && (
        <ReviewDialog
          tryOnyx={() => {
            if (review.quote)
              loadStrategy({
                ...review.quote.s,
                weights: review.drawing ?? review.quote.s.weights,
                network: 'Onyx',
              })
          }}
          native={review.account?.native ?? wallet?.native}
          r={review}
          proof={() => {
            setReview(undefined)
            showProof()
          }}
          n={network}
          close={() => {
            setReview(undefined)
            refresh()
          }}
          done={(hash) => {
            receiptOf({ hash, r: review })
            setReview(undefined)
            refresh()
            window.scrollTo(0, 0)
          }}
        />
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
